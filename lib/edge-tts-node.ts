/**
 * Node Edge neural TTS for Vercel / environments without Python.
 * Uses api.msedgeservices.com (legacy speech.platform.bing.com returns 403).
 */
import { createHash, randomBytes } from "crypto";
import WebSocket from "ws";

const TRUSTED_CLIENT_TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const CHROMIUM_FULL_VERSION = "143.0.3650.75";
const CHROMIUM_MAJOR = CHROMIUM_FULL_VERSION.split(".")[0];
const SEC_MS_GEC_VERSION = `1-${CHROMIUM_FULL_VERSION}`;
const WIN_EPOCH = 11644473600;
const S_TO_NS = 1e9;

/** Local clocks are often a couple seconds ahead of Edge — nudge avoids first-hit 403. */
let clockSkewSeconds = -2;

function unixNow() {
  return Date.now() / 1000 + clockSkewSeconds;
}

function generateSecMsGec() {
  let ticks = unixNow();
  ticks += WIN_EPOCH;
  ticks -= ticks % 300;
  ticks *= S_TO_NS / 100;
  const str = `${ticks.toFixed(0)}${TRUSTED_CLIENT_TOKEN}`;
  return createHash("sha256").update(str, "ascii").digest("hex").toUpperCase();
}

function connectId() {
  return randomBytes(16).toString("hex");
}

function escapeXml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function dateToString() {
  return new Date().toUTCString().replace("GMT", "GMT+0000 (Coordinated Universal Time)");
}

function mkSsml(text: string, voice: string, rate: string) {
  const safe = escapeXml(text.slice(0, 400));
  return (
    `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>` +
    `<voice name='${voice}'><prosody pitch='+0Hz' rate='${rate}' volume='+0%'>${safe}</prosody></voice></speak>`
  );
}

/** Edge sometimes leaves a header/body `\r\n` before the MPEG frame — browsers reject that. */
function trimMpegPayload(data: Buffer): Buffer {
  const limit = Math.min(data.length, 64);
  for (let i = 0; i < limit; i += 1) {
    // ID3 tag
    if (data[i] === 0x49 && data[i + 1] === 0x44 && data[i + 2] === 0x33) {
      return i === 0 ? data : data.subarray(i);
    }
    // MPEG frame sync (11 bits set)
    if (data[i] === 0xff && i + 1 < data.length && (data[i + 1] & 0xe0) === 0xe0) {
      return i === 0 ? data : data.subarray(i);
    }
  }
  return data;
}

function parseBinaryAudio(message: Buffer): Buffer | null {
  if (message.length < 2) return null;
  const headerLength = message.readUInt16BE(0);
  if (headerLength > message.length || headerLength < 2) return null;
  const header = message.subarray(2, headerLength).toString("utf8");
  if (!/Path:audio/i.test(header)) return null;
  if (!/Content-Type:audio\/mpeg/i.test(header)) return null;
  const raw = message.subarray(headerLength);
  if (!raw.length) return null;
  const data = trimMpegPayload(raw);
  return data.length > 0 ? data : null;
}

export async function synthesizeEdgeNode(
  text: string,
  voice: string,
  rate = "-8%",
  timeoutMs = 12_000,
): Promise<Buffer> {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) throw new Error("Empty TTS text");

  const gec = generateSecMsGec();
  const url =
    `wss://api.msedgeservices.com/tts/cognitiveservices/websocket/v1` +
    `?Ocp-Apim-Subscription-Key=${TRUSTED_CLIENT_TOKEN}` +
    `&Sec-MS-GEC=${gec}&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}` +
    `&ConnectionId=${connectId()}`;

  const headers = {
    Pragma: "no-cache",
    "Cache-Control": "no-cache",
    Origin: "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold",
    "User-Agent":
      `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ` +
      `Chrome/${CHROMIUM_MAJOR}.0.0.0 Safari/537.36 Edg/${CHROMIUM_MAJOR}.0.0.0`,
    "Accept-Encoding": "gzip, deflate, br",
    "Accept-Language": "en-US,en;q=0.9",
    Cookie: `muid=${randomBytes(16).toString("hex").toUpperCase()};`,
  };

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let settled = false;
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {
        /* ignore */
      }
      if (err) reject(err);
      else {
        const audio = Buffer.concat(chunks);
        if (audio.length < 600) reject(new Error("Empty/short Edge audio"));
        else resolve(audio);
      }
    };

    const timer = setTimeout(() => finish(new Error("Edge node TTS timeout")), timeoutMs);
    const ws = new WebSocket(url, { headers });

    ws.on("open", () => {
      const ts = dateToString();
      const reqId = connectId();
      ws.send(
        `X-Timestamp:${ts}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n` +
          `{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n`,
      );
      ws.send(
        `X-RequestId:${reqId}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${ts}Z\r\nPath:ssml\r\n\r\n` +
          mkSsml(cleaned, voice, rate),
      );
    });

    ws.on("message", (data, isBinary) => {
      // In `ws`, text frames often arrive as Buffer too — trust isBinary, not Buffer.isBuffer.
      if (isBinary) {
        const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
        const audio = parseBinaryAudio(buf);
        if (audio) chunks.push(audio);
        return;
      }
      const textMsg = typeof data === "string" ? data : Buffer.from(data as ArrayBuffer).toString("utf8");
      if (/Path:turn\.end/i.test(textMsg)) {
        finish();
      }
    });

    ws.on("error", (error) => {
      const msg = error instanceof Error ? error.message : String(error);
      if (/403|forbidden/i.test(msg)) {
        clockSkewSeconds -= 1;
      }
      finish(error instanceof Error ? error : new Error(msg));
    });

    ws.on("close", () => {
      if (!settled) {
        if (chunks.length) finish();
        else finish(new Error("Edge websocket closed without audio"));
      }
    });
  });
}
