const CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export type GroqJsonOptions = {
  temperature?: number;
  timeoutMs?: number;
  maxAttempts?: number;
};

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

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const response = await fetch(CHAT_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: process.env.GROQ_CHAT_MODEL || "openai/gpt-oss-20b",
          temperature,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (response.status === 429 || response.status === 503 || response.status >= 500) {
        lastError = new Error(`Groq request failed (${response.status}).`);
        await sleep(800 * (attempt + 1));
        continue;
      }
      if (!response.ok) throw new Error(`Groq request failed (${response.status}).`);

      const body = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = body.choices?.[0]?.message?.content;
      if (!content) {
        lastError = new Error("Groq returned an empty response.");
        await sleep(500 * (attempt + 1));
        continue;
      }

      const parsed = extractJsonObject(content);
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
      lastError = error instanceof Error ? error : new Error("Groq request failed.");
      const retryable =
        /timeout|abort|empty|invalid JSON|429|503|502|500/i.test(lastError.message) ||
        lastError.name === "TimeoutError" ||
        lastError.name === "AbortError";
      if (!retryable || attempt === maxAttempts - 1) throw lastError;
      await sleep(700 * (attempt + 1));
    }
  }

  throw lastError || new Error("Groq request failed.");
}
