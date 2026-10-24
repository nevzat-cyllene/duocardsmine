/**
 * Server-side Edge neural TTS.
 *
 * Keep the protocol implementation in edge-tts-universal so token, endpoint,
 * clock-skew, and audio-frame handling stay current with Microsoft's service.
 */
import { Communicate } from "edge-tts-universal";

const MIN_AUDIO_BYTES = 600;

export async function synthesizeEdgeNode(
  text: string,
  voice: string,
  rate = "-8%",
  timeoutMs = 12_000,
): Promise<Buffer> {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) throw new Error("Empty TTS text");

  const communicate = new Communicate(cleaned, {
    voice,
    rate,
    connectionTimeout: timeoutMs,
  });
  const chunks: Buffer[] = [];
  for await (const chunk of communicate.stream()) {
    if (chunk.type === "audio" && chunk.data?.length) chunks.push(chunk.data);
  }

  const audio = Buffer.concat(chunks);
  if (audio.length < MIN_AUDIO_BYTES) throw new Error("Empty/short Edge audio");
  return audio;
}
