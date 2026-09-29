const CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function groqJson<T>(system: string, user: string): Promise<T> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured.");

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(CHAT_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.GROQ_CHAT_MODEL || "openai/gpt-oss-20b",
        temperature: 0.25,
        response_format: { type: "json_object" },
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (response.status === 429 || response.status === 503) {
      lastError = new Error(`Groq request failed (${response.status}).`);
      await sleep(700 * (attempt + 1));
      continue;
    }
    if (!response.ok) throw new Error(`Groq request failed (${response.status}).`);

    const body = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const content = body.choices?.[0]?.message?.content;
    if (!content) throw new Error("Groq returned an empty response.");
    try {
      return JSON.parse(content) as T;
    } catch {
      throw new Error("Groq returned invalid JSON.");
    }
  }

  throw lastError || new Error("Groq request failed.");
}
