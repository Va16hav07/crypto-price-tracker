import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseFeed } from '../../api/news';
import { DAILY_LIMIT, getAnalysis, getAnswer, looksLikeKey, usedToday } from './ai';
import { pickNews, splitNews, type Headline } from './news';

const now = Date.now();
const head = (title: string, hoursAgo = 1): Headline => ({ title, summary: '', url: `https://n.test/${title.length}`, source: 'Test', at: now - hoursAgo * 3_600_000 });
const KEY = 'secret-key-secret-key';
let id = 0;
const request = () => ({ coin: { id: `coin-${id++}`, name: 'Bitcoin', symbol: 'btc' }, facts: ['Price now: 1 USD'] });
const reply = (data: unknown, status = 200) => Response.json(status === 200 ? { candidates: [{ content: { parts: [{ text: 'hmm', thought: true }, { text: JSON.stringify(data) }] } }] } : data, { status });
const good = { summary: 'Calm day.', bullish: [{ text: 'ETF inflows', sources: [1, 1, 99, 'x'] }], bearish: [], watch: 'Fed' };

function setup(gemini: () => Response) {
  const spy = vi.fn<(url: string, init: RequestInit) => void>();
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    if (url === '/api/news') {
      expect(JSON.stringify(init)).not.toContain(KEY);
      return Promise.resolve(Response.json([head('Bitcoin rises')]));
    }
    spy(url, init);
    return Promise.resolve(gemini());
  });
  return spy;
}

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  localStorage.setItem('aiUsage', JSON.stringify({ day: '', count: 0 }));
});

describe('news', () => {
  it('reads titles, links and escaped HTML, and skips unsafe links', () => {
    const xml = `<item><title><![CDATA[A &amp; B]]></title><link>https://x.test/a</link><pubDate>Wed, 30 Dec 2026 13:20:30 +0000</pubDate><description>&lt;p&gt;Hi&lt;/p&gt; there</description></item>
      <item><title>Bad</title><link>javascript:alert(1)</link><pubDate>Wed, 30 Dec 2026 13:20:30 +0000</pubDate></item>`;
    expect(parseFeed(xml, 'T')).toEqual([{ title: 'A & B', summary: 'Hi there', url: 'https://x.test/a', source: 'T', at: Date.parse('2026-12-30T13:20:30Z') }]);
  });
  it('puts the coin first, matches whole names only and drops old news', () => {
    const picked = pickNews([head('Prices near a low', 1), head('NEAR upgrades', 2), head('NEAR long ago', 60)], { name: 'NEAR Protocol', symbol: 'near' }, now);
    expect(picked.map((h) => h.title)).toEqual(['NEAR upgrades', 'Prices near a low']);
  });
  it('treats everything as market news when no coin is given', () => {
    const { own, other } = splitNews([head('Older', 3), head('Newest', 1)], { name: '', symbol: '' }, now);
    expect(own).toEqual([]);
    expect(other.map((h) => h.title)).toEqual(['Newest', 'Older']);
  });
});

describe('AI with the visitor\'s key', () => {
  it('links only to real headlines and reuses a recent analysis', async () => {
    const spy = setup(() => reply(good));
    const r = request();
    expect((await getAnalysis(KEY, r)).bullish[0]!.sources.map((s) => s.title)).toEqual(['Bitcoin rises']);
    await getAnalysis(KEY, r);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(usedToday()).toBe(1);
  });
  it('sends the key only to Google, as a header', async () => {
    const spy = setup(() => reply(good));
    await getAnalysis(KEY, request());
    const [url, init] = spy.mock.calls[0]!;
    expect(new URL(url).host).toBe('generativelanguage.googleapis.com');
    expect(url + String(init.body)).not.toContain(KEY);
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(KEY);
  });
  it('stops at the daily limit', async () => {
    const spy = setup(() => reply({ answer: 'ok', sources: [] }));
    localStorage.setItem('aiUsage', JSON.stringify({ day: new Date().toLocaleDateString('en-CA'), count: DAILY_LIMIT - 1 }));
    await getAnswer(KEY, { ...request(), question: 'why?' });
    await expect(getAnalysis(KEY, request())).rejects.toThrow(/used today's/);
    expect(spy).toHaveBeenCalledTimes(1);
  });
  it('explains failures and retries instead of keeping them', async () => {
    let broken = true;
    setup(() => (broken ? reply({ error: { message: 'API key not valid' } }, 400) : reply(good)));
    const r = request();
    await expect(getAnalysis(KEY, r)).rejects.toThrow(/did not accept your key/);
    broken = false;
    expect((await getAnalysis(KEY, r)).summary).toBe('Calm day.');
    setup(() => Response.json({ candidates: [{ content: { parts: [{ text: '{"summ' }] } }] }));
    await expect(getAnalysis(KEY, request())).rejects.toThrow(/incomplete/);
  });
  it('spots text that is not a key', () => {
    expect(looksLikeKey('AIza' + 'x'.repeat(35))).toBe(true);
    for (const s of ['', 'short', 'has a space in the middle of it', 'é'.repeat(30)]) expect(looksLikeKey(s)).toBe(false);
  });
});
