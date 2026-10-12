#!/usr/bin/env python3
"""One-shot Edge neural TTS (Andrew/Ahmet). Writes raw MP3 bytes to stdout."""
from __future__ import annotations

import asyncio
import sys
from pathlib import Path

# Ensure sibling import works when spawned as absolute script path.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from edge_tts_endpoint import apply_edge_tts_endpoint_fix

apply_edge_tts_endpoint_fix()

import edge_tts
from edge_tts.drm import DRM

MIN_AUDIO = 600
MAX_ATTEMPTS = 3


def is_forbidden(exc: BaseException) -> bool:
    msg = str(exc).lower()
    return "403" in msg or "forbidden" in msg


async def fix_clock_skew() -> None:
    try:
        await asyncio.wait_for(edge_tts.list_voices(), timeout=3.0)
    except Exception:
        if abs(DRM.clock_skew_seconds) < 0.5:
            DRM.adj_clock_skew_seconds(-2.0)


async def synth(text: str, voice: str, rate: str) -> bytes:
    communicate = edge_tts.Communicate(text, voice=voice, rate=rate)
    chunks: list[bytes] = []

    async def _consume() -> bytes:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                chunks.append(chunk["data"])
        return b"".join(chunks)

    return await asyncio.wait_for(_consume(), timeout=5.0)


async def main() -> int:
    if len(sys.argv) < 4:
        sys.stderr.write("usage: edge-tts-synth.py <text> <voice> <rate>\n")
        return 2
    text, voice, rate = sys.argv[1], sys.argv[2], sys.argv[3]
    # Pre-nudge: local clock is often ~2s ahead of Edge (avoids first-hit 403).
    DRM.adj_clock_skew_seconds(-2.0)
    last_error: Exception | None = None
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            audio = await synth(text, voice, rate)
            if len(audio) < MIN_AUDIO:
                raise RuntimeError(f"empty/short audio ({len(audio)} bytes)")
            sys.stdout.buffer.write(audio)
            sys.stdout.buffer.flush()
            return 0
        except Exception as exc:  # noqa: BLE001
            last_error = exc
            brief = str(exc).split(", url=", 1)[0][:120]
            sys.stderr.write(f"attempt {attempt}/{MAX_ATTEMPTS}: {brief}\n")
            sys.stderr.flush()
            if is_forbidden(exc):
                await fix_clock_skew()
            elif attempt < MAX_ATTEMPTS:
                await asyncio.sleep(0.2 * attempt)
    sys.stderr.write(f"{last_error}\n")
    return 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
