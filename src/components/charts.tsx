import { useEffect, useRef, useState } from 'react';
import {
  ColorType, createChart, CrosshairMode, LineStyle, TickMarkType,
  type DeepPartial, type IChartApi, type ISeriesApi, type SeriesType, type TimeChartOptions, type UTCTimestamp,
} from 'lightweight-charts';
import { rsi, sma } from '../lib/indicators';
import { formatCompact, formatPercent, formatPrice } from '../lib/money';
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
}

export function PriceChart({ history, latest, factor, currency, candles, averages, showRsi }: PriceChartProps) {
  const { theme } = useStore();
  const main = useRef<HTMLDivElement>(null);
  const lower = useRef<HTMLDivElement>(null);
  const price = useRef<ISeriesApi<SeriesType> | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  const visible = history.candles.slice(history.start);
  const asCandles = candles && history.hasCandles;

  useEffect(() => {
    if (!main.current) return;
    const { start } = history;
    const all = history.candles;
    const shown = all.slice(start);
    const times = shown.map((c) => c.time);
    const closes = all.map((c) => c.close * factor);
    const money = { type: 'custom' as const, minMove: 1e-10, formatter: (v: number) => formatPrice(v, currency) };
    const charts: IChartApi[] = [];
    const chart = createChart(main.current, options(380));
    charts.push(chart);

    const volume = chart.addHistogramSeries({ priceScaleId: 'volume', color: color('line'), priceLineVisible: false, lastValueVisible: false });
    chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    volume.setData(shown.map((c) => ({ time: at(c.time), value: c.volume })));

    const series: ISeriesApi<SeriesType> = asCandles
      ? chart.addCandlestickSeries({
        upColor: color('up'), downColor: color('down'), wickUpColor: color('up'), wickDownColor: color('down'), borderVisible: false, priceFormat: money,
      })
      : chart.addLineSeries({ color: color('accent'), lineWidth: 2, priceFormat: money });
    series.priceScale().applyOptions({ scaleMargins: { top: 0.1, bottom: 0.22 } });
    series.setData(shown.map((c) => asCandles
      ? { time: at(c.time), open: c.open * factor, high: c.high * factor, low: c.low * factor, close: c.close * factor }
      : { time: at(c.time), value: c.close * factor }));
    price.current = series;

    if (averages) {
      for (const [period, name] of [[20, 's2'], [50, 's1']] as const) {
        chart
          .addLineSeries({ color: hex(name), lineWidth: 2, priceFormat: money, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false })
          .setData(lineData(times, sma(closes, period).slice(start)));
      }
    }

    if (showRsi && lower.current) {
      const sub = createChart(lower.current, options(130));
      charts.push(sub);
      const line = sub.addLineSeries({
        color: color('accent'), lineWidth: 2, priceLineVisible: false,
        priceFormat: { type: 'custom', formatter: (v: number) => v.toFixed(0) },
        autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }),
      });
      line.setData(lineData(times, rsi(closes).slice(start)));
      for (const level of [30, 70]) {
        line.createPriceLine({ price: level, color: color('soft'), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '' });
      }
      // Keep both charts on the same stretch of time.
      let syncing = false;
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

    for (const c of charts) {
      c.subscribeCrosshairMove((p) => {
        const i = p.time === undefined ? -1 : times.indexOf(p.time as number);
        setHover(i < 0 ? null : i);
      });
      c.timeScale().fitContent();
    }
    return () => {
      price.current = null;
      charts.forEach((c) => c.remove());
    };
  }, [history, factor, currency, asCandles, averages, showRsi, theme]);

  // Move the last candle with the live price without rebuilding the chart.
  useEffect(() => {
    const last = history.candles[history.candles.length - 1];
    if (!price.current || !last || latest === null) return;
    price.current.update(asCandles
      ? { time: at(last.time), open: last.open * factor, high: Math.max(last.high * factor, latest), low: Math.min(last.low * factor, latest), close: latest }
      : { time: at(last.time), value: latest });
  }, [latest, history, factor, currency, asCandles, averages, showRsi, theme]);

  const c = visible[hover ?? visible.length - 1];
  const f = (v: number) => formatPrice(v * factor, currency);
  return (
    <div>
      <p className="text-sm text-soft min-h-10 sm:min-h-5 mb-2">
        {c && hover !== null ? (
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
      <div ref={main} className="h-[380px]" />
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
