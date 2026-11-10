import { hasThreeExamples } from "@/lib/card-content";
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
 * Fast enrich with short silent retries (429 / empty chips).
 * Keeps the UI snappy — no multi-second backoff sleeps.
 */
export async function fetchCardEnrich(
  body: EnrichFetchBody,
  options?: { signal?: AbortSignal; attempts?: number },
): Promise<EnrichFetchResult> {
  const english = body.targetLanguage === "en";
  const attempts = english ? 1 : options?.attempts ?? 2;
  let lastBusy = false;

  for (let i = 0; i < attempts; i += 1) {
    if (options?.signal?.aborted) return { ok: false, busy: lastBusy };
    try {
      const response = await fetch("/api/ai/card-enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: english ? (options?.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(28000)]) : AbortSignal.timeout(28000)) : options?.signal,
      });
      const data = (await response.json()) as EnrichedWord & {
        error?: string;
        code?: string;
        examples?: unknown;
      };

      if (response.ok) {
        if (english) {
          // A gloss is enough to save the card. Missing examples must not discard it.
          if (hasThreeExamples(data) || Boolean((data.translation || "").trim())) {
            return { ok: true, data };
          }
          return { ok: false, busy: false };
        }
        const examples = Array.isArray(data.examples) ? data.examples : [];
        if (examples.length > 0) {
          return { ok: true, data: data as EnrichedWord };
        }
        if (i < attempts - 1) {
          await sleep(320 * (i + 1));
          continue;
        }
        return { ok: true, data: data as EnrichedWord };
      }

      lastBusy = response.status === 429 || data?.code === "ENRICH_BUSY";
      if (i < attempts - 1) {
        await sleep((lastBusy ? 480 : 280) * (i + 1));
        continue;
      }
      return { ok: false, busy: lastBusy };
    } catch {
      if (options?.signal?.aborted) return { ok: false, busy: lastBusy };
      if (i < attempts - 1) {
        await sleep(280 * (i + 1));
        continue;
      }
      return { ok: false, busy: lastBusy };
    }
  }

  return { ok: false, busy: lastBusy };
}
