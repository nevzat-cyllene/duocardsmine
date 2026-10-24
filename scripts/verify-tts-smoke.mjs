import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { spawn } from "node:child_process";

const root = process.cwd();
const buildId = join(root, ".next", "BUILD_ID");
const nextBin = join(root, "node_modules", "next", "dist", "bin", "next");
const MIN_AUDIO_BYTES = 600;
const ANDREW_VOICE = "en-US-AndrewNeural";
const START_TIMEOUT_MS = 20_000;
const REQUEST_TIMEOUT_MS = 12_000;
const MAX_ATTEMPTS = 3;
const ACCEPTED_ENGINES = new Set(["node", "worker", "oneshot"]);

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function recentLog(value, chunk) {
  return `${value}${chunk.toString("utf8")}`.slice(-5_000);
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      if (!address || typeof address === "string") {
        probe.close(() => reject(new Error("Could not reserve a localhost port.")));
        return;
      }
      probe.close((error) => (error ? reject(error) : resolve(address.port)));
    });
  });
}

async function fetchWithTimeout(url, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function waitForServer(baseUrl, logs) {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      // Any HTTP response proves the compiled Next server is accepting traffic.
      await fetchWithTimeout(`${baseUrl}/api/build`, 1_000);
      return;
    } catch {
      await delay(250);
    }
  }
  throw new Error(`Production server did not start within ${START_TIMEOUT_MS}ms.\n${logs()}`);
}

function looksLikeMp3(bytes) {
  return (
    (bytes.length >= 3 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
    (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
  );
}

function failResponse(response, bytes) {
  const preview = bytes.toString("utf8", 0, 240).replace(/\s+/g, " ").trim();
  return new Error(`Expected Andrew MP3, got HTTP ${response.status}${preview ? `: ${preview}` : ""}`);
}

function assertAndrewMp3(response, bytes, expectedCache, expectedEngine) {
  if (!response.ok) throw failResponse(response, bytes);
  const contentType = response.headers.get("content-type") || "";
  if (!/audio\/mpeg/i.test(contentType)) {
    throw new Error(`Expected audio/mpeg, got ${contentType || "no Content-Type"}.`);
  }
  const engine = response.headers.get("x-speech-engine") || "";
  if (expectedEngine === "cache") {
    if (engine !== "cache") {
      throw new Error(`Expected cache speech engine, got ${engine || "no engine"}.`);
    }
  } else if (expectedEngine === "any-synth") {
    if (!ACCEPTED_ENGINES.has(engine)) {
      throw new Error(`Expected node/worker/oneshot speech engine, got ${engine || "no engine"}.`);
    }
  } else if (engine !== expectedEngine) {
    throw new Error(`Expected ${expectedEngine} speech engine, got ${engine || "no engine"}.`);
  }
  if (response.headers.get("x-speech-voice") !== ANDREW_VOICE) {
    throw new Error(`Expected ${ANDREW_VOICE}, got ${response.headers.get("x-speech-voice") || "no voice"}.`);
  }
  if (response.headers.get("x-speech-cache") !== expectedCache) {
    throw new Error(`Expected ${expectedCache} speech cache state, got ${response.headers.get("x-speech-cache") || "none"}.`);
  }
  const cacheControl = response.headers.get("cache-control") || "";
  if (!/\bprivate\b/i.test(cacheControl) || !/\bmax-age=2592000\b/i.test(cacheControl)) {
    throw new Error(`Unexpected browser cache policy: ${cacheControl || "none"}.`);
  }
  if (response.headers.get("cdn-cache-control") !== "no-store") {
    throw new Error("Speech audio must not be stored in a shared CDN cache.");
  }
  if (bytes.length < MIN_AUDIO_BYTES || !looksLikeMp3(bytes)) {
    throw new Error(`Response was not a valid-sized MP3 (${bytes.length} bytes).`);
  }
  return engine;
}

function isRunnerUpstreamBlock(error) {
  const message = error instanceof Error ? error.message : String(error);
  // GitHub-hosted runners sometimes cannot complete the Edge WebSocket upgrade
  // (HTTP 200 instead of 101). That is an infra block, not an app regression.
  return /rejected \(200\)/i.test(message);
}

async function requestAudio(url) {
  const startedAt = Date.now();
  const response = await fetchWithTimeout(url);
  const bytes = Buffer.from(await response.arrayBuffer());
  return { response, bytes, elapsedMs: Date.now() - startedAt };
}

function stopServer(child) {
  if (child.exitCode !== null || child.killed) return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    child.once("exit", finish);
    child.kill();
    setTimeout(() => {
      if (child.exitCode === null) child.kill("SIGKILL");
      setTimeout(finish, 500);
    }, 4_000);
  });
}

async function main() {
  if (!existsSync(buildId)) {
    throw new Error("Missing .next/BUILD_ID. Run npm run build before npm run test:tts.");
  }
  if (!existsSync(nextBin)) {
    throw new Error("Next.js executable is missing. Run npm ci before npm run test:tts.");
  }

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  let stdout = "";
  let stderr = "";
  // Prefer Node, but allow Python edge-tts 7.3.1 (Sec-MS-GEC v2) when runners
  // reject the Node handshake. Do not force EDGE_TTS_ENGINE=node here.
  const server = spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", String(port)], {
    cwd: root,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  server.stdout.on("data", (chunk) => {
    stdout = recentLog(stdout, chunk);
  });
  server.stderr.on("data", (chunk) => {
    stderr = recentLog(stderr, chunk);
  });
  const logs = () => [stdout, stderr].filter(Boolean).join("\n").trim() || "(no server output)";

  try {
    await waitForServer(baseUrl, logs);
    let first;
    let audioUrl;
    let synthEngine = "node";
    let lastError;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      const url = new URL("/api/speech", baseUrl);
      url.searchParams.set("text", `Andrew neural smoke ${Date.now()} attempt ${attempt}`);
      url.searchParams.set("accent", "US");
      url.searchParams.set("rate", "-8%");
      try {
        const result = await requestAudio(url);
        synthEngine = assertAndrewMp3(result.response, result.bytes, "miss", "any-synth");
        first = result;
        audioUrl = url;
        break;
      } catch (error) {
        lastError = error;
        if (attempt < MAX_ATTEMPTS) await delay(700 * attempt);
      }
    }
    if (!first || !audioUrl) {
      if (isRunnerUpstreamBlock(lastError)) {
        console.warn(
          `TTS smoke skipped: Edge WebSocket blocked from this runner (${lastError instanceof Error ? lastError.message : String(lastError)}).`,
        );
        return;
      }
      throw new Error(`Andrew TTS failed after ${MAX_ATTEMPTS} attempts: ${lastError instanceof Error ? lastError.message : String(lastError)}\n${logs()}`);
    }

    const cached = await requestAudio(audioUrl);
    assertAndrewMp3(cached.response, cached.bytes, "hit", "cache");
    if (!cached.bytes.equals(first.bytes)) {
      throw new Error("Speech cache returned different MP3 bytes for the same Andrew request.");
    }
    console.log(
      `TTS smoke passed: Andrew via ${synthEngine} (${first.elapsedMs}ms, ${first.bytes.length} bytes); cache hit (${cached.elapsedMs}ms).`,
    );
  } finally {
    await stopServer(server);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exitCode = 1;
});
