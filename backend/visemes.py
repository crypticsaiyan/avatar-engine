"""IPA phoneme -> Oculus viseme mapper.

The frontend Three.js avatar exposes 15 Oculus-style viseme morph targets:
sil, PP, FF, TH, DD, kk, CH, SS, nn, RR, aa, E, I, O, U.

Kokoro's /dev/phonemize endpoint returns an espeak-ng style IPA phoneme
string. This module collapses that string to the viseme set above and
distributes the resulting tokens evenly across an audio clip duration so
the frontend can drive morph weights against an audio clock.
"""

from __future__ import annotations

import struct
from dataclasses import dataclass, asdict

# Multi-character IPA combos that must be matched before single chars.
_DIGRAPH_MAP: list[tuple[str, str]] = [
    ("tʃ", "CH"),
    ("dʒ", "CH"),
    ("eɪ", "E"),
    ("aɪ", "aa"),
    ("aʊ", "aa"),
    ("oʊ", "O"),
    ("ɔɪ", "O"),
    ("ɪə", "I"),
    ("eə", "E"),
    ("ʊə", "U"),
]

_CHAR_MAP: dict[str, str] = {
    "p": "PP", "b": "PP", "m": "PP",
    "f": "FF", "v": "FF",
    "θ": "TH", "ð": "TH",
    "t": "DD", "d": "DD",
    "k": "kk", "g": "kk", "ŋ": "kk",
    "ʃ": "CH", "ʒ": "CH",
    "s": "SS", "z": "SS",
    "n": "nn", "l": "nn",
    "r": "RR", "ɹ": "RR", "ɾ": "RR",
    "h": "sil", "j": "I", "w": "U",
    "a": "aa", "ɑ": "aa", "ʌ": "aa", "æ": "aa", "ɐ": "aa",
    "e": "E", "ɛ": "E", "ə": "E", "ɜ": "E", "ɚ": "E",
    "i": "I", "ɪ": "I",
    "o": "O", "ɔ": "O", "ɒ": "O",
    "u": "U", "ʊ": "U",
}

# Per-viseme baseline duration in milliseconds. Plosives are fast,
# diphthong-leaning vowels hold longer. Used as relative weights, then
# scaled to fit the actual TTS audio duration.
_VISEME_WEIGHT: dict[str, float] = {
    "sil": 0.6, "PP": 0.5, "FF": 0.7, "TH": 0.7, "DD": 0.5,
    "kk": 0.5, "CH": 0.8, "SS": 0.8, "nn": 0.7, "RR": 0.7,
    "aa": 1.3, "E": 1.1, "I": 1.0, "O": 1.2, "U": 1.1,
}


@dataclass
class VisemeFrame:
    viseme: str
    t_start: float  # seconds from audio start
    t_end: float


def phonemes_to_visemes(phoneme_str: str) -> list[str]:
    """Collapse an IPA phoneme string into a list of Oculus viseme tokens."""
    tokens: list[str] = []
    i = 0
    s = phoneme_str
    while i < len(s):
        ch = s[i]
        if ch.isspace() or ch in {",", ".", "!", "?", ";", ":", "ˈ", "ˌ", "ː", "'", "-"}:
            if not tokens or tokens[-1] != "sil":
                tokens.append("sil")
            i += 1
            continue
        matched = False
        for combo, vis in _DIGRAPH_MAP:
            if s.startswith(combo, i):
                tokens.append(vis)
                i += len(combo)
                matched = True
                break
        if matched:
            continue
        vis = _CHAR_MAP.get(ch.lower())
        if vis is not None:
            tokens.append(vis)
        i += 1
    return tokens or ["sil"]


def schedule_visemes(tokens: list[str], duration_ms: float) -> list[VisemeFrame]:
    """Distribute viseme tokens across a clip duration weighted by typical length."""
    if duration_ms <= 0 or not tokens:
        return []
    weights = [_VISEME_WEIGHT.get(t, 0.8) for t in tokens]
    total_weight = sum(weights) or 1.0
    unit_ms = duration_ms / total_weight
    cursor = 0.0
    frames: list[VisemeFrame] = []
    for token, w in zip(tokens, weights):
        slot_ms = w * unit_ms
        frames.append(
            VisemeFrame(
                viseme=token,
                t_start=cursor / 1000.0,
                t_end=(cursor + slot_ms) / 1000.0,
            )
        )
        cursor += slot_ms
    # Snap final boundary to clip duration to avoid drift from rounding.
    if frames:
        frames[-1] = VisemeFrame(
            viseme=frames[-1].viseme,
            t_start=frames[-1].t_start,
            t_end=duration_ms / 1000.0,
        )
    return frames


def wav_duration_ms(wav_bytes: bytes) -> float:
    """Compute audio duration from a RIFF/WAVE byte buffer.

    Reads the fmt subchunk for sample rate, channels, and bits per
    sample, then walks subchunks until it finds 'data' for the sample
    byte count. Falls back to a 16-bit/24kHz/mono assumption if the
    header cannot be parsed (Kokoro defaults).
    """
    try:
        if len(wav_bytes) < 44 or wav_bytes[:4] != b"RIFF" or wav_bytes[8:12] != b"WAVE":
            raise ValueError("not a RIFF/WAVE buffer")
        pos = 12
        sample_rate = 24000
        channels = 1
        bits_per_sample = 16
        data_bytes = 0
        while pos + 8 <= len(wav_bytes):
            chunk_id = wav_bytes[pos:pos + 4]
            chunk_size = struct.unpack("<I", wav_bytes[pos + 4:pos + 8])[0]
            body = wav_bytes[pos + 8:pos + 8 + chunk_size]
            if chunk_id == b"fmt ":
                channels = struct.unpack("<H", body[2:4])[0] or 1
                sample_rate = struct.unpack("<I", body[4:8])[0] or 24000
                bits_per_sample = struct.unpack("<H", body[14:16])[0] or 16
            elif chunk_id == b"data":
                data_bytes = chunk_size or (len(wav_bytes) - pos - 8)
                break
            pos += 8 + chunk_size
        bytes_per_sample = max(bits_per_sample // 8, 1)
        frame_size = bytes_per_sample * max(channels, 1)
        if data_bytes <= 0 or sample_rate <= 0:
            raise ValueError("empty data chunk")
        return (data_bytes / frame_size) / sample_rate * 1000.0
    except Exception:
        # Conservative fallback: assume 16-bit mono 24kHz Kokoro output.
        approx = max(len(wav_bytes) - 44, 0) / 2 / 24000 * 1000.0
        return approx


def build_schedule(phoneme_str: str, wav_bytes: bytes) -> tuple[list[dict], float]:
    """Top-level helper: phoneme string + WAV bytes -> (schedule, duration_ms)."""
    duration_ms = wav_duration_ms(wav_bytes)
    tokens = phonemes_to_visemes(phoneme_str)
    frames = schedule_visemes(tokens, duration_ms)
    return [asdict(f) for f in frames], duration_ms
