import { ChildProcessWithoutNullStreams, spawn } from "child_process";
import path from "path";
import { NextResponse } from "next/server";
import { synthesizeEdgeNode } from "@/lib/edge-tts-node";
import { consumeKuQuota, checkKuQuota } from "@/lib/ku-quota";
import { loadUserPlan } from "@/lib/plan-gate";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Edge neural voices — male preferred where available. */
const VOICES = {
  US: "en-US-AndrewNeural",
  UK: "en-GB-RyanNeural",
  TR: "tr-TR-AhmetNeural",
  DE: "de-DE-ConradNeural",
  ES: "es-ES-AlvaroNeural",
  FR: "fr-FR-HenriNeural",
} as const;

type VoiceKey = keyof typeof VOICES;

const KU_SPEAKER_DEFAULT = process.env.KURDISHTTS_SPEAKER_ID || "kurmanji_6";
const KU_ALLOWED = new Set(["kurmanji_6", "kurmanji_12"]);
const KU_MODEL = "v3";
const KU_TTS_URL = "https://www.kurdishtts.com/api/tts-proxy";

class QuotaError extends Error {
  constructor(message = "QUOTA_EXCEEDED") {
    super(message);
    this.name = "QuotaError";
  }
}

function resolveKuSpeaker(raw: string | null) {
  const value = (raw || "").trim();
  if (KU_ALLOWED.has(value)) return value;
  return KU_ALLOWED.has(KU_SPEAKER_DEFAULT) ? KU_SPEAKER_DEFAULT : "kurmanji_6";
}

type WorkerState = {
  child: ChildProcessWithoutNullStreams;
  ready: boolean;
  busy: boolean;
  buffer: Buffer;
  waitLen: number | null;
  pending: {
    resolve: (bytes: Buffer) => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  } | null;
  readyWaiters: Array<() => void>;
};

type SpeechGlobals = {
  __duocardsAudioCache?: Map<string, { bytes: Buffer; at: number; contentType: string }>;
  __duocardsSpeechPending?: Map<
    string,
    Promise<{ bytes: Buffer; contentType: string; engine?: string; ms?: number }>
  >;
  __duocardsEdgeWorker?: WorkerState | null;
  __duocardsEdgeWorkerChain?: Promise<unknown>;
  __duocardsEdgeWarmed?: boolean;
};

const g = globalThis as typeof globalThis & SpeechGlobals;
const audioCache = g.__duocardsAudioCache ?? (g.__duocardsAudioCache = new Map());
const pending = g.__duocardsSpeechPending ?? (g.__duocardsSpeechPending = new Map());
if (!g.__duocardsEdgeWorkerChain) g.__duocardsEdgeWorkerChain = Promise.resolve();

const CACHE_TTL_MS = 1000 * 60 * 60 * 6;
const MAX_ENTRIES = 80;
// Keep this below the browser fetch budget so a broken upstream reaches the
// fallback once instead of making the client wait through two long attempts.
const SYNTH_TIMEOUT_MS = 6_500;
const KU_SYNTH_TIMEOUT_MS = 18_000;
const MIN_AUDIO_BYTES = 600;
const PYTHON_WORKER = path.join(process.cwd(), "scripts", "edge-tts-worker.py");
const PYTHON_ONESHOT = path.join(process.cwd(), "scripts", "edge-tts-synth.py");

function pythonCommand(): { cmd: string; prefix: string[] } {
  const override = (process.env.EDGE_TTS_PYTHON || process.env.PYTHON || "").trim();
  if (override) return { cmd: override, prefix: [] };
  if (process.platform === "win32") return { cmd: "py", prefix: ["-3"] };
  return { cmd: "python3", prefix: [] };
}

function withTimeout<T>(work: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(new Error(`${label} timeout`)), ms);
    work.then(
      (value) => {
        clearTimeout(id);
        resolve(value);
      },
      (error) => {
        clearTimeout(id);
        reject(error);
      },
    );
  });
}

function remember(key: string, bytes: Buffer, contentType: string) {
  audioCache.set(key, { bytes, at: Date.now(), contentType });
  while (audioCache.size > MAX_ENTRIES) {
    const first = audioCache.keys().next().value;
    if (!first) break;
    audioCache.delete(first);
  }
}

function resolveEdgeRate(raw: string | null): string {
  const value = (raw || "").trim();
  if (!value) return "-8%";
  if (value === "slow") return "-30%";
  if (/^[+-]?\d+%$/.test(value)) return value;
  const num = Number(value);
  if (Number.isFinite(num) && num > 0 && num <= 1.5) {
    const pct = Math.round((num - 1) * 100);
    return `${pct > 0 ? "+" : ""}${pct}%`;
  }
  return "-8%";
}

function resolveVoiceKey(searchParams: URLSearchParams): VoiceKey | "KU" {
  const lang = (searchParams.get("lang") || "").toLowerCase().replace(/_/g, "-");
  const accent = (searchParams.get("accent") || "US").toUpperCase();
  if (lang.startsWith("ku") || accent === "KU") return "KU";
  if (lang.startsWith("tr") || accent === "TR") return "TR";
  if (lang.startsWith("de") || accent === "DE") return "DE";
  if (lang.startsWith("es") || accent === "ES") return "ES";
  if (lang.startsWith("fr") || accent === "FR") return "FR";
  if (lang.startsWith("en-gb") || lang.startsWith("en-uk") || accent === "UK") return "UK";
  return "US";
}

function killWorker(reason?: string) {
  const state = g.__duocardsEdgeWorker ?? null;
  g.__duocardsEdgeWorker = null;
  g.__duocardsEdgeWarmed = false;
  if (!state) return;
  for (const wake of state.readyWaiters.splice(0)) wake();
  if (state.pending) {
    clearTimeout(state.pending.timer);
    state.pending.reject(new Error(reason || "TTS worker died"));
    state.pending = null;
  }
  try {
    state.child.kill("SIGKILL");
  } catch {
    /* ignore */
  }
}

function ensureWorker(): WorkerState {
  const existing = g.__duocardsEdgeWorker;
  if (existing && existing.child.exitCode === null && !existing.child.killed) {
    return existing;
  }

  const { cmd, prefix } = pythonCommand();
  const child = spawn(cmd, [...prefix, "-u", PYTHON_WORKER], {
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
    env: { ...process.env, PYTHONUNBUFFERED: "1" },
  });

  const state: WorkerState = {
    child,
    ready: false,
    busy: false,
    buffer: Buffer.alloc(0),
    waitLen: null,
    pending: null,
    readyWaiters: [],
  };

  const markReady = () => {
    if (state.ready) return;
    state.ready = true;
    for (const wake of state.readyWaiters.splice(0)) wake();
  };

  child.stdout.on("data", (chunk: Buffer) => {
    state.buffer = Buffer.concat([state.buffer, Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)]);
    while (true) {
      if (state.waitLen === null) {
        if (state.buffer.length < 4) return;
        state.waitLen = state.buffer.readUInt32BE(0);
        state.buffer = state.buffer.subarray(4);
      }
      if (state.buffer.length < state.waitLen) return;
      const audio = state.buffer.subarray(0, state.waitLen);
      state.buffer = state.buffer.subarray(state.waitLen);
      state.waitLen = null;
      const req = state.pending;
      state.pending = null;
      state.busy = false;
      if (!req) continue;
      clearTimeout(req.timer);
      if (audio.length >= MIN_AUDIO_BYTES) req.resolve(audio);
      else req.reject(new Error("TTS worker empty audio"));
    }
  });

  child.stderr.on("data", (chunk: Buffer) => {
    const msg = (Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)).toString("utf8");
    if (msg.trim()) console.error("[edge-tts-worker]", msg.trim().slice(0, 180));
    if (/\bREADY\b/.test(msg)) markReady();
  });

  child.on("error", (error) => killWorker(error.message));
  child.on("close", () => {
    if (g.__duocardsEdgeWorker === state) killWorker("TTS worker closed");
  });

  g.__duocardsEdgeWorker = state;
  return state;
}

function waitReady(state: WorkerState, ms = 15_000): Promise<void> {
  if (state.ready) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("TTS worker not ready")), ms);
    state.readyWaiters.push(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

function synthesizeViaWorker(text: string, voice: string, rate: string): Promise<Buffer> {
  const run = async () => {
    const state = ensureWorker();
    await waitReady(state);
    if (state.busy || state.pending) throw new Error("TTS worker busy");
    return new Promise<Buffer>((resolve, reject) => {
      const timer = setTimeout(() => {
        killWorker("TTS worker timeout");
        reject(new Error("TTS worker timeout"));
      }, SYNTH_TIMEOUT_MS);
      state.busy = true;
      state.pending = { resolve, reject, timer };
      state.buffer = Buffer.alloc(0);
      state.waitLen = null;
      try {
        state.child.stdin.write(`${JSON.stringify({ text, voice, rate })}\n`);
      } catch (error) {
        clearTimeout(timer);
        state.pending = null;
        state.busy = false;
        killWorker("TTS worker write failed");
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  };

  const job = (g.__duocardsEdgeWorkerChain ?? Promise.resolve()).then(run, run);
  g.__duocardsEdgeWorkerChain = job.then(
    () => undefined,
    () => undefined,
  );
  return job;
}

function synthesizeViaOneshot(text: string, voice: string, rate: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const { cmd, prefix } = pythonCommand();
    const child = spawn(cmd, [...prefix, "-u", PYTHON_ONESHOT, text, voice, rate], {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    });
    const chunks: Buffer[] = [];
    const errChunks: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("TTS python timeout"));
    }, SYNTH_TIMEOUT_MS);

    child.stdout.on("data", (chunk: Buffer) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    child.stderr.on("data", (chunk: Buffer) => {
      errChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const audio = Buffer.concat(chunks);
      if (code === 0 && audio.length >= MIN_AUDIO_BYTES) {
        resolve(audio);
        return;
      }
      const detail = Buffer.concat(errChunks).toString("utf8").trim().slice(0, 160);
      reject(new Error(detail || `TTS python exit ${code ?? "?"}`));
    });
  });
}

function skipPythonTts() {
  // Vercel / serverless has no Python.
  return Boolean(process.env.VERCEL || process.env.EDGE_TTS_ENGINE === "node");
}

async function synthesize(
  text: string,
  voice: string,
  rate: string,
): Promise<{ bytes: Buffer; engine: string }> {
  const errors: string[] = [];

  // Node (msedgeservices) first everywhere — faster & works without Python.
  try {
    const bytes = await synthesizeEdgeNode(text, voice, rate, SYNTH_TIMEOUT_MS);
    return { bytes, engine: "node" };
  } catch (error) {
    errors.push(`node: ${error instanceof Error ? error.message : String(error)}`);
    console.error("[speech] node failed", error);
  }

  if (!skipPythonTts()) {
    try {
      const bytes = await synthesizeViaWorker(text, voice, rate);
      return { bytes, engine: "worker" };
    } catch (error) {
      errors.push(`worker: ${error instanceof Error ? error.message : String(error)}`);
      console.error("[speech] worker failed", error);
    }

    try {
      const bytes = await synthesizeViaOneshot(text, voice, rate);
      return { bytes, engine: "oneshot" };
    } catch (error) {
      errors.push(`oneshot: ${error instanceof Error ? error.message : String(error)}`);
      console.error("[speech] oneshot failed", error);
    }
  }

  throw new Error(errors.join(" | ").slice(0, 280) || "TTS failed");
}

async function synthesizeKurmanji(
  text: string,
  rateRaw: string | null,
  speakerId: string,
): Promise<Buffer> {
  const apiKey = process.env.KURDISHTTS_TTS_KEY;
  if (!apiKey) throw new Error("KURDISHTTS_TTS_KEY is not configured.");

  let speed = 1;
  if (rateRaw === "slow") speed = 0.75;
  else if (rateRaw && Number.isFinite(Number(rateRaw)) && Number(rateRaw) > 0) {
    speed = Math.min(4, Math.max(0.25, Number(rateRaw)));
  }

  const response = await withTimeout(
    fetch(KU_TTS_URL, {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        text: text.slice(0, 500),
        speaker_id: speakerId,
        dialect: "kurmanji",
        model_version: KU_MODEL,
        format: "mp3",
        speed,
      }),
    }),
    KU_SYNTH_TIMEOUT_MS,
    "kurdishtts",
  );

  if (response.status === 402 || response.status === 403) {
    throw new QuotaError();
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Kurdish TTS failed (${response.status})${detail ? `: ${detail.slice(0, 120)}` : ""}`);
  }
  const audio = Buffer.from(await response.arrayBuffer());
  if (audio.length < MIN_AUDIO_BYTES) throw new Error("Empty/short Kurdish audio");
  return audio;
}

function audioResponse(
  bytes: Buffer,
  contentType: string,
  cacheState: "hit" | "miss" | "shared",
  meta?: { engine?: string; ms?: number; voice?: string },
) {
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(bytes.length),
      // Cache only in the learner's browser; never put card text/audio into a
      // shared CDN cache.
      "Cache-Control": "private, max-age=2592000, immutable",
      "CDN-Cache-Control": "no-store",
      "X-Speech-Cache": cacheState,
      ...(meta?.engine ? { "X-Speech-Engine": meta.engine } : {}),
      ...(typeof meta?.ms === "number" ? { "X-Speech-Ms": String(meta.ms) } : {}),
      ...(meta?.voice ? { "X-Speech-Voice": meta.voice } : {}),
    },
  });
}

/** Browser audio may be cached; transient API errors must never be. */
function noStoreJson(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "CDN-Cache-Control": "no-store",
    },
  });
}

function warmWorker() {
  if (g.__duocardsEdgeWarmed) return;
  g.__duocardsEdgeWarmed = true;
  // Warm the primary Node path (also used on Vercel).
  void synthesizeEdgeNode("hi", VOICES.US, "-8%", 8_000).catch(() => {
    g.__duocardsEdgeWarmed = false;
  });
  if (!skipPythonTts()) {
    void synthesizeViaWorker("hi", VOICES.US, "-8%").catch(() => undefined);
  }
}

// Route modules are evaluated during `next build`; do not spawn a networked
// worker while producing the deployment artifact.
if (process.env.NEXT_PHASE !== "phase-production-build") warmWorker();

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const text = (searchParams.get("text") || "").trim().slice(0, 220);
    if (!text) return noStoreJson({ error: "Missing text" }, 400);

    const voiceKey = resolveVoiceKey(searchParams);
    const edgeVoice = voiceKey === "KU" ? undefined : VOICES[voiceKey];
    const rateParam = searchParams.get("rate");
    const rate = resolveEdgeRate(rateParam);
    const kuSpeaker = resolveKuSpeaker(searchParams.get("speaker"));
    // Bump suffix when node TTS framing changes so corrupted `\r\n`+mp3 entries die.
    const cacheKey =
      voiceKey === "KU"
        ? `KU|${kuSpeaker}|${rateParam || "default"}|${text}`
        : `${voiceKey}|48n4-edge-api|${rate}|${text}`;
    const contentType = "audio/mpeg";

    const cached = audioCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      return audioResponse(cached.bytes, cached.contentType, "hit", { engine: "cache", voice: edgeVoice });
    }

    // Kurmanji API credit: only gate/bill manual speaker taps (`bill=1`).
    // Auto card-flip + prefetch stay free so learning flow keeps audio.
    const billKu = voiceKey === "KU" && searchParams.get("bill") === "1";
    let kuUserId: string | null = null;
    let kuPlan: "FREE" | "PREMIUM" = "FREE";
    if (voiceKey === "KU") {
      try {
        const supabase = await createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          return noStoreJson({ error: "Sign in required", code: "AUTH" }, 401);
        }
        kuUserId = user.id;
        // Free prefetch/auto: skip plan + quota DB — auth alone is enough.
        // Billed taps still need plan + quota check before spending API credit.
        if (billKu) {
          kuPlan = await loadUserPlan(supabase, user.id, user.email);
          const quota = await checkKuQuota(supabase, user.id, kuPlan);
          if (!quota.ok) {
            return noStoreJson(
              {
                error: "QUOTA_EXCEEDED",
                code: "QUOTA_EXCEEDED",
                reason: quota.code,
                weekly: quota.weekly,
                monthly: quota.monthly,
                limit: quota.limit,
              },
              402,
            );
          }
        }
      } catch {
        return noStoreJson({ error: "Sign in required", code: "AUTH" }, 401);
      }
    }

    const existing = pending.get(cacheKey);
    if (existing) {
      const shared = await existing;
      // Prefetch already paid the synth cost — still count a manual tap once.
      if (billKu && kuUserId) {
        const uid = kuUserId;
        const plan = kuPlan;
        void (async () => {
          try {
            const supabase = await createClient();
            await consumeKuQuota(supabase, uid, plan);
          } catch {
            /* ignore */
          }
        })();
      }
      return audioResponse(shared.bytes, shared.contentType, "shared", {
        engine: shared.engine,
        ms: shared.ms,
        voice: edgeVoice,
      });
    }

    const work = (async () => {
      const started = Date.now();
      let bytes: Buffer;
      let engine = "ku";
      if (voiceKey === "KU") {
        bytes = await synthesizeKurmanji(text, rateParam, kuSpeaker);
      } else {
        const synth = await synthesize(text, edgeVoice!, rate);
        bytes = synth.bytes;
        engine = synth.engine;
      }
      const payload = { bytes, contentType, engine, ms: Date.now() - started };
      remember(cacheKey, bytes, contentType);
      return payload;
    })().finally(() => pending.delete(cacheKey));

    pending.set(cacheKey, work);
    const result = await work;
    // Return MP3 first; debit quota after so billed KU TTFB matches free path.
    if (billKu && kuUserId && voiceKey === "KU") {
      const uid = kuUserId;
      const plan = kuPlan;
      void (async () => {
        try {
          const supabase = await createClient();
          await consumeKuQuota(supabase, uid, plan);
        } catch {
          /* don't fail audio if counter write fails */
        }
      })();
    }
    return audioResponse(result.bytes, result.contentType, "miss", {
      engine: result.engine,
      ms: result.ms,
      voice: edgeVoice,
    });
  } catch (error) {
    if (error instanceof QuotaError || (error instanceof Error && error.message === "QUOTA_EXCEEDED")) {
      return noStoreJson(
        { error: "QUOTA_EXCEEDED", code: "QUOTA_EXCEEDED" },
        402,
      );
    }
    console.error("speech error", error);
    const detail = error instanceof Error ? error.message : String(error);
    return noStoreJson({ error: "Speech failed", detail: detail.slice(0, 240) }, 500);
  }
}
