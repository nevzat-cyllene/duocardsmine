"use client";

import { useEffect, useState } from "react";
import { normalizeEnrichedWord, type EnrichedWord } from "@/lib/ai/schemas";
import { hasThreeExamples } from "@/lib/card-content";
import { readClientDict, writeClientDict } from "@/lib/card-dictionary";
import { fetchCardEnrich } from "@/lib/card-enrich-client";
import { MAX_TRANSLATION_LENGTH } from "@/lib/translation-contract";

/** Examples and dictionary details are independent from the editable translation. */
export function useCardDictionary(target: string, native: string, study: string, enabled: boolean, initial: EnrichedWord | null = null) {
  const key = JSON.stringify([target, native, study]);
  const [snapshot, setSnapshot] = useState<{ key: string; data: EnrichedWord | null; loading: boolean }>({ key: "", data: null, loading: false });
  useEffect(() => {
    const value = target.trim();
    if (!value || value.length > MAX_TRANSLATION_LENGTH) {
      setSnapshot({ key, data: null, loading: false });
      return;
    }
    const cached = initial || readClientDict(value, native, study);
    const data = cached ? normalizeEnrichedWord(cached, value) : null;
    const fetchNeeded = enabled && !hasThreeExamples(data);
    setSnapshot({ key, data, loading: fetchNeeded });
    if (!fetchNeeded) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await fetchCardEnrich({ target: value, nativeLanguage: native, targetLanguage: study }, { signal: abort.signal, attempts: 1 });
        if (abort.signal.aborted || !result.ok) return;
        const dictionary = normalizeEnrichedWord(result.data, value);
        writeClientDict(value, native, study, dictionary);
        setSnapshot({ key, data: dictionary, loading: false });
      } finally {
        if (!abort.signal.aborted) setSnapshot((current) => current.key === key ? { ...current, loading: false } : current);
      }
    }, 350);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [target, native, study, key, enabled, initial]);
  return { enriched: snapshot.key === key ? snapshot.data : null, examplesLoading: snapshot.key === key && snapshot.loading };
}
