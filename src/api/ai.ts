export interface AiSource { title: string; url: string; source: string; at: number }
export interface AiPoint { text: string; sources: AiSource[] }
export interface AiAnalysis {
  summary: string;
  bullish: AiPoint[];
  bearish: AiPoint[];
  watch: string;
  at: number;
  /** How many headlines were read. */
  headlines: number;
}
export interface AiAnswer { answer: string; sources: AiSource[] }
export interface AiStatus { ready: boolean; used: number; limit: number; model: string }
export interface AiRequest {
  coin: { id: string; name: string; symbol: string };
  facts: string[];
  question?: string;
}

async function call<T>(path: string, body?: AiRequest): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/ai/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'X-CryptoTracker': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    throw new Error('Could not reach the AI service. Check that the app is still running in your terminal.');
  }
  // A plain static host answers unknown paths with the page itself.
  if (!res.headers.get('content-type')?.includes('json')) throw new Error('The AI service is not running here.');
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'The AI service returned an error.');
  return data;
}

export const getAiStatus = () => call<AiStatus>('status');
export const getAnalysis = (r: AiRequest) => call<AiAnalysis>('ask', r);
export const getAnswer = (r: AiRequest & { question: string }) => call<AiAnswer>('ask', r);
