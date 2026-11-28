import { z } from 'zod';

z.config({ jitless: true });

export const AiExplanationSchema = z.object({
  summary: z.string().min(5).max(400),
  highlights: z.array(z.string().min(3).max(150)).min(1).max(5),
});

export const AiAnswerSchema = z.object({
  text: z.string().min(5).max(500),
  suggestedActionId: z.string().optional(),
});

const GeminiPartSchema = z.object({ text: z.string().optional() });

const GeminiContentSchema = z.object({ parts: z.array(GeminiPartSchema).optional() });

export const GeminiResponseSchema = z.object({
  candidates: z.array(z.object({ content: GeminiContentSchema.optional() })).optional(),
});
