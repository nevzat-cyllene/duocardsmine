import type { EnrichedWord } from "@/lib/ai/schemas";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type EnrichFetchBody = {
  target: string;
  nativeLanguage: string;
  targetLanguage: string;
};

export type EnrichFetchResult =
  | { ok: true; data: EnrichedWord }
  | { ok: false; busy: boolean };

/**
 * Professional enrich: silent retries on 429 / empty examples.
 * Never surfaces raw Groq errors to the UI — caller keeps a soft spinner.
 */
export async function fetchCardEnrich(
  body: EnrichFetchBody,
  options?: { signal?: AbortSignal; attempts?: number },
): Promise<EnrichFetchResult> {
  const attempts = options?.attempts ?? 3;
  let lastBusy = false;

  for (let i = 0; i < attempts; i += 1) {
    if (options?.signal?.aborted) return { ok: false, busy: lastBusy };
    try {
      const response = await fetch("/api/ai/card-enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: options?.signal,
      });
      const data = (await response.json()) as EnrichedWord & {
        error?: string;
        code?: string;
        examples?: unknown;
      };

      if (response.ok) {
        const examples = Array.isArray(data.examples) ? data.examples : [];
        if (examples.length > 0) {
          return { ok: true, data: data as EnrichedWord };
        }
        // Partial dict without chips — retry once more for examples.
        if (i < attempts - 1) {
          await sleep(850 * (i + 1));
          continue;
        }
        return { ok: true, data: data as EnrichedWord };
      }

      lastBusy = response.status === 429 || data?.code === "ENRICH_BUSY";
      if (i < attempts - 1) {
        await sleep((lastBusy ? 1200 : 800) * (i + 1));
        continue;
      }
      return { ok: false, busy: lastBusy };
    } catch {
      if (options?.signal?.aborted) return { ok: false, busy: lastBusy };
      if (i < attempts - 1) {
        await sleep(800 * (i + 1));
        continue;
      }
      return { ok: false, busy: lastBusy };
    }
  }

  return { ok: false, busy: lastBusy };
}
