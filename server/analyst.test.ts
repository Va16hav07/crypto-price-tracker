import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { cleanRequest, createAnalyst, isTrusted } from './analyst';
import { parseFeed, pickNews, type Headline } from './news';

const now = Date.now();
const head = (title: string, hoursAgo = 1): Headline => ({ title, summary: '', url: `https://n.test/${title.length}`, source: 'Test', at: now - hoursAgo * 3_600_000 });
const request = { coin: { id: 'bitcoin', name: 'Bitcoin', symbol: 'btc' }, facts: ['Price now: 1 USD'] };
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(status === 200 ? { candidates: [{ content: { parts: [{ text: 'hmm', thought: true }, { text: JSON.stringify(data) }] } }] } : data), { status });
const good = { summary: 'Calm day.', bullish: [{ text: 'ETF inflows', sources: [1, 1, 99, 'x'] }], bearish: [], watch: 'Fed' };

function setup(get: () => Response, limit = 5, usageFile = join(mkdtempSync(join(tmpdir(), 'ai-')), 'u')) {
  const spy = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(() => Promise.resolve(get()));
  return { spy, usageFile, a: createAnalyst({ key: 'secret-key', model: 'm', limit, usageFile, get: spy as unknown as typeof fetch, news: () => Promise.resolve([head('Bitcoin rises')]) }) };
}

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
});

describe('analyst', () => {
  it('links only to real headlines and reuses a recent analysis', async () => {
    const { a, spy } = setup(() => reply(good));
    const r = await a.analyze(request);
    expect(r.bullish[0]!.sources.map((s) => s.title)).toEqual(['Bitcoin rises']);
    await a.analyze(request);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(a.status().used).toBe(1);
  });
  it('sends the key as a header, never in the address or prompt', async () => {
    const { a, spy } = setup(() => reply(good));
    await a.analyze(request);
    const [url, init] = spy.mock.calls[0]!;
    expect(url + String(init.body)).not.toContain('secret-key');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('secret-key');
    expect(JSON.stringify(a.status())).not.toContain('secret-key');
  });
  it('stops at the daily limit, even after a restart', async () => {
    const first = setup(() => reply({ answer: 'ok', sources: [] }), 1);
    await first.a.answer({ ...request, question: 'why?' });
    expect(JSON.parse(readFileSync(first.usageFile, 'utf8')).count).toBe(1);
    const second = setup(() => reply(good), 1, first.usageFile);
    await expect(second.a.analyze(request)).rejects.toThrow(/used today's 1/);
    expect(second.spy).not.toHaveBeenCalled();
  });
  it('explains failures and retries instead of keeping them', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let broken = true;
    const { a } = setup(() => (broken ? reply({ error: { message: 'API key not valid' } }, 400) : reply(good)));
    await expect(a.analyze(request)).rejects.toThrow(/did not accept your key/);
    broken = false;
    expect((await a.analyze(request)).summary).toBe('Calm day.');
    const cut = setup(() => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"summ' }] } }] })));
    await expect(cut.a.analyze(request)).rejects.toThrow(/incomplete/);
  });
  it('rejects incomplete requests and trims long ones', () => {
    expect(() => cleanRequest({})).toThrow();
    expect(() => cleanRequest(null)).toThrow();
    expect(cleanRequest({ ...request, question: 'a'.repeat(999) }).question).toHaveLength(300);
  });
  it('only trusts this app on this computer', () => {
    const ok = { host: 'localhost:5173', 'x-cryptotracker': '1', 'sec-fetch-site': 'same-origin' };
    expect(isTrusted(ok)).toBe(true);
    expect(isTrusted({ ...ok, host: 'evil.test' })).toBe(false);
    expect(isTrusted({ ...ok, 'sec-fetch-site': 'cross-site' })).toBe(false);
    expect(isTrusted({ host: 'localhost:5173' })).toBe(false);
  });
});
