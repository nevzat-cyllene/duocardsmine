import { settleCardFields } from "@/lib/card-field-placement";
import { MAX_TRANSLATION_LENGTH, type TranslationRequest, type TranslationResult } from "@/lib/translation-contract";

export type CardTranslationState = {
  target: string;
  translation: string;
  lookingUp: boolean;
  error: "" | "translationFailed" | "translationTooLong";
  notice: "" | "translationNoAlternative";
  revision: number;
};

type Send = (request: TranslationRequest, signal: AbortSignal) => Promise<TranslationResult>;

async function sendTranslation(body: TranslationRequest, signal: AbortSignal) {
  const response = await fetch("/api/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(55000)]),
  });
  const result = await response.json();
  if (!response.ok || typeof result.translation !== "string" || !result.translation.trim()) throw new Error("Translation failed");
  return result as TranslationResult;
}

/** Only this controller writes automatic translations. Dictionary requests never do. */
export class CardTranslationController {
  state: CardTranslationState;
  private generation = 0;
  private abort: AbortController | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private history: string[] = [];

  constructor(
    private from: string,
    private to: string,
    initial: { target: string; translation: string },
    private onChange: (state: CardTranslationState) => void,
    private send: Send = sendTranslation,
  ) {
    this.state = { ...initial, lookingUp: false, error: "", notice: "", revision: 0 };
    if (initial.translation) this.history = [initial.translation];
  }

  private update(patch: Partial<CardTranslationState>) {
    this.state = { ...this.state, ...patch };
    this.onChange(this.state);
  }

  cancel() {
    ++this.generation;
    clearTimeout(this.timer);
    this.abort?.abort();
    this.abort = null;
  }

  configure(from: string, to: string) {
    if (from !== this.from || to !== this.to) {
      this.from = from;
      this.to = to;
      this.changeTarget(this.state.target);
    } else if (this.state.target.trim() && (!this.state.translation || this.state.lookingUp)) {
      this.schedule();
    }
  }

  changeTarget(target: string) {
    this.cancel(); // Invalidates even a manual request, before React renders or debounce fires.
    this.history = [];
    this.update({ target, translation: "", error: "", notice: "", lookingUp: false, revision: this.state.revision + 1 });
    this.schedule();
  }

  changeTranslation(translation: string) {
    this.cancel();
    this.history = translation.trim() ? [translation.trim()] : [];
    this.update({ translation, lookingUp: false, error: "", notice: "" });
  }

  private schedule() {
    clearTimeout(this.timer);
    const text = this.state.target.trim();
    if (!text) return;
    if (text.length > MAX_TRANSLATION_LENGTH) {
      this.update({ lookingUp: false, error: "translationTooLong" });
      return;
    }
    this.update({ lookingUp: true });
    this.timer = setTimeout(() => { void this.lookup(false); }, 450);
  }

  async lookup(alternative = Boolean(this.state.translation.trim())) {
    this.cancel();
    const text = this.state.target.trim();
    if (!text) { this.update({ lookingUp: false }); return; }
    if (text.length > MAX_TRANSLATION_LENGTH) {
      this.update({ lookingUp: false, error: "translationTooLong" });
      return;
    }
    const generation = this.generation;
    const abort = new AbortController();
    this.abort = abort;
    this.update({ lookingUp: true, error: "", notice: "" });
    try {
      const result = await this.send({
        text, from: this.from, to: this.to, card: true, alternative,
        previousTranslations: alternative ? this.history.slice(-8) : [],
      }, abort.signal);
      if (generation !== this.generation || abort.signal.aborted) return;
      if (alternative && result.alternativeAvailable === false) {
        this.update({ notice: "translationNoAlternative" });
        return;
      }
      const settled = settleCardFields(text, this.from, this.to, true, result);
      if (!settled) {
        this.update({ error: "translationFailed" });
        return;
      }
      this.history = [...this.history, settled.translation].slice(-8);
      this.update({
        target: settled.target,
        translation: settled.translation,
        revision: this.state.revision + (settled.target !== this.state.target ? 1 : 0),
      });
    } catch {
      if (generation === this.generation && !abort.signal.aborted) this.update({ error: "translationFailed" });
    } finally {
      if (generation === this.generation && !abort.signal.aborted) this.update({ lookingUp: false });
    }
  }
}
