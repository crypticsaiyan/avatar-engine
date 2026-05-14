import base64
import os

import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from visemes import build_schedule

router = APIRouter()

KOKORO_URL = os.getenv("KOKORO_URL", "http://localhost:8880")
KOKORO_VOICE = os.getenv("KOKORO_VOICE", "af_heart")
KOKORO_TIMEOUT = float(os.getenv("KOKORO_TIMEOUT", "30"))


class TTSRequest(BaseModel):
    text: str
    voice: str = KOKORO_VOICE
    speed: float = 1.0


async def _kokoro_speech(client: httpx.AsyncClient, text: str, voice: str, speed: float) -> bytes:
    resp = await client.post(
        f"{KOKORO_URL}/v1/audio/speech",
        json={
            "model": "kokoro",
            "input": text,
            "voice": voice,
            "speed": speed,
            "response_format": "wav",
        },
    )
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail=f"Kokoro TTS returned {resp.status_code}")
    return resp.content


async def _kokoro_phonemize(client: httpx.AsyncClient, text: str) -> str:
    """Best-effort phonemize. Returns empty string on any error so the caller can degrade."""
    try:
        resp = await client.post(
            f"{KOKORO_URL}/dev/phonemize",
            json={"text": text, "language": "a"},
        )
        if resp.status_code != 200:
            return ""
        data = resp.json()
        return data.get("phonemes") or ""
    except Exception:
        return ""


@router.post("/tts")
async def synthesize(req: TTSRequest):
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="text is empty")

    async def stream_audio():
        async with httpx.AsyncClient(timeout=KOKORO_TIMEOUT) as client:
            async with client.stream(
                "POST",
                f"{KOKORO_URL}/v1/audio/speech",
                json={
                    "model": "kokoro",
                    "input": req.text,
                    "voice": req.voice,
                    "speed": req.speed,
                    "response_format": "wav",
                },
            ) as resp:
                if resp.status_code != 200:
                    raise HTTPException(
                        status_code=502,
                        detail=f"Kokoro TTS returned {resp.status_code}",
                    )
                async for chunk in resp.aiter_bytes(4096):
                    yield chunk

    return StreamingResponse(stream_audio(), media_type="audio/wav")


@router.post("/tts/with-visemes")
async def synthesize_with_visemes(req: TTSRequest):
    """Synthesize speech and return a viseme schedule aligned to the WAV duration.

    Response:
        {
          "audio_b64": "...",            # base64-encoded WAV
          "duration_ms": 1820.0,
          "visemes": [{"viseme": "PP", "t_start": 0.00, "t_end": 0.05}, ...]
        }
    """
    text = req.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="text is empty")

    async with httpx.AsyncClient(timeout=KOKORO_TIMEOUT) as client:
        # Fire speech + phonemize concurrently to hide phonemize latency.
        import asyncio

        speech_task = asyncio.create_task(_kokoro_speech(client, text, req.voice, req.speed))
        phoneme_task = asyncio.create_task(_kokoro_phonemize(client, text))
        wav_bytes, phoneme_str = await asyncio.gather(speech_task, phoneme_task)

    # Empty phoneme string degrades to a single silence frame; frontend
    # then falls back to amplitude-driven mouth motion.
    schedule, duration_ms = build_schedule(phoneme_str or text, wav_bytes)

    return {
        "audio_b64": base64.b64encode(wav_bytes).decode("ascii"),
        "duration_ms": duration_ms,
        "visemes": schedule,
        "phonemes": phoneme_str,
    }
