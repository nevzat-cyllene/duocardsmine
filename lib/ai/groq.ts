const CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export type GroqJsonOptions = {
  temperature?: number;
  timeoutMs?: number;
  maxAttempts?: number;
  /** Set only for the one-step fallback when the configured model is out of daily tokens. */
  model?: string;
  maxCompletionTokens?: number;
  reasoningEffort?: "low" | "medium" | "high";
  finalContentOnly?: boolean;
  signal?: AbortSignal;
};

const DAILY_FALLBACK_MODEL = "openai/gpt-oss-120b";

function extractJsonObject(content: string): unknown {
  const trimmed = content.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error("Groq returned invalid JSON.");
  }
}

/** Groq sends "2.887s" / "250ms" / "2m30s", or a bare retry-after number of seconds. */
function delayMs(value: string | null) {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed) * 1000;
  const milli = trimmed.match(/(\d+(?:\.\d+)?)ms/);
  if (milli) return Number(milli[1]);
  let ms = 0;
  const hours = trimmed.match(/(\d+(?:\.\d+)?)h/);
  const minutes = trimmed.match(/(\d+(?:\.\d+)?)m(?!s)/);
  const seconds = trimmed.match(/(\d+(?:\.\d+)?)s/);
  if (hours) ms += Number(hours[1]) * 3_600_000;
  if (minutes) ms += Number(minutes[1]) * 60_000;
  if (seconds) ms += Number(seconds[1]) * 1000;
  return ms > 0 ? ms : null;
}

function rateLimitWaitMs(response: Response, tryNumber: number) {
  const hinted =
    delayMs(response.headers.get("retry-after"))
    ?? delayMs(response.headers.get("x-ratelimit-reset-tokens"));
  // Token window is a few seconds. Never block the card form on an hourly reset.
  if (hinted != null) return Math.min(4_000, Math.max(400, Math.ceil(hinted) + 200));
  return 900 * tryNumber;
}

function coerceAnswerPayload(parsed: unknown): { answer: string } | null {
  if (!parsed || typeof parsed !== "object") return null;
  const obj = parsed as Record<string, unknown>;
  const answer =
    (typeof obj.answer === "string" && obj.answer) ||
    (typeof obj.reply === "string" && obj.reply) ||
    (typeof obj.message === "string" && obj.message) ||
    (typeof obj.text === "string" && obj.text) ||
    "";
  const clean = String(answer).trim();
  return clean ? { answer: clean } : null;
}

export async function groqJson<T>(
  system: string,
  user: string,
  options: GroqJsonOptions = {},
): Promise<T> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured.");

  const temperature = options.temperature ?? 0.25;
  const timeoutMs = options.timeoutMs ?? 45000;
  const maxAttempts = options.maxAttempts ?? 3;
  const model = options.model || process.env.GROQ_CHAT_MODEL || "openai/gpt-oss-20b";
  const reasoningModel = /gpt-oss/.test(model);

  let lastError: Error | null = null;
  let attempt = 0;
  let rateLimitTries = 0;
  while (attempt < maxAttempts) {
    options.signal?.throwIfAborted();
    try {
      const response = await fetch(CHAT_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          temperature,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
          // Hidden reasoning was consuming the whole daily allowance and leaving
          // the dictionary JSON empty. Keep it short so the answer is the JSON.
          ...(reasoningModel ? { reasoning_effort: options.reasoningEffort ?? "low", max_completion_tokens: options.maxCompletionTokens ?? 2048 } :
            options.maxCompletionTokens ? { max_completion_tokens: options.maxCompletionTokens } : {}),
        }),
        signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
      });

      // English/KU ask for one generation. A 429 is not a generation — the token
      // window refills in a few seconds, so wait and reuse this attempt.
      if (response.status === 429 || response.status === 503) {
        const detail = await response.text();
        lastError = new Error(`Groq request failed (${response.status}).`);
        // The small model's daily token cap is a hard stop. The larger model
        // still has room, so the dictionary can be written there immediately.
        if (/tokens per day/i.test(detail) && model !== DAILY_FALLBACK_MODEL) {
          return groqJson<T>(system, user, { ...options, model: DAILY_FALLBACK_MODEL });
        }
        if (rateLimitTries >= 2) break;
        rateLimitTries += 1;
        await sleep(rateLimitWaitMs(response, rateLimitTries));
        continue;
      }
      if (response.status >= 500) {
        lastError = new Error(`Groq request failed (${response.status}).`);
        attempt += 1;
        if (attempt >= maxAttempts) break;
        await sleep(800 * attempt);
        continue;
      }
      if (!response.ok) throw new Error(`Groq request failed (${response.status}).`);

      const body = (await response.json()) as {
        choices?: Array<{ finish_reason?: string; message?: { content?: string; reasoning?: string; reasoning_content?: string } }>;
      };
      if (options.maxCompletionTokens && body.choices?.[0]?.finish_reason === "length") {
        throw new Error("Groq returned an incomplete response (invalid JSON).");
      }
      const message = body.choices?.[0]?.message;
      const content = message?.content || "";
      const reasoning = message?.reasoning || message?.reasoning_content || "";
      const answer = content || (!options.finalContentOnly && reasoning.includes("{") ? reasoning : "");
      if (!answer) {
        lastError = new Error("Groq returned an empty response.");
        attempt += 1;
        if (attempt >= maxAttempts) break;
        await sleep(500 * attempt);
        continue;
      }

      const parsed = extractJsonObject(answer);
      // Don't collapse dictionary / structured payloads that happen to include
      // "text" / "message" helper fields into a chat { answer } shape.
      const looksStructured =
        parsed
        && typeof parsed === "object"
        && ("examples" in (parsed as object)
          || "definition" in (parsed as object)
          || "translation" in (parsed as object)
          || "target" in (parsed as object)
          || "prompt" in (parsed as object));
      if (!looksStructured) {
        const coerced = coerceAnswerPayload(parsed);
        if (coerced) return coerced as T;
      }
      return parsed as T;
    } catch (error) {
      options.signal?.throwIfAborted();
      lastError = error instanceof Error ? error : new Error("Groq request failed.");
      const retryable =
        /timeout|abort|empty|invalid JSON|429|503|502|500/i.test(lastError.message) ||
        lastError.name === "TimeoutError" ||
        lastError.name === "AbortError";
      attempt += 1;
      if (!retryable || attempt >= maxAttempts) throw lastError;
      await sleep(700 * attempt);
    }
  }

  throw lastError || new Error("Groq request failed.");
}
