import type { z } from 'zod';
import {
  AI_RETRY_DELAY_MS,
  AI_TEMPERATURE,
  EXPLAIN_RESPONSE_SCHEMA,
  EXPLAIN_SYSTEM_PROMPT,
  QA_RESPONSE_SCHEMA,
  QA_SYSTEM_PROMPT,
  TIMEOUT_MS,
} from '../config/ai-constants';
import { GEMINI_API_BASE_URL, GEMINI_MODEL_ID } from '../config/models';
import { createSystemTimers, type Timers } from '../domain/ports';
import { err, ok, type Result } from '../domain/result';
import { buildAllowedNumbers, numbersAreGrounded } from './grounding';
import type {
  AiAnswer,
  AiExplanation,
  AiProvider,
  AnswerQuestionInput,
  ExplainPlanInput,
  SanitizedPayload,
} from './port';
import { AiAnswerSchema, AiExplanationSchema, GeminiResponseSchema } from './schema';

const MAX_ATTEMPTS = 2;
const SYSTEM_TIMERS: Timers = createSystemTimers();

interface GeminiCallParams {
  readonly prompt: string;
  readonly systemPrompt: string;
  readonly schema: unknown;
  readonly apiKey: string;
  readonly timers: Timers;
}

type SingleAttemptOutcome =
  | { readonly text: string; readonly retryable: false }
  | { readonly text?: never; readonly retryable: boolean; readonly error: string };

interface GeminiTaskSpec<TOutput> {
  readonly prompt: string;
  readonly systemPrompt: string;
  readonly schema: unknown;
  readonly timers: Timers;
  readonly outputSchema: z.ZodType<TOutput>;
  readonly isGrounded: (parsed: TOutput, allowed: readonly number[]) => boolean;
}

function extractCandidateOutcome(json: unknown): SingleAttemptOutcome {
  const parsed = GeminiResponseSchema.safeParse(json);
  if (!parsed.success) {
    return { retryable: false, error: 'ai.error.schema_violation' };
  }
  const text = parsed.data.candidates?.[0]?.content?.parts?.[0]?.text;
  return text ? { text, retryable: false } : { retryable: false, error: 'ai.error.empty_response' };
}

async function executeSingleCall(
  url: string,
  body: string,
  apiKey: string,
  timers: Timers,
): Promise<SingleAttemptOutcome> {
  const controller = new AbortController();
  const cancelTimeout = timers.after(TIMEOUT_MS, () => controller.abort());
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-goog-api-key': apiKey,
      },
      body,
      signal: controller.signal,
    });

    if (response.ok) {
      return extractCandidateOutcome(await response.json());
    }

    const isRetryable = response.status === 429 || response.status >= 500;
    return { retryable: isRetryable, error: `ai.error.http_${response.status}` };
  } catch {
    return { retryable: true, error: 'ai.error.network_or_timeout' };
  } finally {
    cancelTimeout();
  }
}

async function callGemini(params: GeminiCallParams): Promise<Result<string, string>> {
  const url = `${GEMINI_API_BASE_URL}/${GEMINI_MODEL_ID}:generateContent`;
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: params.systemPrompt }] },
    contents: [{ parts: [{ text: params.prompt }] }],
    generationConfig: {
      temperature: AI_TEMPERATURE,
      responseMimeType: 'application/json',
      responseSchema: params.schema,
    },
  });

  let lastError = 'ai.error.failed_after_retry';
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const outcome = await executeSingleCall(url, body, params.apiKey, params.timers);
    if (outcome.text !== undefined) return ok(outcome.text);
    lastError = outcome.error;
    if (!outcome.retryable || attempt === MAX_ATTEMPTS) break;
    await params.timers.sleep(AI_RETRY_DELAY_MS);
  }
  return err(lastError);
}

async function executeGeminiTask<TOutput>(
  apiKey: string | undefined,
  payload: SanitizedPayload,
  spec: GeminiTaskSpec<TOutput>,
): Promise<Result<TOutput, string>> {
  if (!apiKey || apiKey.trim().length === 0) {
    return err('ai.error.missing_api_key');
  }

  const res = await callGemini({
    prompt: spec.prompt,
    systemPrompt: spec.systemPrompt,
    schema: spec.schema,
    apiKey,
    timers: spec.timers,
  });
  if (!res.ok) return err(res.error);

  let raw: unknown;
  try {
    raw = JSON.parse(res.value);
  } catch {
    return err('ai.error.schema_violation');
  }

  const parsed = spec.outputSchema.safeParse(raw);
  if (!parsed.success) {
    return err('ai.error.schema_violation');
  }

  const allowed = buildAllowedNumbers(payload);
  if (!spec.isGrounded(parsed.data, allowed)) {
    return err('ai.error.ungrounded_numbers');
  }

  return ok(parsed.data);
}

/** Cloud Gemini AI provider with strict privacy allowlist payload and numerical grounding checks. */
export const GeminiProvider: AiProvider = {
  id: 'gemini',

  explainPlan(input: ExplainPlanInput): Promise<Result<AiExplanation, string>> {
    return executeGeminiTask<AiExplanation>(input.apiKey, input.payload, {
      prompt: `Explain this air quality scenario and actions: ${JSON.stringify(input.payload)}`,
      systemPrompt: EXPLAIN_SYSTEM_PROMPT,
      schema: EXPLAIN_RESPONSE_SCHEMA,
      timers: input.timers ?? SYSTEM_TIMERS,
      outputSchema: AiExplanationSchema,
      isGrounded: (parsed, allowed) =>
        numbersAreGrounded(parsed.summary, allowed) &&
        parsed.highlights.every((h) => numbersAreGrounded(h, allowed)),
    });
  },

  answerQuestion(input: AnswerQuestionInput): Promise<Result<AiAnswer, string>> {
    return executeGeminiTask<AiAnswer>(input.apiKey, input.payload, {
      prompt: JSON.stringify({ context: input.payload, userQuestion: input.question }),
      systemPrompt: QA_SYSTEM_PROMPT,
      schema: QA_RESPONSE_SCHEMA,
      timers: input.timers ?? SYSTEM_TIMERS,
      outputSchema: AiAnswerSchema,
      isGrounded: (parsed, allowed) => numbersAreGrounded(parsed.text, allowed),
    });
  },
};
