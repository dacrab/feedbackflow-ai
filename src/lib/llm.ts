import "server-only";

import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { generateText, Output } from "ai";
import { LLM_MAX_TOPICS, MAX_RAW_CONTENT_LENGTH, MAX_SEVERITY, RATE_LIMITS } from "@/lib/constants";
import type { LLMProvider } from "@/lib/llm-providers";
import { rateLimit } from "@/lib/rate-limit";
import { type Analysis, AnalysisSchema } from "@/lib/types";

export interface LLMOptions {
  provider: LLMProvider;
  model: string;
  apiKey: string;
}

/** Provider failures that cannot be fixed by retrying this or later items. */
export const FATAL_LLM_ERROR =
  /rate.?limit|per.?day|quota|credit|unauthorized|invalid.?api.?key|abort/i;

const MAX_RETRIES = 2;

/** The app's own limiter fired: transient, not a provider rejection. */
export class ThrottledError extends Error {
  constructor(provider: string) {
    super(`LLM rate limit exceeded for ${provider}. Try again later.`);
    this.name = "ThrottledError";
  }
}

const SYSTEM_PROMPT =
  "You are a feedback classifier. Respond ONLY with a single valid JSON object, no markdown, no explanation:\n" +
  '{"sentiment":"positive|neutral|negative","topics":["tag1","tag2"],"severity_score":1,"summary":"one sentence"}\n' +
  `sentiment: overall tone. topics: 1-${LLM_MAX_TOPICS} short tags. ` +
  `severity_score: 1(trivial)-${MAX_SEVERITY}(critical). summary: ≤20 words.`;

function getModel({ provider, model, apiKey }: LLMOptions) {
  if (provider === "openai" || provider === "openrouter") {
    return createOpenAI({
      apiKey,
      ...(provider === "openrouter" ? { baseURL: "https://openrouter.ai/api/v1" } : {}),
    })(model);
  }
  if (provider === "anthropic") return createAnthropic({ apiKey })(model);
  if (provider === "google") return createGoogleGenerativeAI({ apiKey })(model);
  const unhandled: never = provider;
  throw new Error(`Unsupported LLM provider: ${String(unhandled)}`);
}

/** Strips markdown, code fences and URLs before the model sees user text. */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/```[\s\S]*?```/g, "")
    .replace(/[*_~`#>|]/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_RAW_CONTENT_LENGTH);
}

export async function analyzeFeedback({
  text,
  opts,
  userId,
  signal,
}: {
  text: string;
  opts: LLMOptions;
  userId: string;
  signal?: AbortSignal | undefined;
}): Promise<Analysis> {
  if (!(await rateLimit(`llm:${userId}:${opts.provider}`, RATE_LIMITS.llm))) {
    throw new ThrottledError(opts.provider);
  }

  const { output } = await generateText({
    model: getModel(opts),
    system: SYSTEM_PROMPT,
    output: Output.object({ schema: AnalysisSchema }),
    prompt: `Classify this feedback:\n${normalize(text)}`,
    maxRetries: MAX_RETRIES,
    ...(signal ? { abortSignal: signal } : {}),
  });
  return output;
}
