import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeminiProvider } from '../../ai/gemini';
import type { SanitizedPayload } from '../../ai/port';
import { err, ok } from '../../domain/result';
import { mockClock, mockIdGen, sampleHouseholdProfile } from '../../../tests/helpers';
import { createAskActions, executeAiQuestion, executeAndBuildHistory } from './ask.helpers';

const payload: SanitizedPayload = {
  aqiBandKey: 'unhealthy',
  roundedPm25: 120,
  memberKinds: ['adult'],
  actions: [],
  language: 'en',
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('executeAiQuestion provider selection', () => {
  it('returns the Gemini answer without fallback when the cloud call succeeds', async () => {
    const spy = vi
      .spyOn(GeminiProvider, 'answerQuestion')
      .mockResolvedValue(ok({ text: 'cloud answer' }));
    const res = await executeAiQuestion({ question: 'Mask?', payload, apiKey: '  key-1  ' });
    expect(res.isFallback).toBe(false);
    expect(res.answer.text).toBe('cloud answer');
    expect(spy).toHaveBeenCalledWith({ question: 'Mask?', payload, apiKey: 'key-1' });
  });

  it('flags the local answer as fallback when the cloud call fails', async () => {
    vi.spyOn(GeminiProvider, 'answerQuestion').mockResolvedValue(err('ai.error.http_500'));
    const res = await executeAiQuestion({ question: 'Mask?', payload, apiKey: 'key-1' });
    expect(res.isFallback).toBe(true);
    expect(res.answer.text.length).toBeGreaterThan(0);
  });

  it('uses the local provider without fallback flag when no key is set', async () => {
    const spy = vi.spyOn(GeminiProvider, 'answerQuestion');
    const res = await executeAiQuestion({ question: 'Mask?', payload, apiKey: '   ' });
    expect(spy).not.toHaveBeenCalled();
    expect(res.isFallback).toBe(false);
    expect(res.answer.text.length).toBeGreaterThan(0);
  });
});

describe('executeAndBuildHistory', () => {
  it('builds a history item using the injected clock and id generator', async () => {
    const res = await executeAndBuildHistory(
      'When to ventilate?',
      '',
      { profile: sampleHouseholdProfile, language: 'en', airData: null, plan: null },
      { clock: mockClock, idGen: mockIdGen },
    );
    expect(res.item.id).toBe('test_id_1');
    expect(res.item.timestamp).toBe(mockClock.now());
    expect(res.item.question).toBe('When to ventilate?');
    expect(res.item.answer).toBe(res.answer);
    expect(res.item.isFallback).toBe(false);
  });
});

describe('createAskActions', () => {
  it('clears errors, selects examples, and resets the answer state', () => {
    const setError = vi.fn();
    const setQuestion = vi.fn();
    const setAnswer = vi.fn();
    const setIsFallback = vi.fn();
    const actions = createAskActions(setError, setQuestion, setAnswer, setIsFallback);

    actions.clearError();
    expect(setError).toHaveBeenLastCalledWith(null);

    actions.selectExample('Example?');
    expect(setQuestion).toHaveBeenCalledWith('Example?');
    expect(setError).toHaveBeenCalledTimes(2);

    actions.clearAnswer();
    expect(setAnswer).toHaveBeenCalledWith(null);
    expect(setIsFallback).toHaveBeenCalledWith(false);
  });
});
