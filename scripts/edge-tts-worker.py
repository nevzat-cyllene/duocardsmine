#!/usr/bin/env python3
"""Persistent Edge TTS worker. One JSON request per stdin line → length-prefixed MP3 on stdout.

Protocol:
  stdin:  {"text":"...","voice":"...","rate":"-8%"}\n
  stdout: <uint32 big-endian byte length><mp3 bytes>
  On failure: length 0 (details on stderr)
"""
from __future__ import annotations

import asyncio
import json
import os
import signal
import struct
import sys
import tempfile
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from edge_tts_endpoint import apply_edge_tts_endpoint_fix

apply_edge_tts_endpoint_fix()

import edge_tts
from edge_tts.drm import DRM

MIN_AUDIO = 600
MAX_ATTEMPTS = 3
PID_FILE = Path(tempfile.gettempdir()) / "duocards-edge-tts-worker.pid"


def claim_singleton() -> None:
    """Hot reload orphans previous workers; they fight Edge and add multi-second lag."""
    if PID_FILE.exists():
        try:
            old = int(PID_FILE.read_text(encoding="ascii").strip())
            if old > 0 and old != os.getpid():
                if os.name == "nt":
                    os.system(f"taskkill /F /PID {old} >nul 2>&1")
                else:
                    os.kill(old, signal.SIGTERM)
        except Exception:
            pass
    PID_FILE.write_text(str(os.getpid()), encoding="ascii")


def is_forbidden(exc: BaseException) -> bool:
    msg = str(exc).lower()
    return "403" in msg or "forbidden" in msg


async def fix_clock_skew() -> None:
    """list_voices() applies DRM clock skew from the server Date header."""
    try:
        await asyncio.wait_for(edge_tts.list_voices(), timeout=4.0)
        sys.stderr.write(f"skew adjusted to {DRM.clock_skew_seconds:.1f}s\n")
        sys.stderr.flush()
    except Exception as exc:  # noqa: BLE001
        brief = str(exc).split(", url=", 1)[0][:120]
        sys.stderr.write(f"skew fix failed: {brief}\n")
        sys.stderr.flush()
        # Fallback: nudge skew if server Date path hung/failed.
        if abs(DRM.clock_skew_seconds) < 0.01:
            DRM.adj_clock_skew_seconds(-2.0)


async def synth(text: str, voice: str, rate: str) -> bytes:
    communicate = edge_tts.Communicate(text, voice=voice, rate=rate)
    chunks: list[bytes] = []

    async def _consume() -> bytes:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                chunks.append(chunk["data"])
        return b"".join(chunks)

    # Edge websockets sometimes stall forever; fail fast and retry.
    return await asyncio.wait_for(_consume(), timeout=5.5)


async def synth_with_retry(text: str, voice: str, rate: str) -> bytes:
    last_error: Exception | None = None
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            audio = await synth(text, voice, rate)
            if len(audio) < MIN_AUDIO:
                raise RuntimeError(f"empty/short audio ({len(audio)} bytes)")
            return audio
        except Exception as exc:  # noqa: BLE001
            last_error = exc
            # Keep stderr short — verbose 403 URLs can fill the pipe and deadlock Node.
            brief = str(exc).split(", url=", 1)[0][:120]
            sys.stderr.write(f"attempt {attempt}/{MAX_ATTEMPTS}: {brief}\n")
            sys.stderr.flush()
            if is_forbidden(exc):
                await fix_clock_skew()
            elif attempt < MAX_ATTEMPTS:
                await asyncio.sleep(0.2 * attempt)
    assert last_error is not None
    raise last_error


async def handle_line(line: str) -> None:
    try:
        payload = json.loads(line)
        text = str(payload.get("text") or "")[:220]
        voice = str(payload.get("voice") or "en-US-AndrewNeural")
        rate = str(payload.get("rate") or "-8%")
        if not text.strip():
            raise ValueError("empty text")
        t0 = time.perf_counter()
        audio = await synth_with_retry(text, voice, rate)
        ms = (time.perf_counter() - t0) * 1000
        line = f"ok {ms:.0f}ms {len(audio)}b voice={voice}\n"
        sys.stderr.write(line)
        sys.stderr.flush()
        try:
            Path(tempfile.gettempdir()).joinpath("duocards-tts.log").open("a", encoding="utf-8").write(
                f"{time.strftime('%H:%M:%S')} {line}"
            )
        except Exception:
            pass
        sys.stdout.buffer.write(struct.pack(">I", len(audio)))
        sys.stdout.buffer.write(audio)
        sys.stdout.buffer.flush()
    except Exception as exc:  # noqa: BLE001
        sys.stdout.buffer.write(struct.pack(">I", 0))
        sys.stdout.buffer.flush()
        sys.stderr.write(f"{exc}\n")
        sys.stderr.flush()


async def warmup() -> None:
    # This machine's clock is often ~2s ahead of Edge; pre-nudge avoids first-hit 403s.
    DRM.adj_clock_skew_seconds(-2.0)
    await fix_clock_skew()
    try:
        audio = await synth_with_retry("hi", "en-US-AndrewNeural", "-8%")
        sys.stderr.write(f"warmup ok ({len(audio)} bytes skew={DRM.clock_skew_seconds:.1f})\n")
        sys.stderr.flush()
    except Exception as exc:  # noqa: BLE001
        brief = str(exc).split(", url=", 1)[0][:120]
        sys.stderr.write(f"warmup failed: {brief}\n")
        sys.stderr.flush()


async def main() -> int:
    # Unbuffered binary stdout (Windows pipes otherwise delay MP3 frames).
    try:
        sys.stdout.reconfigure(write_through=True)  # type: ignore[attr-defined]
    except Exception:
        pass
    await warmup()
    sys.stderr.write("READY\n")
    sys.stderr.flush()
    loop = asyncio.get_event_loop()
    while True:
        line = await loop.run_in_executor(None, sys.stdin.readline)
        if not line:
            return 0
        line = line.strip()
        if not line:
            continue
        await handle_line(line)


if __name__ == "__main__":
    claim_singleton()
    raise SystemExit(asyncio.run(main()))
