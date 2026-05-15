"""Cartesia streaming TTS client.

Replaces Kokoro for sub-200ms first-byte latency. Returns raw 16-bit PCM
along with word-level timestamps which we map to Oculus-style visemes via a
lightweight grapheme heuristic. The frontend already knows how to render the
resulting schedule against the audio clock, so the contract here is identical
to the prior Kokoro path: (wav_bytes, viseme_schedule, duration_ms).
"""

from __future__ import annotations

import asyncio
import base64
import json
import os
import re
import struct
import time
from dataclasses import dataclass
from typing import Any

import httpx

CARTESIA_API_KEY = os.getenv("CARTESIA_API_KEY", "").strip()
CARTESIA_MODEL_ID = os.getenv("CARTESIA_MODEL_ID", "sonic-2").strip()
CARTESIA_VERSION = os.getenv("CARTESIA_VERSION", "2024-11-13").strip()
# Default voice (Skylar - Friendly Guide, en, feminine). Override per-session
# via session.voice.voice or the CARTESIA_VOICE_ID env var.
CARTESIA_DEFAULT_VOICE = (
    os.getenv("CARTESIA_VOICE_ID", "").strip()
    or "db6b0ed5-d5d3-463d-ae85-518a07d3c2b4"
)
CARTESIA_SAMPLE_RATE = int(os.getenv("CARTESIA_SAMPLE_RATE", "24000"))
CARTESIA_SSE_URL = "https://api.cartesia.ai/tts/sse"
CARTESIA_TIMEOUT = float(os.getenv("CARTESIA_TIMEOUT", "20"))
# Free tier allows 2 concurrent requests. Cap at 1 so bursts of 3-4 sentences
# don't hit 429.  Set CARTESIA_CONCURRENCY=2 if on a paid plan.
_CARTESIA_SEM: asyncio.Semaphore | None = None


def _get_sem() -> asyncio.Semaphore:
    global _CARTESIA_SEM
    if _CARTESIA_SEM is None:
        limit = int(os.getenv("CARTESIA_CONCURRENCY", "1"))
        _CARTESIA_SEM = asyncio.Semaphore(limit)
    return _CARTESIA_SEM


@dataclass
class VisemeFrame:
    viseme: str
    t_start: float
    t_end: float


# Grapheme -> Oculus viseme heuristic. Handles the common digraphs first so
# 'sh' / 'ch' / 'th' aren't misclassified as single consonants. English only.
_DIGRAPHS = [
    ("sh", "CH"), ("ch", "CH"), ("th", "TH"),
    ("ph", "FF"), ("wh", "U"),  ("gh", "kk"),
    ("ng", "nn"), ("qu", "kk"),
]
_LETTER_VISEME = {
    "a": "aa", "e": "E", "i": "I", "o": "O", "u": "U", "y": "I",
    "b": "PP", "p": "PP", "m": "PP",
    "f": "FF", "v": "FF",
    "d": "DD", "t": "DD",
    "n": "nn", "l": "nn",
    "k": "kk", "g": "kk", "c": "kk", "x": "kk", "q": "kk",
    "j": "CH",
    "s": "SS", "z": "SS",
    "r": "RR",
    "w": "U", "h": "kk",
}


def _word_to_visemes(word: str) -> list[str]:
    """Reduce a word to a sequence of distinct visemes."""
    w = re.sub(r"[^a-z]", "", word.lower())
    out: list[str] = []
    i = 0
    while i < len(w):
        # Digraph match first
        matched = None
        if i + 1 < len(w):
            pair = w[i:i + 2]
            for digraph, viseme in _DIGRAPHS:
                if pair == digraph:
                    matched = (viseme, 2)
                    break
        if matched is None:
            v = _LETTER_VISEME.get(w[i], "DD")
            matched = (v, 1)
        viseme, step = matched
        # Collapse adjacent duplicates so we get fewer, longer frames.
        if not out or out[-1] != viseme:
            out.append(viseme)
        i += step
    return out or ["sil"]


def _build_schedule_from_words(
    words: list[str],
    starts: list[float],
    ends: list[float],
    total_duration_ms: float,
) -> list[dict[str, Any]]:
    """Spread per-word visemes evenly across each word's timestamp window."""
    frames: list[VisemeFrame] = []
    cursor = 0.0
    for word, ts, te in zip(words, starts, ends):
        if frames and frames[-1].t_end < ts:
            # Silence gap between words.
            frames.append(VisemeFrame("sil", frames[-1].t_end, ts))
        visemes = _word_to_visemes(word)
        duration = max(te - ts, 0.04)
        per = duration / len(visemes)
        for i, v in enumerate(visemes):
            f_start = ts + i * per
            f_end = ts + (i + 1) * per if i < len(visemes) - 1 else te
            frames.append(VisemeFrame(v, f_start, f_end))
        cursor = te
    # Tail silence if audio extends beyond the last word.
    audio_end = total_duration_ms / 1000.0
    if frames and frames[-1].t_end < audio_end:
        frames.append(VisemeFrame("sil", frames[-1].t_end, audio_end))
    if not frames:
        frames.append(VisemeFrame("sil", 0.0, audio_end))
    return [{"viseme": f.viseme, "t_start": f.t_start, "t_end": f.t_end} for f in frames]


def _wrap_pcm_as_wav(pcm: bytes, sample_rate: int = CARTESIA_SAMPLE_RATE, channels: int = 1, bits_per_sample: int = 16) -> bytes:
    """Wrap raw little-endian PCM bytes in a minimal WAV/RIFF header so the
    browser <audio> element can play it without extra decoding."""
    byte_rate = sample_rate * channels * bits_per_sample // 8
    block_align = channels * bits_per_sample // 8
    data_size = len(pcm)
    return (
        b"RIFF"
        + struct.pack("<I", 36 + data_size)
        + b"WAVE"
        + b"fmt "
        + struct.pack("<IHHIIHH", 16, 1, channels, sample_rate, byte_rate, block_align, bits_per_sample)
        + b"data"
        + struct.pack("<I", data_size)
        + pcm
    )


async def cartesia_tts(
    sentence: str,
    voice_id: str | None = None,
    speed: float = 1.0,
    context_id: str | None = None,
    continue_: bool = False,
) -> tuple[bytes, list[dict[str, Any]], float, float]:
    """Synthesize a sentence via Cartesia SSE (non-streaming wrapper).

    Returns (wav_bytes, viseme_schedule, duration_ms, first_byte_ms).
    `first_byte_ms` is the time (ms) from request start to the first PCM
    chunk arriving — this is the honest "TTS provider latency" number that
    should be shown on a latency HUD. The full-stream time (until the audio
    is complete) tracks the audio duration itself, since Cartesia generates
    roughly in real-time, so it's misleading as a "TTS cost" metric.

    Pass a stable `context_id` (e.g. one per LLM turn) to thread multiple
    sentences through the same Cartesia voice context. Cartesia keeps the
    voice/style state warm between requests sharing a `context_id`, which
    saves ~30-50ms of per-chunk first-byte overhead and makes stitched
    sentences sound like one continuous utterance. Set `continue_=True` on
    every chunk except the last; Cartesia uses this to keep the context open
    so subsequent chunks can reuse it.
    """
    pcm_parts: list[bytes] = []
    words: list[str] = []
    starts: list[float] = []
    ends: list[float] = []
    first_byte_ms = 0.0

    async for evt in cartesia_tts_stream(
        sentence,
        voice_id=voice_id,
        speed=speed,
        context_id=context_id,
        continue_=continue_,
    ):
        if evt["type"] == "pcm":
            if not pcm_parts:
                first_byte_ms = evt["elapsed_ms"]
            pcm_parts.append(evt["pcm"])
        elif evt["type"] == "timestamps":
            words += evt["words"]
            starts += evt["starts"]
            ends += evt["ends"]

    pcm = b"".join(pcm_parts)
    duration_ms = (len(pcm) / 2 / CARTESIA_SAMPLE_RATE) * 1000.0
    wav = _wrap_pcm_as_wav(pcm)
    if words:
        schedule = _build_schedule_from_words(words, starts, ends, duration_ms)
    else:
        schedule = _build_schedule_fallback(sentence, duration_ms)
    return wav, schedule, duration_ms, first_byte_ms


async def cartesia_tts_stream(
    sentence: str,
    voice_id: str | None = None,
    speed: float = 1.0,
    context_id: str | None = None,
    continue_: bool = False,
):
    """Streaming variant of `cartesia_tts`.

    Yields events as Cartesia produces them:
      {"type": "pcm",        "pcm": bytes, "elapsed_ms": float}
      {"type": "timestamps", "words": [...], "starts": [...], "ends": [...]}
      {"type": "done"}

    The orchestrator can forward each PCM event to the browser immediately,
    so audio playback starts within ~200ms of the request instead of waiting
    for the full clause to finish generating (~800-1200ms for a 6-word
    clause). This is the dominant first-turn latency win.

    Use `cartesia_tts` (the wrapper above) when you need the full audio
    buffer in one call — e.g. for the schedule/duration unit tests, or for
    callers that don't want to manage incremental delivery.
    """
    if not CARTESIA_API_KEY:
        raise RuntimeError("CARTESIA_API_KEY is not configured")

    body: dict[str, Any] = {
        "model_id": CARTESIA_MODEL_ID,
        "transcript": sentence,
        "voice": {"mode": "id", "id": voice_id or CARTESIA_DEFAULT_VOICE},
        "output_format": {
            "container": "raw",
            "encoding": "pcm_s16le",
            "sample_rate": CARTESIA_SAMPLE_RATE,
        },
        "language": "en",
        "add_timestamps": True,
    }
    if context_id:
        body["context_id"] = context_id
        body["continue"] = bool(continue_)
    if speed and abs(speed - 1.0) > 0.01:
        body["speed"] = max(0.5, min(speed, 2.0))

    headers = {
        "X-API-Key": CARTESIA_API_KEY,
        "Cartesia-Version": CARTESIA_VERSION,
        "Content-Type": "application/json",
        "Accept": "text/event-stream",
    }

    started = time.perf_counter()
    async with _get_sem():
        async with httpx.AsyncClient(timeout=CARTESIA_TIMEOUT) as client:
            async with client.stream("POST", CARTESIA_SSE_URL, headers=headers, json=body) as r:
                if r.status_code != 200:
                    err_body = (await r.aread()).decode("utf-8", errors="replace")
                    raise RuntimeError(f"Cartesia {r.status_code}: {err_body[:200]}")
                event = ""
                async for line in r.aiter_lines():
                    if not line:
                        continue
                    if line.startswith("event:"):
                        event = line[6:].strip()
                        continue
                    if line.startswith("data:"):
                        payload = line[5:].strip()
                        if not payload:
                            continue
                        try:
                            data = json.loads(payload)
                        except json.JSONDecodeError:
                            continue
                        if event == "chunk":
                            b64 = data.get("data") or ""
                            if b64:
                                yield {
                                    "type": "pcm",
                                    "pcm": base64.b64decode(b64),
                                    "elapsed_ms": (time.perf_counter() - started) * 1000.0,
                                }
                        elif event == "timestamps":
                            wt = data.get("word_timestamps") or {}
                            yield {
                                "type": "timestamps",
                                "words": wt.get("words") or [],
                                "starts": wt.get("start") or [],
                                "ends": wt.get("end") or [],
                            }
                        elif event == "done":
                            yield {"type": "done"}
                            return


def _build_schedule_fallback(sentence: str, total_duration_ms: float) -> list[dict[str, Any]]:
    """Used when Cartesia returns audio but no word timestamps. Splits the
    sentence into per-word grapheme visemes and distributes them evenly
    across the clip duration so lip sync remains visible."""
    audio_end = total_duration_ms / 1000.0
    tokens = [t for t in re.split(r"\s+", sentence.strip()) if t]
    if not tokens:
        return [{"viseme": "sil", "t_start": 0.0, "t_end": audio_end}]
    all_visemes: list[str] = []
    for tok in tokens:
        all_visemes.extend(_word_to_visemes(tok))
    if not all_visemes:
        return [{"viseme": "sil", "t_start": 0.0, "t_end": audio_end}]
    per = audio_end / len(all_visemes)
    frames: list[dict[str, Any]] = []
    for i, v in enumerate(all_visemes):
        frames.append({"viseme": v, "t_start": i * per, "t_end": (i + 1) * per if i < len(all_visemes) - 1 else audio_end})
    return frames
