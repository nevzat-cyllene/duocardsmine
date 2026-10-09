const STT_URL = "https://api.groq.com/openai/v1/audio/transcriptions";

export type GroqSttOptions = {
  language?: string;
  prompt?: string;
  timeoutMs?: number;
};

/**
 * Transcribe an audio blob via Groq Whisper (OpenAI-compatible audio API).
 */
export async function transcribeAudio(
  file: Blob,
  filename: string,
  options: GroqSttOptions = {},
): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured.");

  const model = process.env.GROQ_STT_MODEL || "whisper-large-v3-turbo";
  const timeoutMs = options.timeoutMs ?? 45000;

  const form = new FormData();
  form.append("file", file, filename || "audio.webm");
  form.append("model", model);
  form.append("response_format", "json");
  if (options.language) form.append("language", options.language);
  if (options.prompt?.trim()) form.append("prompt", options.prompt.trim().slice(0, 800));

  const response = await fetch(STT_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Groq STT failed (${response.status})${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }

  const body = (await response.json()) as { text?: string };
  return String(body.text || "").trim();
}
