import { useEffect, useRef, useState } from 'react';
import {
  ColorType, createChart, CrosshairMode, LineStyle, TickMarkType,
  type DeepPartial, type IChartApi, type ISeriesApi, type LogicalRange, type SeriesType, type TimeChartOptions, type UTCTimestamp,
} from 'lightweight-charts';
import { rsi, sma } from '../lib/indicators';
import { formatCompact, formatPercent, formatPrice } from '../lib/money';
import type { ValuePoint } from '../lib/portfolio';
import type { Point } from '../lib/series';
import { useStore } from '../state/store';
import type { Currency, History } from '../types';

const color = (name: string) =>
  `rgb(${getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim().split(/\s+/).join(',')})`;
const hex = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();

const local = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t * 1000).toLocaleString(undefined, o);
const whenText = (t: number) => local(t, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function options(height: number): DeepPartial<TimeChartOptions> {
  return {
    autoSize: true,
    height,
    layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: color('soft'), fontFamily: "'Archivo Variable', system-ui, sans-serif" },
    grid: { vertLines: { visible: false }, horzLines: { color: color('line') } },
    rightPriceScale: { borderVisible: false, minimumWidth: 90 },
    timeScale: {
      borderColor: color('line'),
      // Stop at the first and last price instead of sliding into empty space.
      fixLeftEdge: true,
      fixRightEdge: true,
      timeVisible: true,
      tickMarkFormatter: (t: number, type: TickMarkType) =>
        type === TickMarkType.Year ? local(t, { year: 'numeric' })
          : type === TickMarkType.Month ? local(t, { month: 'short' })
            : type === TickMarkType.DayOfMonth ? local(t, { day: 'numeric', month: 'short' })
              : local(t, { hour: '2-digit', minute: '2-digit' }),
    },
    crosshair: { mode: CrosshairMode.Normal },
    localization: { timeFormatter: (t: number) => whenText(t) },
    handleScroll: { mouseWheel: false, vertTouchDrag: false },
    handleScale: { mouseWheel: false },
  };
}

const at = (t: number) => t as UTCTimestamp;
const lineData = (times: number[], values: (number | null)[]) =>
  times.map((t, i) => (values[i] == null ? { time: at(t) } : { time: at(t), value: values[i]! }));

export interface PriceChartProps {
  history: History;
  /** Latest price in `currency`; moves the final candle. */
  latest: number | null;
  /** Multiplier from dollars to `currency`. */
  factor: number;
  currency: Currency;
  candles: boolean;
  averages: boolean;
  showRsi: boolean;
  /** Called while the view is close to the oldest loaded price. */
  onNearStart: () => void;
}

/** How many candles before the start to begin loading older ones. */
const NEAR = 40;

export function PriceChart({ history, latest, factor, currency, candles, averages, showRsi, onNearStart }: PriceChartProps) {
  const { theme } = useStore();
  const main = useRef<HTMLDivElement>(null);
  const lower = useRef<HTMLDivElement>(null);
  const price = useRef<ISeriesApi<SeriesType> | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  const fill = useRef<((h: History) => void) | null>(null);
  const view = useRef<LogicalRange | null>(null);
  const nearStart = useRef(onNearStart);
  useEffect(() => { nearStart.current = onNearStart; }, [onNearStart]);

  const asCandles = candles && history.hasCandles;

  useEffect(() => {
    if (!main.current) return;
    const money = { type: 'custom' as const, minMove: 1e-10, formatter: (v: number) => formatPrice(v, currency) };
    const charts: IChartApi[] = [];
    const chart = createChart(main.current, options(380));
    charts.push(chart);

    const volume = chart.addHistogramSeries({ priceScaleId: 'volume', color: color('line'), priceLineVisible: false, lastValueVisible: false });
    chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });

    const series: ISeriesApi<SeriesType> = asCandles
      ? chart.addCandlestickSeries({
        upColor: color('up'), downColor: color('down'), wickUpColor: color('up'), wickDownColor: color('down'), borderVisible: false, priceFormat: money,
      })
      : chart.addLineSeries({ color: color('accent'), lineWidth: 2, priceFormat: money });
    series.priceScale().applyOptions({ scaleMargins: { top: 0.1, bottom: 0.22 } });
    price.current = series;

    const lines = !averages ? [] : ([[20, 's2'], [50, 's1']] as const).map(([period, name]) => ({
      period,
      line: chart.addLineSeries({ color: hex(name), lineWidth: 2, priceFormat: money, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }),
    }));

    let strength: ISeriesApi<'Line'> | null = null;
    let syncing = false;
    if (showRsi && lower.current) {
      const sub = createChart(lower.current, options(130));
      charts.push(sub);
      strength = sub.addLineSeries({
        color: color('accent'), lineWidth: 2, priceLineVisible: false,
        priceFormat: { type: 'custom', formatter: (v: number) => v.toFixed(0) },
        autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }),
      });
      for (const level of [30, 70]) {
        strength.createPriceLine({ price: level, color: color('soft'), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '' });
      }
      // Keep both charts on the same stretch of time.
      const link = (from: IChartApi, to: IChartApi) =>
        from.timeScale().subscribeVisibleLogicalRangeChange((r) => {
          if (!r || syncing) return;
          syncing = true;
          to.timeScale().setVisibleLogicalRange(r);
          syncing = false;
        });
      link(chart, sub);
      link(sub, chart);
    }

    // New data goes into the existing chart, so a drag in progress is not interrupted.
    let times: number[] = [];
    fill.current = (h) => {
      const before = times.length ? chart.timeScale().getVisibleLogicalRange() : null;
      const [oldFirst, oldLength] = [times[0], times.length];
      const closes = h.candles.map((c) => c.close * factor);
      times = h.candles.map((c) => c.time);
      syncing = true;
      volume.setData(h.candles.map((c) => ({ time: at(c.time), value: c.volume })));
      series.setData(h.candles.map((c) => asCandles
        ? { time: at(c.time), open: c.open * factor, high: c.high * factor, low: c.low * factor, close: c.close * factor }
        : { time: at(c.time), value: c.close * factor }));
      for (const { period, line } of lines) line.setData(lineData(times, sma(closes, period)));
      strength?.setData(lineData(times, rsi(closes)));

      const added = oldFirst === undefined ? -1 : times.indexOf(oldFirst);
      let range = view.current ?? { from: h.start - 0.5, to: times.length - 0.5 };
      if (before && added >= 0) {
        // Stay on the same candles, or on the newest one when it was in view.
        const shift = before.to >= oldLength - 1.5 ? times.length - oldLength : added;
        range = { from: before.from + shift, to: before.to + shift };
      }
      view.current = null;
      for (const c of charts) c.timeScale().setVisibleLogicalRange(range);
      syncing = false;
    };

    const check = () => {
      const r = chart.timeScale().getVisibleLogicalRange();
      if (r && !syncing && r.from < NEAR) nearStart.current();
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(check);
    // At the very edge a drag no longer moves the view, so a retry has to start from the press.
    const box = main.current;
    box.addEventListener('pointerdown', check);
    for (const c of charts) c.subscribeCrosshairMove((p) => setHover(p.time === undefined ? null : (p.time as number)));
    return () => {
      // Changing the look of the chart rebuilds it; the next one opens at the same place.
      view.current = times.length ? chart.timeScale().getVisibleLogicalRange() : null;
      box.removeEventListener('pointerdown', check);
      price.current = null;
      fill.current = null;
      charts.forEach((c) => c.remove());
    };
  }, [factor, currency, asCandles, averages, showRsi, theme]);

  useEffect(() => fill.current?.(history), [history, factor, currency, asCandles, averages, showRsi, theme]);

  // Move the last candle with the live price without rebuilding the chart.
  useEffect(() => {
    const last = history.candles[history.candles.length - 1];
    if (!price.current || !last || latest === null) return;
    price.current.update(asCandles
      ? { time: at(last.time), open: last.open * factor, high: Math.max(last.high * factor, latest), low: Math.min(last.low * factor, latest), close: latest }
      : { time: at(last.time), value: latest });
  }, [latest, history, factor, currency, asCandles, averages, showRsi, theme]);

  const c = hover === null ? undefined : history.candles.find((x) => x.time === hover);
  const f = (v: number) => formatPrice(v * factor, currency);
  return (
    <div>
      <p className="text-sm text-soft min-h-10 sm:min-h-5 mb-2">
        {c ? (
          <>
            {whenText(c.time)}{' '}
            {asCandles
              ? <span className="text-ink">Open {f(c.open)}, high {f(c.high)}, low {f(c.low)}, close {f(c.close)}</span>
              : <span className="text-ink">{f(c.close)}</span>}
            , {history.hasCandles ? 'volume' : '24h volume'} {formatCompact(c.volume * factor, currency)}
          </>
        ) : averages ? (
          <span className="inline-flex flex-wrap gap-x-4">
            <Key color="var(--s2)" text="20-period average" /><Key color="var(--s1)" text="50-period average" />
          </span>
        ) : 'Point at the chart for details.'}
      </p>
      <div ref={main} className="h-[380px] lg:h-[520px]" />
      {showRsi && (
        <>
          <p className="text-sm text-soft mt-4 mb-1">Relative strength index (14). Above 70 is often read as overbought, below 30 as oversold.</p>
          <div ref={lower} className="h-[130px]" />
        </>
      )}
    </div>
  );
}

export function Key({ color: c, text }: { color: string; text: string }) {
  return <span className="inline-flex items-center gap-1.5"><span className="w-4 h-0.5" style={{ background: c }} />{text}</span>;
}

export function ValueChart({ points, currency }: { points: ValuePoint[]; currency: Currency }) {
  const { theme } = useStore();
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    if (!box.current) return;
    const chart = createChart(box.current, options(280));
    const priceFormat = { type: 'custom' as const, formatter: (v: number) => formatCompact(v, currency) };
    chart.addAreaSeries({
      lineColor: color('accent'), topColor: color('accent').replace(')', ', 0.35)').replace('rgb(', 'rgba('),
      bottomColor: 'transparent', lineWidth: 3, priceFormat, priceLineVisible: false,
    }).setData(points.map((p) => ({ time: at(p.time), value: p.value })));
    chart.addLineSeries({ color: color('soft'), lineWidth: 2, lineStyle: LineStyle.Dashed, priceFormat, priceLineVisible: false, lastValueVisible: false })
      .setData(points.map((p) => ({ time: at(p.time), value: p.cost })));
    chart.subscribeCrosshairMove((e) => {
      const i = points.findIndex((p) => p.time === e.time);
      setHover(i < 0 ? null : i);
    });
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [points, currency, theme]);

  const p = points[hover ?? points.length - 1];
  return (
    <div>
      {p && (
        <p className="text-sm mb-2 flex flex-wrap gap-x-5">
          <span className="inline-flex gap-1.5"><Key color="rgb(var(--accent))" text="Value" /><strong>{formatPrice(p.value, currency)}</strong></span>
          <span className="inline-flex gap-1.5"><Key color="rgb(var(--soft))" text="Invested" /><strong>{formatPrice(p.cost, currency)}</strong></span>
          <span className="text-soft">{local(p.time, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </p>
      )}
      <div ref={box} className="h-[280px]" />
    </div>
  );
}

export interface CompareLine { id: string; name: string; slot: number; points: Point[] }

export function CompareChart({ lines }: { lines: CompareLine[] }) {
  const { theme } = useStore();
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    if (!box.current) return;
    const chart = createChart(box.current, options(400));
    lines.forEach((l, i) => {
      const s = chart.addLineSeries({
        color: hex(`s${l.slot + 1}`), lineWidth: 2, priceLineVisible: false,
        priceFormat: { type: 'custom', minMove: 0.01, formatter: (v: number) => formatPercent(v) },
      });
      s.setData(l.points.map((p) => ({ time: at(p.time), value: p.value })));
      if (i === 0) s.createPriceLine({ price: 0, color: color('soft'), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' });
    });
    const times = lines[0]?.points.map((p) => p.time) ?? [];
    chart.subscribeCrosshairMove((p) => {
      const i = p.time === undefined ? -1 : times.indexOf(p.time as number);
      setHover(i < 0 ? null : i);
    });
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [lines, theme]);

  const count = lines[0]?.points.length ?? 0;
  const i = hover ?? count - 1;
  const time = lines[0]?.points[i]?.time;
  return (
    <div>
      <p className="text-sm mb-2 flex flex-wrap gap-x-5 min-h-5">
        {lines.map((l) => (
          <span key={l.id} className="inline-flex gap-1.5"><Key color={`var(--s${l.slot + 1})`} text={l.name} /><strong>{formatPercent(l.points[i]?.value)}</strong></span>
        ))}
        {time !== undefined && <span className="text-soft">{whenText(time)}</span>}
      </p>
      <div ref={box} className="h-[400px]" />
    </div>
  );
}
