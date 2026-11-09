/** Server-side Microsoft Edge Read Aloud synthesis for the neural card voices. */
import { randomBytes } from "crypto";
import WebSocket from "ws";
import { generateSecMsGecV2 } from "@/lib/edge-tts-gec";

const TRUSTED_CLIENT_TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const CHROMIUM_FULL_VERSION = "143.0.3650.75";
const CHROMIUM_MAJOR = CHROMIUM_FULL_VERSION.split(".")[0];
// edge-tts 7.3+ — Microsoft rejects legacy Sec-MS-GEC v1 on many edges (incl. Vercel).
const SEC_MS_GEC_VERSION = `2-${CHROMIUM_FULL_VERSION}`;
const MIN_AUDIO_BYTES = 600;
const RETRYABLE_ERROR_WINDOW_MS = 1_500;

// Edge's server clock is commonly a few seconds behind a serverless instance.
let clockSkewSeconds = -2;

class EdgeTtsError extends Error {
  statusCode?: number;
  serverDate?: string;
}

function connectionId() {
  return randomBytes(16).toString("hex");
}

function edgeTimestamp() {
  // Edge expects the JavaScript-style timestamp used by Read Aloud, not an
  // RFC 1123 UTC string (which has a comma and a different field order).
  const date = new Date();
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const twoDigits = (value: number) => String(value).padStart(2, "0");
  return (
    `${weekdays[date.getUTCDay()]} ${months[date.getUTCMonth()]} ${twoDigits(date.getUTCDate())} ` +
    `${date.getUTCFullYear()} ${twoDigits(date.getUTCHours())}:${twoDigits(date.getUTCMinutes())}:` +
    `${twoDigits(date.getUTCSeconds())} GMT+0000 (Coordinated Universal Time)`
  );
}

function escapeXml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function ssml(text: string, voice: string, rate: string) {
  const safe = escapeXml(text.slice(0, 400));
  return (
    `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>` +
    `<voice name='${voice}'><prosody pitch='+0Hz' rate='${rate}' volume='+0%'>${safe}</prosody></voice></speak>`
  );
}

function trimMpegPayload(data: Buffer) {
  const limit = Math.min(data.length, 64);
  for (let i = 0; i < limit; i += 1) {
    if (data[i] === 0x49 && data[i + 1] === 0x44 && data[i + 2] === 0x33) {
      return i === 0 ? data : data.subarray(i);
    }
    if (data[i] === 0xff && i + 1 < data.length && (data[i + 1] & 0xe0) === 0xe0) {
      return i === 0 ? data : data.subarray(i);
    }
  }
  return data;
}

function parseAudio(message: Buffer) {
  if (message.length < 2) return null;
  const headerLength = message.readUInt16BE(0);
  if (headerLength < 2 || headerLength > message.length) return null;
  const header = message.subarray(2, headerLength).toString("utf8");
  if (!/Path:audio/i.test(header) || !/Content-Type:audio\/mpeg/i.test(header)) return null;
  const payload = trimMpegPayload(message.subarray(headerLength));
  return payload.length ? payload : null;
}

type EdgeEndpoint = "modern" | "legacy";

function edgeUrl(endpoint: EdgeEndpoint) {
  const gec = generateSecMsGecV2(Date.now() / 1000 + clockSkewSeconds);
  const base = endpoint === "modern"
    ? "wss://api.msedgeservices.com/tts/cognitiveservices/websocket/v1" +
      `?Ocp-Apim-Subscription-Key=${TRUSTED_CLIENT_TOKEN}`
    : "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1" +
      `?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}`;
  return (
    base +
    `&Sec-MS-GEC=${gec}` +
    `&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}` +
    `&ConnectionId=${connectionId()}`
  );
}

function isHandshakeAuthError(error: unknown): error is EdgeTtsError {
  // Classic GEC rejection is 403. Some Azure egress paths return 200 instead of
  // Switching Protocols — still worth one clock-corrected retry when Date is present.
  return (
    error instanceof EdgeTtsError &&
    (error.statusCode === 403 || error.statusCode === 200) &&
    Boolean(error.serverDate)
  );
}

/**
 * A brief connection reset can happen before Edge accepts the WebSocket. Retry
 * only these fast transport failures; timeouts and rejected requests should
 * still return promptly so the browser never waits through two full budgets.
 */
function isRetryableTransportError(error: unknown) {
  const errno = error as NodeJS.ErrnoException;
  if (["ECONNRESET", "ECONNREFUSED", "EPIPE", "ENETUNREACH", "EHOSTUNREACH", "EAI_AGAIN"].includes(errno?.code || "")) {
    return true;
  }
  const message = error instanceof Error ? error.message : String(error);
  return /socket hang up|socket closed without audio|network error|connection reset|connection aborted/i.test(message);
}

function adjustClock(error: EdgeTtsError) {
  if (!error.serverDate) return;
  const serverMs = Date.parse(error.serverDate);
  if (Number.isFinite(serverMs)) clockSkewSeconds = serverMs / 1000 - Date.now() / 1000;
}

function synthesizeOnce(
  text: string,
  voice: string,
  rate: string,
  timeoutMs: number,
  endpoint: EdgeEndpoint,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let lastTextMessage = "";
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // Connection may already be closed after an unsuccessful handshake.
      }
      if (error) {
        reject(error);
        return;
      }
      const audio = Buffer.concat(chunks);
      if (audio.length < MIN_AUDIO_BYTES) reject(new Error("Empty/short Edge audio"));
      else resolve(audio);
    };

    const ws = new WebSocket(edgeUrl(endpoint), {
      // Match edge-tts 7.3.1 WSS_HEADERS (+ muid cookie). Avoid Accept-Encoding on
      // the upgrade request — some edges mishandle it and return HTTP 200.
      headers: {
        Pragma: "no-cache",
        "Cache-Control": "no-cache",
        Origin: "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold",
        "User-Agent":
          `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ` +
          `Chrome/${CHROMIUM_MAJOR}.0.0.0 Safari/537.36 Edg/${CHROMIUM_MAJOR}.0.0.0`,
        "Accept-Language": "en-US,en;q=0.9",
        Cookie: `muid=${randomBytes(16).toString("hex").toUpperCase()};`,
      },
      perMessageDeflate: true,
      handshakeTimeout: timeoutMs,
    });
    const timer = setTimeout(() => finish(new Error("Edge neural TTS timeout")), timeoutMs);

    ws.once("unexpected-response", (request, response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk) => {
        if (chunks.reduce((n, c) => n + c.length, 0) < 240) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
      });
      response.on("end", () => {
        const preview = Buffer.concat(chunks).toString("utf8").replace(/\s+/g, " ").trim().slice(0, 160);
        const error = new EdgeTtsError(
          `Edge neural TTS rejected (${response.statusCode || "unknown"})${preview ? `: ${preview}` : ""}`,
        );
        error.statusCode = response.statusCode;
        error.serverDate = typeof response.headers.date === "string" ? response.headers.date : undefined;
        finish(error);
      });
      response.on("error", () => {
        const error = new EdgeTtsError(`Edge neural TTS rejected (${response.statusCode || "unknown"})`);
        error.statusCode = response.statusCode;
        error.serverDate = typeof response.headers.date === "string" ? response.headers.date : undefined;
        finish(error);
      });
      request.destroy();
    });
    ws.on("open", () => {
      const timestamp = edgeTimestamp();
      ws.send(
        `X-Timestamp:${timestamp}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n` +
          `{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n`,
      );
      ws.send(
        `X-RequestId:${connectionId()}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${timestamp}Z\r\nPath:ssml\r\n\r\n` +
          ssml(text, voice, rate),
      );
    });
    ws.on("message", (data, isBinary) => {
      if (isBinary) {
        const audio = parseAudio(Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer));
        if (audio) chunks.push(audio);
        return;
      }
      const message = typeof data === "string" ? data : Buffer.from(data as ArrayBuffer).toString("utf8");
      lastTextMessage = message.slice(0, 360);
      if (/Path:turn\.end/i.test(message)) finish();
    });
    ws.on("error", (error) => finish(error instanceof Error ? error : new Error(String(error))));
    ws.on("close", () => {
      if (!settled) {
        if (chunks.length) finish();
        else {
          const detail = lastTextMessage.replace(/\s+/g, " ").trim();
          finish(new Error(`Edge neural TTS socket closed without audio${detail ? `: ${detail}` : ""}`));
        }
      }
    });
  });
}

export async function synthesizeEdgeNode(
  text: string,
  voice: string,
  rate = "-8%",
  timeoutMs = 5_500,
): Promise<Buffer> {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) throw new Error("Empty TTS text");
  const startedAt = Date.now();
  try {
    return await synthesizeOnce(cleaned, voice, rate, timeoutMs, "modern");
  } catch (error) {
    if (isHandshakeAuthError(error)) {
      // Handshake Date lets us correct the GEC clock once and retry.
      adjustClock(error);
      return synthesizeOnce(cleaned, voice, rate, timeoutMs, "modern");
    }

    const elapsedMs = Date.now() - startedAt;
    const remainingMs = timeoutMs - elapsedMs;
    if (
      !isRetryableTransportError(error) ||
      elapsedMs > RETRYABLE_ERROR_WINDOW_MS ||
      remainingMs < RETRYABLE_ERROR_WINDOW_MS
    ) {
      throw error;
    }

    // Never extend the route's original timeout budget on a retry.
    // Microsoft is gradually moving Read Aloud traffic between its current
    // cognitive-services host and the legacy Bing host. A fast transport/no-audio
    // failure on one is retried once on the other within the original budget.
    return synthesizeOnce(cleaned, voice, rate, remainingMs, "legacy");
  }
}
