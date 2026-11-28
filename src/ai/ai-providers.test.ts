import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GeminiProvider } from './gemini';
import { LocalProvider } from './local';
import type { SanitizedPayload } from './port';
import { answerWithFallback, explainWithFallback, selectProvider } from './select';

/** Wraps text in a mocked Gemini 200 JSON response. */
function mockGeminiText(text: string) {
  return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) };
}

const payload: SanitizedPayload = {
  aqiBandKey: 'aqi.band.hazardous',
  roundedPm25: 350,
  memberKinds: ['adult', 'child'],
  actions: [
    { id: 'purifier_bedroom', deltaPercent: 50 },
    { id: 'commute_n95_mask', deltaPercent: 25 },
  ],
  language: 'en',
};

function mockFetch(response: unknown): void {
  global.fetch = vi.fn().mockResolvedValue(response);
}

function explain(apiKey = 'test-key') {
  return GeminiProvider.explainPlan({ payload, apiKey });
}

function ask(question: string, apiKey = 'test-key') {
  return GeminiProvider.answerQuestion({ question, payload, apiKey });
}

beforeEach(() => vi.restoreAllMocks());
afterEach(() => vi.restoreAllMocks());

describe('LocalProvider', () => {
  it('LocalProvider explains plan deterministically and answers topic queries', async () => {
    const expEn = await LocalProvider.explainPlan({ payload });
    expect(expEn.ok).toBe(true);
    if (expEn.ok) {
      expect(expEn.value.summary).toContain('50%');
      expect(expEn.value.highlights.length).toBeGreaterThan(0);
    }

    const ansMask = await LocalProvider.answerQuestion({
      question: 'Which mask should I wear?',
      payload,
    });
    expect(ansMask.ok).toBe(true);
    if (ansMask.ok) {
      expect(ansMask.value.text).toContain('N95');
      expect(ansMask.value.suggestedActionId).toBe('commute_n95_mask');
    }

    const ansCooking = await LocalProvider.answerQuestion({
      question: 'How to manage cooking smoke?',
      payload,
    });
    expect(ansCooking.ok).toBe(true);
    if (ansCooking.ok) expect(ansCooking.value.text).toContain('exhaust');

    const ansUnknown = await LocalProvider.answerQuestion({
      question: 'What is the stock market trend?',
      payload,
    });
    expect(ansUnknown.ok).toBe(true);
  });

  it('LocalProvider handles Hindi language responses correctly', async () => {
    const hindiPayload: SanitizedPayload = { ...payload, language: 'hi' };
    const expHi = await LocalProvider.explainPlan({ payload: hindiPayload });
    expect(expHi.ok).toBe(true);
    if (expHi.ok) expect(expHi.value.summary).toContain('50%');

    const ansHi = await LocalProvider.answerQuestion({
      question: 'क्या प्यूरीफायर जरूरी है?',
      payload: hindiPayload,
    });
    expect(ansHi.ok).toBe(true);
  });
});

describe('GeminiProvider validation', () => {
  it('GeminiProvider rejects calls with missing or empty API key', async () => {
    const exp = await explain('');
    expect(exp.ok).toBe(false);
    if (!exp.ok) expect(exp.error).toBe('ai.error.missing_api_key');

    const ans = await ask('How to seal doors?', '   ');
    expect(ans.ok).toBe(false);
  });

  it('GeminiProvider rejects responses containing ungrounded numbers', async () => {
    const badExp = JSON.stringify({
      summary: 'Tomorrow PM2.5 drops to 89.',
      highlights: ['Outdoor air drops by 99%'],
    });
    mockFetch(mockGeminiText(badExp));
    expect(await explain()).toEqual({ ok: false, error: 'ai.error.ungrounded_numbers' });

    const badAns = JSON.stringify({ text: 'Air quality improves by 77% overnight.' });
    mockFetch(mockGeminiText(badAns));
    expect(await ask('How is air tomorrow?')).toEqual({
      ok: false,
      error: 'ai.error.ungrounded_numbers',
    });
  });
});

describe('GeminiProvider retries and errors', () => {
  it('GeminiProvider retries on 500 error and HTTP 429', async () => {
    let callCount = 0;
    global.fetch = vi.fn().mockImplementation(async () => {
      callCount += 1;
      return { ok: false, status: 500 };
    });
    expect(await explain()).toEqual({ ok: false, error: 'ai.error.http_500' });
    expect(callCount).toBe(2);

    let rateLimitCalls = 0;
    const validAns = JSON.stringify({ text: 'Stay indoors with your HEPA purifier running.' });
    global.fetch = vi.fn().mockImplementation(async () => {
      rateLimitCalls += 1;
      return rateLimitCalls === 1 ? { ok: false, status: 429 } : mockGeminiText(validAns);
    });
    const ok429 = await ask('Should we stay inside?');
    expect(ok429).toEqual({
      ok: true,
      value: { text: 'Stay indoors with your HEPA purifier running.' },
    });
    expect(rateLimitCalls).toBe(2);
  });

  it('GeminiProvider rejects bad upstream shape, empty text, and schema errors', async () => {
    mockFetch({ ok: true, json: async () => ({ candidates: 'bad' }) });
    expect(await explain()).toEqual({ ok: false, error: 'ai.error.schema_violation' });

    mockFetch(mockGeminiText(''));
    expect(await explain()).toEqual({ ok: false, error: 'ai.error.empty_response' });

    mockFetch({ ok: false, status: 400 });
    expect(await ask('q?', 'k')).toEqual({ ok: false, error: 'ai.error.http_400' });

    mockFetch(mockGeminiText('NOT_JSON'));
    expect(await ask('q?', 'k')).toEqual({ ok: false, error: 'ai.error.schema_violation' });

    mockFetch(mockGeminiText(JSON.stringify({ text: 'ok' })));
    expect(await ask('q?', 'k')).toEqual({ ok: false, error: 'ai.error.schema_violation' });
  });
});

describe('selectProvider and fallback helpers', () => {
  it('selectProvider and fallback helpers use LocalProvider when Gemini fails', async () => {
    expect(selectProvider().id).toBe('local');
    expect(selectProvider('valid-key').id).toBe('gemini');

    global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));

    const fallbackExp = await explainWithFallback({ payload, apiKey: 'invalid-key' });
    expect(fallbackExp.summary).toBeDefined();
    expect(fallbackExp.highlights.length).toBeGreaterThan(0);

    const fallbackAns = await answerWithFallback({
      question: 'Which mask to choose?',
      payload,
      apiKey: 'invalid-key',
    });
    expect(fallbackAns.text).toContain('N95');
  });

  it('GeminiProvider and fallback helpers succeed on valid structured JSON', async () => {
    const validAns = JSON.stringify({
      text: 'Keep all windows sealed and operate a HEPA air cleaner continuously.',
      suggestedActionId: 'purifier_bedroom',
    });
    mockFetch(mockGeminiText(validAns));

    const ans = await ask('How to clean air?', 'valid-key');
    expect(ans.ok).toBe(true);
    if (ans.ok) {
      expect(ans.value.text).toContain('HEPA');
      expect(ans.value.suggestedActionId).toBe('purifier_bedroom');
    }

    const fallbackAns = await answerWithFallback({
      question: 'How to clean air?',
      payload,
      apiKey: 'valid-key',
    });
    expect(fallbackAns.text).toContain('HEPA');
  });
});
