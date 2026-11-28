import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GeminiProvider } from './gemini';
import { DISCLOSED_FIELDS, DISCLOSURE_DESCRIPTIONS, buildSanitizedPayload } from './payload';
import type { DayPlan, HouseholdProfile, RankedAction, Scenario } from '../domain/types';

/** Creates a mock ranked action for testing payload sanitation. */
function createMockAction(id: string, deltaPercent: number): RankedAction {
  const action = {
    id,
    category: 'indoor' as const,
    effort: 1 as const,
    costBand: 1 as const,
    titleKey: `action.${id}.title`,
    descriptionKey: `action.${id}.desc`,
    appliesTo: () => true,
    apply: (s: Scenario): Scenario => s,
  };
  return { action, deltaDoseUg: 120, deltaPercent, deltaCigaretteEq: 2.1 };
}

const mockExp = {
  dailyDoseUg: 450,
  averageBreathedPm25: 140,
  cigaretteEquivalent: 6,
  memberExposures: [],
};

/** Creates a mock day plan for testing payload sanitation. */
function createMockPlan(actions: readonly RankedAction[]): DayPlan {
  return {
    baselineExposure: mockExp,
    rankedActions: actions,
    optimizedScenario: { hours: [] },
    optimizedExposure: mockExp,
    bestWindows: [],
    generatedAt: '2026-11-19T00:00:00.000Z',
  };
}

const mockProfile: HouseholdProfile = {
  id: 'household-uuid-secret',
  name: 'Private Household',
  city: 'Delhi-NCR 110001',
  members: [
    { id: 'mem-1', role: 'elder', hasRespiratoryCondition: true },
    { id: 'mem-2', role: 'child', hasRespiratoryCondition: false },
  ],
};

/** Helper to build a sanitized test payload. */
function createTestPayload(pm: number, actions: readonly RankedAction[] = []) {
  return buildSanitizedPayload({
    profile: mockProfile,
    aqiBandKey: 'aqi.band.hazardous',
    pm25: pm,
    dayPlan: createMockPlan(actions),
    language: 'en',
  });
}

/** Wraps a body in an OK fetch mock response. */
function mockOkJson(body: unknown) {
  return { ok: true, json: async () => body };
}

/** Wraps text in a Gemini API response shape. */
function mockGeminiBody(text: string) {
  return { candidates: [{ content: { parts: [{ text }] } }] };
}

beforeEach(() => vi.restoreAllMocks());
afterEach(() => vi.restoreAllMocks());

describe('AI Payload Sanitization & Disclosure', () => {
  it('buildSanitizedPayload strips PII, caps actions to 5, and rounds PM2.5', () => {
    const actions = [30, 25, 20, 15, 10, 5].map((d, i) => createMockAction(`act${i + 1}`, d));
    const payload = buildSanitizedPayload({
      profile: mockProfile,
      aqiBandKey: 'aqi.band.hazardous',
      pm25: 187.6,
      dayPlan: createMockPlan(actions),
      language: 'en',
    });

    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain('household-uuid-secret');
    expect(serialized).not.toContain('Private Household');
    expect(serialized).not.toContain('Delhi-NCR');
    expect(serialized).not.toContain('mem-1');
    expect(serialized).not.toContain('hasRespiratoryCondition');

    expect(payload.roundedPm25).toBe(188);
    expect(payload.memberKinds).toEqual(['elder', 'child']);
    expect(payload.actions).toHaveLength(5);
    expect(payload.actions[0]).toEqual({ id: 'act1', deltaPercent: 30 });
    const expectedContextFields = DISCLOSED_FIELDS.filter((f) => f !== 'userQuestion');
    expect(Object.keys(payload).sort()).toEqual(expectedContextFields.sort());
  });

  it('disclosure table aligns with disclosed fields and i18n keys', () => {
    const fields = DISCLOSURE_DESCRIPTIONS.map((d) => d.field);
    expect(fields.sort()).toEqual([...DISCLOSED_FIELDS].sort());
    for (const d of DISCLOSURE_DESCRIPTIONS) {
      expect(d.descriptionKey.startsWith('ai.disclosure.')).toBe(true);
    }
  });
});

describe('GeminiProvider Auth & Request Minimization', () => {
  it('GeminiProvider rejects empty API key without invoking network', async () => {
    const spy = vi.fn();
    global.fetch = spy;
    const payload = createTestPayload(60);

    const expRes = await GeminiProvider.explainPlan({ payload, apiKey: '  ' });
    const ansRes = await GeminiProvider.answerQuestion({ question: 'q', payload, apiKey: '' });
    expect(expRes.ok).toBe(false);
    expect(ansRes.ok).toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });

  it('GeminiProvider enforces header auth and sanitization in request body', async () => {
    let capturedUrl = '';
    let capturedBody = '';
    let capturedHeaderKey = '';
    const validMock = JSON.stringify({
      summary: 'Valid plan summary here.',
      highlights: ['Wear N95 outdoors'],
    });

    global.fetch = vi
      .fn()
      .mockImplementation(async (url: string | URL | Request, init?: RequestInit) => {
        capturedUrl = String(url);
        capturedBody = typeof init?.body === 'string' ? init.body : '';
        capturedHeaderKey = new Headers(init?.headers).get('X-goog-api-key') ?? '';
        return mockOkJson(mockGeminiBody(validMock));
      });

    const payload = createTestPayload(250);
    const res = await GeminiProvider.explainPlan({ payload, apiKey: 'test-key' });

    expect(res.ok).toBe(true);
    expect(capturedHeaderKey).toBe('test-key');
    expect(capturedUrl).not.toContain('test-key');
    expect(capturedUrl).not.toContain('key=');
    expect(capturedBody).not.toContain('Delhi');
    expect(capturedBody).not.toContain('Private Household');
  });
});

describe('GeminiProvider Output Guardrails', () => {
  it('GeminiProvider rejects ungrounded numbers to prevent hallucinated claims', async () => {
    const payload = createTestPayload(150, [createMockAction('act1', 25)]);
    const badPlan = JSON.stringify({
      summary: 'Follow your indoor air safety plan.',
      highlights: ['Drops by 88% tomorrow.'],
    });
    global.fetch = vi.fn().mockResolvedValue(mockOkJson(mockGeminiBody(badPlan)));
    const expRes = await GeminiProvider.explainPlan({ payload, apiKey: 'k' });
    expect(expRes).toEqual({ ok: false, error: 'ai.error.ungrounded_numbers' });

    const badAns = JSON.stringify({ text: 'Reduces exposure by 77%.' });
    global.fetch = vi.fn().mockResolvedValue(mockOkJson(mockGeminiBody(badAns)));
    const ansRes = await GeminiProvider.answerQuestion({ question: 'Safe?', payload, apiKey: 'k' });
    expect(ansRes).toEqual({ ok: false, error: 'ai.error.ungrounded_numbers' });
  });

  it('GeminiProvider handles schema violation and invalid upstream shapes gracefully', async () => {
    const payload = createTestPayload(150);
    global.fetch = vi.fn().mockResolvedValue(mockOkJson(mockGeminiBody('NOT_VALID_JSON')));
    const expRes = await GeminiProvider.explainPlan({ payload, apiKey: 'k' });
    expect(expRes).toEqual({ ok: false, error: 'ai.error.schema_violation' });

    global.fetch = vi.fn().mockResolvedValue(mockOkJson(mockGeminiBody(JSON.stringify({ x: 1 }))));
    const ansRes = await GeminiProvider.answerQuestion({ question: 'Safe?', payload, apiKey: 'k' });
    expect(ansRes).toEqual({ ok: false, error: 'ai.error.schema_violation' });

    global.fetch = vi
      .fn()
      .mockResolvedValue(mockOkJson({ candidates: [{ content: { parts: 'bad' } }] }));
    const upRes = await GeminiProvider.answerQuestion({ question: 'Safe?', payload, apiKey: 'k' });
    expect(upRes).toEqual({ ok: false, error: 'ai.error.schema_violation' });
  });
});
