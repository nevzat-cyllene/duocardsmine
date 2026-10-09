export type VoiceRecorder = {
  stream: MediaStream;
  recorder: MediaRecorder;
  analyser: AnalyserNode;
  audioContext: AudioContext;
  mimeType: string;
  startedAt: number;
};

function pickMimeType() {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

export function voiceRecordSupported() {
  return (
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== "undefined"
  );
}

export async function startVoiceRecorder(): Promise<VoiceRecorder> {
  if (!voiceRecordSupported()) {
    throw new Error("VOICE_UNSUPPORTED");
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error("VOICE_UNSUPPORTED");
  }

  const audioContext = new AudioCtx();
  if (audioContext.state === "suspended") {
    await audioContext.resume().catch(() => undefined);
  }

  const source = audioContext.createMediaStreamSource(stream);
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 256;
  analyser.smoothingTimeConstant = 0.72;
  source.connect(analyser);

  const mimeType = pickMimeType();
  const recorder = mimeType
    ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 128000 })
    : new MediaRecorder(stream);

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data);
  };

  // Stash chunks on the recorder instance for stopVoiceRecorder.
  (recorder as MediaRecorder & { __chunks?: BlobPart[] }).__chunks = chunks;

  recorder.start(120);
  return {
    stream,
    recorder,
    analyser,
    audioContext,
    mimeType: recorder.mimeType || mimeType || "audio/webm",
    startedAt: Date.now(),
  };
}

export function readAnalyserLevels(analyser: AnalyserNode, barCount = 28): number[] {
  const buffer = new Uint8Array(analyser.fftSize);
  analyser.getByteTimeDomainData(buffer);
  const levels: number[] = [];
  const step = Math.floor(buffer.length / barCount) || 1;
  for (let i = 0; i < barCount; i += 1) {
    let peak = 0;
    const start = i * step;
    const end = Math.min(buffer.length, start + step);
    for (let j = start; j < end; j += 1) {
      const v = Math.abs(buffer[j] - 128) / 128;
      if (v > peak) peak = v;
    }
    // Soft noise floor so quiet moments stay flat.
    levels.push(peak < 0.04 ? 0.04 : Math.min(1, peak * 1.65));
  }
  return levels;
}

/** Single 0–1 amplitude sample for scrolling history waveforms. */
export function readAnalyserRms(analyser: AnalyserNode): number {
  const buffer = new Uint8Array(analyser.fftSize);
  analyser.getByteTimeDomainData(buffer);
  let sum = 0;
  let peak = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    const v = Math.abs(buffer[i] - 128) / 128;
    sum += v * v;
    if (v > peak) peak = v;
  }
  const rms = Math.sqrt(sum / buffer.length);
  // Blend peak + RMS so short consonants still leave a notch.
  const level = Math.min(1, rms * 2.4 + peak * 0.55);
  return level < 0.045 ? 0.04 : level;
}

export async function stopVoiceRecorder(session: VoiceRecorder): Promise<Blob> {
  const { recorder, stream, audioContext } = session;
  const chunks =
    (recorder as MediaRecorder & { __chunks?: BlobPart[] }).__chunks || [];

  const blob = await new Promise<Blob>((resolve, reject) => {
    const finish = () => {
      const type = recorder.mimeType || session.mimeType || "audio/webm";
      resolve(new Blob(chunks, { type }));
    };
    recorder.addEventListener("stop", finish, { once: true });
    recorder.addEventListener(
      "error",
      () => reject(new Error("RECORD_FAILED")),
      { once: true },
    );
    try {
      if (recorder.state === "recording" || recorder.state === "paused") {
        recorder.requestData?.();
        recorder.stop();
      } else {
        finish();
      }
    } catch (error) {
      reject(error instanceof Error ? error : new Error("RECORD_FAILED"));
    }
  });

  stream.getTracks().forEach((track) => track.stop());
  try {
    await audioContext.close();
  } catch {
    /* ignore */
  }

  return blob;
}

export function cancelVoiceRecorder(session: VoiceRecorder | null) {
  if (!session) return;
  try {
    if (session.recorder.state === "recording" || session.recorder.state === "paused") {
      session.recorder.stop();
    }
  } catch {
    /* ignore */
  }
  session.stream.getTracks().forEach((track) => track.stop());
  void session.audioContext.close().catch(() => undefined);
}

export async function transcribeVoiceBlob(
  blob: Blob,
  options?: { language?: string; prompt?: string },
): Promise<string> {
  const form = new FormData();
  const ext = blob.type.includes("mp4") ? "mp4" : blob.type.includes("ogg") ? "ogg" : "webm";
  form.append("audio", blob, `voice.${ext}`);
  if (options?.language) form.append("language", options.language);
  if (options?.prompt) form.append("prompt", options.prompt);

  const res = await fetch("/api/stt", { method: "POST", body: form });
  const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
  if (!res.ok) throw new Error(data.error || "STT_FAILED");
  const text = String(data.text || "").trim();
  if (!text) throw new Error("STT_EMPTY");
  return text;
}
