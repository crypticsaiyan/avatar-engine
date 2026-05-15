from __future__ import annotations

import asyncio
import base64
import json
import os
import re
from typing import Any

import httpx
from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from openai import AsyncOpenAI
from pydantic import BaseModel, Field

from avatar_manifest import validate_avatar_manifest
from personas import get_by_id, load_all
from sessions import SessionRecord, TurnMetrics, now_ms, session_repo
from cartesia_tts import cartesia_tts, CARTESIA_API_KEY
from tts import KOKORO_TIMEOUT, TTSRequest, _kokoro_phonemize, _kokoro_speech
from visemes import build_schedule

router = APIRouter(prefix="/v1", tags=["v1"])

SENTENCE_END_RE = re.compile(r'[.!?]["\']?\s')
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "").strip()
TRANSCRIBE_MODEL = os.getenv("OPENAI_TRANSCRIBE_MODEL", "gpt-4o-mini-transcribe")

LLM_PROVIDER = os.getenv("LLM_PROVIDER", "anthropic").lower().strip()
LLM_MODEL = os.getenv("LLM_MODEL", "")
LLM_API_KEY = (
    os.getenv("LLM_API_KEY")
    or os.getenv("ANTHROPIC_API_KEY")
    or os.getenv("GROQ_API_KEY")
    or os.getenv("OPENROUTER_API_KEY")
    or ""
).strip()


class ProviderConfig(BaseModel):
    name: str = Field(default_factory=lambda: LLM_PROVIDER)
    model: str | None = None


class VoiceConfig(BaseModel):
    voice: str | None = None
    speed: float = 1.0


class SessionOptions(BaseModel):
    max_history_turns: int = 20
    prewarm: bool = True
    debug_metrics: bool = True


class CreateSessionRequest(BaseModel):
    persona_id: str | None = None
    persona: dict[str, Any] | None = None
    provider: ProviderConfig = Field(default_factory=ProviderConfig)
    voice: VoiceConfig = Field(default_factory=VoiceConfig)
    options: SessionOptions = Field(default_factory=SessionOptions)


def _session_payload(session: SessionRecord) -> dict[str, Any]:
    return {
        "session_id": session.session_id,
        "websocket_url": f"/v1/sessions/{session.session_id}/stream",
        "persona": session.persona,
        "capabilities": {
            "websocket": True,
            "textInput": True,
            "audioAppendCommit": True,
            "bargeInCancel": True,
            "serverSessionState": True,
            "visemeBatches": True,
            "metrics": True,
        },
    }


def demo_reply(persona: dict[str, Any], user_text: str) -> str:
    persona_id = persona.get("id", "")
    if persona_id == "dr_chen":
        return (
            "I need specifics. Which trial are you relying on, what was the primary endpoint, "
            "and how clinically meaningful was the effect size?"
        )
    if persona_id == "dr_morrison":
        return (
            "Give me the practical version. Is it once daily, is it covered, and what side effects "
            "will make my patients call the office tomorrow?"
        )
    if persona_id == "dr_patel":
        return (
            "That is interesting. Walk me through the mechanism and the patient selection logic, "
            "especially where resistance patterns might change my decision."
        )
    return f"I heard you say: {user_text}. Give me the clinical reason I should care."


async def _llm_text_stream(session: SessionRecord, user_text: str):
    provider = (session.provider.get("name") or LLM_PROVIDER or "demo").lower()
    model = session.provider.get("model") or LLM_MODEL
    # Resolve key per-provider so GROQ_API_KEY doesn't shadow OPENROUTER_API_KEY.
    if provider == "openrouter":
        api_key = os.getenv("OPENROUTER_API_KEY") or LLM_API_KEY
    elif provider == "groq":
        api_key = os.getenv("GROQ_API_KEY") or LLM_API_KEY
    elif provider == "anthropic":
        api_key = os.getenv("ANTHROPIC_API_KEY") or LLM_API_KEY
    else:
        api_key = LLM_API_KEY
    system_prompt = session.persona.get(
        "systemPrompt",
        f"You are {session.persona.get('name', 'an HCP')}. {session.persona.get('personality', '')}",
    )
    messages = session.history[-session.options.get("max_history_turns", 20) * 2 :]

    if not api_key or "your_" in api_key.lower():
        for token in demo_reply(session.persona, user_text).split(" "):
            yield token + " "
            await asyncio.sleep(0.025)
        return

    if provider == "anthropic":
        from anthropic import AsyncAnthropic

        client = AsyncAnthropic(api_key=api_key)
        async with client.messages.stream(
            model=model or "claude-sonnet-4-20250514",
            max_tokens=220,
            system=system_prompt,
            messages=messages,
        ) as stream:
            async for text in stream.text_stream:
                yield text
        return

    base_url = None
    if provider == "groq":
        base_url = "https://api.groq.com/openai/v1"
        model = model or "llama-3.3-70b-versatile"
    elif provider == "openrouter":
        base_url = "https://openrouter.ai/api/v1"
        model = model or "meta-llama/llama-3.3-70b-instruct"
    else:
        model = model or "gpt-4o"

    client = AsyncOpenAI(api_key=api_key, base_url=base_url)
    stream = await client.chat.completions.create(
        model=model,
        max_tokens=220,
        stream=True,
        messages=[{"role": "system", "content": system_prompt}] + messages,
    )
    async for chunk in stream:
        text = (chunk.choices[0].delta.content or "") if chunk.choices else ""
        if text:
            yield text


async def _transcribe_audio(chunks: list[bytes]) -> str:
    if not chunks:
        raise HTTPException(status_code=400, detail="No input audio chunks were received")
    if not OPENAI_API_KEY:
        raise HTTPException(status_code=503, detail="OPENAI_API_KEY is required for audio commit transcription")
    client = AsyncOpenAI(api_key=OPENAI_API_KEY)
    audio = b"".join(chunks)
    result = await client.audio.transcriptions.create(
        model=TRANSCRIBE_MODEL,
        file=("speech.webm", audio, "audio/webm"),
        response_format="json",
    )
    return result.text.strip()


async def _send(send_lock: asyncio.Lock, websocket: WebSocket, payload: dict[str, Any]) -> None:
    async with send_lock:
        await websocket.send_json(payload)


async def _generate_tts_chunk(
    session: SessionRecord,
    turn: TurnMetrics,
    sentence: str,
    chunk_idx: int,
) -> dict:
    """Generate one TTS chunk (audio + visemes). Pure compute, no socket write.

    Cartesia is the primary path: ~200ms first byte, returns 24kHz PCM plus
    word-level timestamps which we project onto Oculus visemes. Kokoro is used
    as a fallback only when CARTESIA_API_KEY is missing or the request fails.
    """
    voice_id = session.voice.get("voice") or None
    speed = float(session.voice.get("speed") or 1.0)
    tts_started = now_ms()

    if CARTESIA_API_KEY:
        try:
            wav_bytes, visemes, duration_ms = await cartesia_tts(sentence, voice_id=voice_id, speed=speed)
            return {
                "chunk_idx": chunk_idx,
                "wav_bytes": wav_bytes,
                "visemes": visemes,
                "duration_ms": duration_ms,
                "phonemes": "",
                "tts_generation_ms": round(now_ms() - tts_started),
                "provider": "cartesia",
            }
        except Exception as exc:
            # Surface to logs; fall through to Kokoro so the conversation still works.
            print(f"[tts] Cartesia failed for chunk {chunk_idx}: {exc!r} — falling back to Kokoro")

    # Kokoro fallback (slower but self-hosted).
    kokoro_voice = session.voice.get("voice") or TTSRequest.model_fields["voice"].default
    async with httpx.AsyncClient(timeout=KOKORO_TIMEOUT) as client:
        speech_task = asyncio.create_task(_kokoro_speech(client, sentence, kokoro_voice, speed))
        phoneme_task = asyncio.create_task(_kokoro_phonemize(client, sentence))
        wav_bytes, phonemes = await asyncio.gather(speech_task, phoneme_task)
    visemes, duration_ms = build_schedule(phonemes or sentence, wav_bytes)
    return {
        "chunk_idx": chunk_idx,
        "wav_bytes": wav_bytes,
        "visemes": visemes,
        "duration_ms": duration_ms,
        "phonemes": phonemes,
        "tts_generation_ms": round(now_ms() - tts_started),
        "provider": "kokoro",
    }


async def _send_tts_chunk(
    send_lock: asyncio.Lock,
    websocket: WebSocket,
    turn: TurnMetrics,
    chunk: dict,
) -> None:
    """Emit one TTS chunk in order. Visemes are inlined in the audio event
    (avoids race in which a later sentence's viseme.batch overwrites the
    schedule used by the currently playing chunk on the frontend)."""
    if turn.tts_first_audio_ms is None:
        turn.tts_first_audio_ms = round(now_ms() - turn.started_at_ms)
        turn.first_mouth_movement_ms = turn.tts_first_audio_ms

    await _send(send_lock, websocket, {
        "type": "tts.audio.chunk",
        "turnId": turn.turn_id,
        "chunkIdx": chunk["chunk_idx"],
        "audio_b64": base64.b64encode(chunk["wav_bytes"]).decode("ascii"),
        "mime": "audio/wav",
        "duration_ms": chunk["duration_ms"],
        "visemes": chunk["visemes"],
        "phonemes": chunk["phonemes"],
        "final": True,
        "ttsFirstAudioMs": turn.tts_first_audio_ms,
        "firstMouthMovementMs": turn.first_mouth_movement_ms,
        "generationMs": chunk["tts_generation_ms"],
    })


async def _process_turn(
    send_lock: asyncio.Lock,
    websocket: WebSocket,
    session: SessionRecord,
    text: str,
) -> None:
    turn = session.start_turn()
    full_reply = ""
    sentence_buffer = ""
    gen_tasks: list[asyncio.Task] = []
    chunk_idx = 0
    session.add_message("user", text)
    turn.transcript_final_ms = round(now_ms() - turn.started_at_ms)

    await _send(send_lock, websocket, {"type": "transcript.final", "turnId": turn.turn_id, "text": text})
    await _send(send_lock, websocket, {"type": "avatar.state", "turnId": turn.turn_id, "state": "thinking"})

    send_idx = 0  # next task index to emit (must send in spawn order)

    async def flush_ready() -> None:
        """Send any TTS tasks that completed, in spawn order, without blocking."""
        nonlocal send_idx
        while send_idx < len(gen_tasks) and gen_tasks[send_idx].done():
            try:
                chunk = await gen_tasks[send_idx]
                await _send_tts_chunk(send_lock, websocket, turn, chunk)
            except Exception as exc:
                print(f"[tts] chunk {send_idx} failed: {exc!r}")
            send_idx += 1

    async def schedule_sentence(sentence: str) -> None:
        nonlocal chunk_idx
        idx = chunk_idx
        chunk_idx += 1
        gen_tasks.append(asyncio.create_task(_generate_tts_chunk(session, turn, sentence, idx)))

    try:
        async for delta in _llm_text_stream(session, text):
            if session.cancel_requested:
                raise asyncio.CancelledError()
            if turn.llm_first_token_ms is None:
                turn.llm_first_token_ms = round(now_ms() - turn.started_at_ms)
                await _send(send_lock, websocket, {"type": "avatar.state", "turnId": turn.turn_id, "state": "speaking"})
            full_reply += delta
            sentence_buffer += delta
            await _send(send_lock, websocket, {
                "type": "llm.delta",
                "turnId": turn.turn_id,
                "text": delta,
                "llmFirstTokenMs": turn.llm_first_token_ms,
            })
            while True:
                match = SENTENCE_END_RE.search(sentence_buffer)
                if not match:
                    break
                split_at = match.start() + 1
                candidate = sentence_buffer[:split_at].strip()
                sentence_buffer = sentence_buffer[split_at:].lstrip()
                # Require at least 2 words to avoid TTS-ing abbreviation fragments
                # like "Dr" or "1" that result from false-positive regex matches on
                # "Dr. Smith" or "1. First point".  Re-attach to the buffer instead.
                if candidate and len(candidate.split()) >= 2:
                    await schedule_sentence(candidate)
                elif candidate:
                    sentence_buffer = candidate + " " + sentence_buffer
            # Eagerly emit any TTS chunks that finished while the LLM was streaming.
            await flush_ready()

        if sentence_buffer.strip():
            await schedule_sentence(sentence_buffer.strip())
        # Send any remaining tasks in spawn order (awaiting those not yet done).
        for i in range(send_idx, len(gen_tasks)):
            try:
                chunk = await gen_tasks[i]
                await _send_tts_chunk(send_lock, websocket, turn, chunk)
            except Exception as exc:
                print(f"[tts] chunk {i} failed: {exc!r}")
        session.add_message("assistant", full_reply.strip())
        session.finish_turn(turn)
        await _send(send_lock, websocket, {"type": "metrics", **session.metrics_summary()})
        await _send(send_lock, websocket, {"type": "avatar.state", "turnId": turn.turn_id, "state": "idle"})
        await _send(send_lock, websocket, {"type": "turn.complete", "turnId": turn.turn_id, "text": full_reply.strip()})
    except asyncio.CancelledError:
        session.cancel_requested = True
        for task in gen_tasks:
            task.cancel()
        session.finish_turn(turn, cancelled=True)
        await _send(send_lock, websocket, {"type": "turn.cancelled", "turnId": turn.turn_id})
        await _send(send_lock, websocket, {"type": "metrics", **session.metrics_summary()})
        await _send(send_lock, websocket, {"type": "avatar.state", "turnId": turn.turn_id, "state": "idle"})
        raise
    except Exception as exc:
        session.finish_turn(turn)
        await _send(send_lock, websocket, {"type": "error", "turnId": turn.turn_id, "message": str(exc)})
        await _send(send_lock, websocket, {"type": "avatar.state", "turnId": turn.turn_id, "state": "idle"})


@router.get("/health")
def health_v1():
    personas = load_all()
    return {
        "status": "ok",
        "api": "v1",
        "llmProvider": LLM_PROVIDER,
        "llmConfigured": bool(LLM_API_KEY) and "your_" not in LLM_API_KEY.lower(),
        "sttConfigured": bool(OPENAI_API_KEY),
        "avatarManifest": validate_avatar_manifest(personas),
    }


@router.get("/personas")
def list_personas_v1():
    return load_all()


@router.get("/personas/{persona_id}")
def get_persona_v1(persona_id: str):
    persona = get_by_id(persona_id)
    if not persona:
        raise HTTPException(status_code=404, detail="Persona not found")
    return persona


@router.get("/avatars/manifest")
def avatars_manifest():
    return validate_avatar_manifest(load_all())


@router.post("/sessions")
def create_session(req: CreateSessionRequest):
    persona = req.persona
    if not persona and req.persona_id:
        persona = get_by_id(req.persona_id)
    if not persona:
        persona = load_all()[0] if load_all() else None
    if not persona:
        raise HTTPException(status_code=400, detail="A persona or persona_id is required")

    voice_cfg = req.voice.model_dump(exclude_none=True)
    if not voice_cfg.get("voice") and persona.get("voiceId"):
        voice_cfg["voice"] = persona["voiceId"]

    session = session_repo.create(
        persona=persona,
        provider=req.provider.model_dump(),
        voice=voice_cfg,
        options=req.options.model_dump(),
    )
    return _session_payload(session)


@router.get("/sessions/{session_id}/metrics")
def session_metrics(session_id: str):
    session = session_repo.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    return session.metrics_summary()


@router.websocket("/sessions/{session_id}/stream")
async def session_stream(websocket: WebSocket, session_id: str):
    session = session_repo.get(session_id)
    if not session:
        await websocket.close(code=4404)
        return

    await websocket.accept()
    send_lock = asyncio.Lock()
    active_task: asyncio.Task | None = None
    await websocket.send_json({"type": "session.ready", **_session_payload(session)})
    if session.options.get("prewarm", True):
        await websocket.send_json({"type": "avatar.state", "state": "idle", "prewarmed": True})

    try:
        while True:
            evt = await websocket.receive_json()
            evt_type = evt.get("type")

            if evt_type == "text.send":
                text = (evt.get("text") or "").strip()
                if not text:
                    await _send(send_lock, websocket, {"type": "error", "message": "text.send requires text"})
                    continue
                if active_task and not active_task.done():
                    active_task.cancel()
                active_task = asyncio.create_task(_process_turn(send_lock, websocket, session, text))

            elif evt_type == "input_audio.append":
                try:
                    session.audio_chunks.append(base64.b64decode(evt.get("audio_b64") or ""))
                    await _send(send_lock, websocket, {"type": "transcript.partial", "text": "", "receivedAudioBytes": sum(len(c) for c in session.audio_chunks)})
                except Exception as exc:
                    await _send(send_lock, websocket, {"type": "error", "message": f"Invalid audio chunk: {exc}"})

            elif evt_type == "input_audio.commit":
                try:
                    text = await _transcribe_audio(session.audio_chunks)
                    session.audio_chunks.clear()
                    if active_task and not active_task.done():
                        active_task.cancel()
                    active_task = asyncio.create_task(_process_turn(send_lock, websocket, session, text))
                except Exception as exc:
                    await _send(send_lock, websocket, {"type": "error", "message": str(exc)})

            elif evt_type == "turn.cancel":
                session.cancel_requested = True
                if active_task and not active_task.done():
                    active_task.cancel()
                await _send(send_lock, websocket, {"type": "avatar.state", "state": "idle"})

            elif evt_type == "session.update":
                updates = evt.get("session") or {}
                if "persona" in updates and isinstance(updates["persona"], dict):
                    session.persona = updates["persona"]
                if "provider" in updates and isinstance(updates["provider"], dict):
                    session.provider.update(updates["provider"])
                if "voice" in updates and isinstance(updates["voice"], dict):
                    session.voice.update(updates["voice"])
                if "options" in updates and isinstance(updates["options"], dict):
                    session.options.update(updates["options"])
                await _send(send_lock, websocket, {"type": "session.updated", **_session_payload(session)})

            else:
                await _send(send_lock, websocket, {"type": "error", "message": f"Unsupported event type: {evt_type}"})
    except WebSocketDisconnect:
        if active_task and not active_task.done():
            active_task.cancel()
    finally:
        if active_task and not active_task.done():
            active_task.cancel()
