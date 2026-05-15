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
from cartesia_tts import cartesia_tts, cartesia_tts_stream, CARTESIA_API_KEY, _build_schedule_from_words, _build_schedule_fallback, _wrap_pcm_as_wav, CARTESIA_SAMPLE_RATE
from tts import KOKORO_TIMEOUT, TTSRequest, _kokoro_phonemize, _kokoro_speech
from visemes import build_schedule

router = APIRouter(prefix="/v1", tags=["v1"])

# ---------------------------------------------------------------------------
# TTS text normalization — convert clinical/medical abbreviations and acronyms
# into pronunciable forms before sending to Cartesia so they aren't read
# letter-by-letter.
# ---------------------------------------------------------------------------
_ACRONYM_MAP: dict[str, str] = {
    # Trial names
    "KEYNOTE-024": "keynote zero twenty four",
    "KEYNOTE-189": "keynote one eighty nine",
    "KEYNOTE-407": "keynote four oh seven",
    "KEYNOTE-522": "keynote five twenty two",
    "CHECKMATE-816": "checkmate eight sixteen",
    "CHECKMATE-9LA": "checkmate nine L A",
    "PACIFIC": "pacific",
    "FLAURA": "flaura",
    "ADAURA": "adaura",
    "ALEX": "alex",
    "ALESIA": "alesia",
    "CROWN": "crown",
    # Genes / biomarkers
    "EGFR": "E G F R",
    "ALK": "A L K",
    "ROS1": "R O S 1",
    "KRAS": "K RAS",
    "BRAF": "B RAF",
    "MET": "met",
    "NTRK": "N T R K",
    "PD-L1": "P D L 1",
    "PDL1": "P D L 1",
    "HER2": "her two",
    "BRCA": "B R C A",
    "BRCA1": "B R C A 1",
    "BRCA2": "B R C A 2",
    "MSI-H": "M S I high",
    "dMMR": "d M M R",
    "TMB": "T M B",
    # Drug classes / terms
    "NSCLC": "N S C L C",
    "SCLC": "S C L C",
    "OS": "overall survival",
    "PFS": "progression free survival",
    "ORR": "objective response rate",
    "DFS": "disease free survival",
    "pCR": "pathological complete response",
    "CR": "complete response",
    "PR": "partial response",
    "SD": "stable disease",
    "TKI": "T K I",
    "ICI": "I C I",
    "CAR-T": "car T",
    "ADC": "A D C",
    "IV": "intravenous",
    "SQ": "subcutaneous",
    "QD": "once daily",
    "BID": "twice daily",
    "TID": "three times daily",
    "QOD": "every other day",
    "mg": "milligrams",
    "μg": "micrograms",
    "mL": "milliliters",
    # Organizations
    "FDA": "F D A",
    "EMA": "E M A",
    "NCCN": "N C C N",
    "ASCO": "asco",
    "ESMO": "esmo",
    "WHO": "W H O",
}

# Compiled substitution list: longest matches first to avoid partial clobber.
_NORM_SUBS = sorted(_ACRONYM_MAP.items(), key=lambda x: -len(x[0]))


def _normalize_for_tts(text: str) -> str:
    """Replace medical acronyms with pronunciable expansions."""
    for abbr, expansion in _NORM_SUBS:
        # Word-boundary match, case-sensitive for all-caps terms.
        text = re.sub(r'(?<!\w)' + re.escape(abbr) + r'(?!\w)', expansion, text)
    return text


# Sentence boundaries (full stop / question / exclamation, optional close-quote, then whitespace).
SENTENCE_END_RE = re.compile(r'[.!?]["\']?\s')
# Clause boundaries (comma / semicolon / colon, then whitespace). Splitting on
# these means TTS for the first clause can fire while the LLM is still emitting
# the rest of the sentence — the biggest single latency win in a streaming
# pipeline. A number-comma guard ("12,000") lives in `_find_split`.
CLAUSE_END_RE = re.compile(r'[,;:]\s')
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "").strip()
TRANSCRIBE_MODEL = os.getenv("OPENAI_TRANSCRIBE_MODEL", "gpt-4o-mini-transcribe")

LLM_PROVIDER = os.getenv("LLM_PROVIDER", "anthropic").lower().strip()
LLM_MODEL = os.getenv("LLM_MODEL", "")
# Provider → env var holding that provider's API key. We pick the key that
# matches the active provider rather than first-found, so that running with
# `LLM_PROVIDER=anthropic` while a stale GROQ_API_KEY is in the environment
# doesn't silently send Groq's key to Anthropic.
_PROVIDER_KEY_ENV = {
    "anthropic": "ANTHROPIC_API_KEY",
    "groq": "GROQ_API_KEY",
    "openrouter": "OPENROUTER_API_KEY",
    "openai": "OPENAI_API_KEY",
}


def _key_for_provider(name: str) -> str:
    """Return the configured API key for `name`, honoring an explicit
    LLM_API_KEY override. Empty string when nothing is configured (we then
    fall back to demo replies in `_llm_text_stream`)."""
    explicit = (os.getenv("LLM_API_KEY") or "").strip()
    if explicit:
        return explicit
    env = _PROVIDER_KEY_ENV.get((name or "").lower())
    return (os.getenv(env, "") if env else "").strip()


# Module-level key for the default provider (used by `health_v1` only).
LLM_API_KEY = _key_for_provider(LLM_PROVIDER)


def _find_split(buffer: str) -> tuple[int, str] | None:
    """Find the earliest split point in `buffer`.

    Returns (split_index, kind) where kind is either "sentence" (`.`/`!`/`?`,
    optional close-quote) or "clause" (`,`/`;`/`:`). The returned index is the
    position **after** the punctuation (and after a sentence's optional close
    quote) so that the chunk text reads naturally — `.` keeps its `"`, and a
    clause `,` is followed by whitespace stripped on the next iteration.

    Skips commas that look like number separators so "1,000" / "1,234,567"
    don't fragment the TTS stream.
    """
    sentence_match = SENTENCE_END_RE.search(buffer)
    sentence_idx = sentence_match.start() if sentence_match else None
    # Sentence split point includes the optional close-quote: `."` / `?'`.
    # Trailing whitespace (one char in our regex) is dropped via -1.
    sentence_split = sentence_match.end() - 1 if sentence_match else None

    clause_idx: int | None = None
    for m in CLAUSE_END_RE.finditer(buffer):
        i = m.start()
        ch = buffer[i]
        # Number-comma guard: digits on both sides → not a clause boundary.
        if ch == "," and i > 0 and i + 1 < len(buffer):
            if buffer[i - 1].isdigit() and buffer[i + 1].isdigit():
                continue
        clause_idx = i
        break

    if sentence_idx is None and clause_idx is None:
        return None
    if sentence_idx is None:
        return (clause_idx + 1, "clause")  # type: ignore[arg-type]
    if clause_idx is None:
        return (sentence_split, "sentence")  # type: ignore[return-value]
    # Earliest match wins; on a tie, sentence end wins (more natural break).
    if sentence_idx <= clause_idx:
        return (sentence_split, "sentence")  # type: ignore[return-value]
    return (clause_idx + 1, "clause")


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
    # Resolve the API key against the *session's* provider, not the module-level
    # default. This makes per-session provider overrides work correctly and
    # prevents accidental cross-provider key leakage.
    api_key = _key_for_provider(provider)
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
        # Direct Anthropic SDK — no OpenRouter routing hops. The Anthropic
        # SSE stream typically yields its first token in 350-600ms vs.
        # 1500-3000ms when routed through OpenRouter or another aggregator.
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


async def _stream_tts_sentence(
    send_lock: asyncio.Lock,
    websocket: WebSocket,
    session: SessionRecord,
    turn: TurnMetrics,
    sentence: str,
    chunk_idx: int,
    prev_done: asyncio.Event | None,
    my_done: asyncio.Event,
    cancel_evt: asyncio.Event,
) -> None:
    """Stream one sentence's audio to the browser as Cartesia produces it.

    Two architectural rules:

      * **PCM is forwarded incrementally** — every Cartesia `chunk` event
        becomes one `tts.audio.chunk` websocket message. The browser's
        WebAudio scheduler stitches consecutive sub-chunks gaplessly via
        the same `nextStartTime` mechanism it already uses for sentences,
        so audio starts ~200ms after the request instead of ~800-1200ms.
      * **Writes serialize per turn** — each sentence's task waits on
        `prev_done` before sending its first sub-chunk. Generation runs
        concurrently across sentences, but ordering on the wire is
        preserved without buffering the whole sentence.

    Visemes need word timestamps, which Cartesia emits *after* the audio
    completes, so the *last* sub-chunk for the sentence carries the schedule
    via a "patch" event the frontend understands (`tts.audio.schedule`).
    """
    voice_id = session.voice.get("voice") or None
    speed = float(session.voice.get("speed") or 1.0)
    tts_started = now_ms()
    sub_idx = 0
    pcm_collected: list[bytes] = []
    words: list[str] = []
    starts: list[float] = []
    ends: list[float] = []
    first_byte_ms: float | None = None

    # Wait for the previous sentence's stream to finish writing before we
    # start emitting our own. Generation already happened in parallel by the
    # time we get here; this gate is purely about wire-order.
    if prev_done is not None:
        await prev_done.wait()
    if cancel_evt.is_set():
        my_done.set()
        return

    if not CARTESIA_API_KEY:
        # No streaming Kokoro — fall back to the buffered path so we still
        # produce audio, just without the streaming win.
        chunk = await _generate_tts_chunk(session, turn, sentence, chunk_idx)
        await _send_tts_chunk(send_lock, websocket, turn, chunk, final=True)
        my_done.set()
        return

    try:
        async for evt in cartesia_tts_stream(
            sentence,
            voice_id=voice_id,
            speed=speed,
            context_id=getattr(turn, "cartesia_context_id", None),
            continue_=True,
        ):
            if cancel_evt.is_set():
                break

            if evt["type"] == "pcm":
                pcm = evt["pcm"]
                if first_byte_ms is None:
                    first_byte_ms = evt["elapsed_ms"]
                    # Honest "TTS provider time" for the HUD: when the first
                    # audio bytes arrived from Cartesia, not when the full
                    # clause finished generating.
                    if turn.tts_first_audio_ms is None:
                        turn.tts_first_audio_ms = round(now_ms() - turn.started_at_ms)
                        turn.first_mouth_movement_ms = turn.tts_first_audio_ms
                pcm_collected.append(pcm)
                wav = _wrap_pcm_as_wav(pcm)
                await _send(send_lock, websocket, {
                    "type": "tts.audio.chunk",
                    "turnId": turn.turn_id,
                    "chunkIdx": chunk_idx,
                    "subIdx": sub_idx,
                    "audio_b64": base64.b64encode(wav).decode("ascii"),
                    "mime": "audio/wav",
                    "duration_ms": (len(pcm) / 2 / CARTESIA_SAMPLE_RATE) * 1000.0,
                    # Visemes for sub-chunks are empty: the schedule arrives
                    # with the timestamps event after all PCM is delivered.
                    # The frontend falls back to amplitude-driven mouth motion
                    # for the brief window before the schedule lands.
                    "visemes": [],
                    "phonemes": "",
                    "final": False,
                    "ttsFirstAudioMs": turn.tts_first_audio_ms,
                    "firstMouthMovementMs": turn.first_mouth_movement_ms,
                    "ttsGenerationMs": round(first_byte_ms),
                    "generationMs": round(first_byte_ms),
                })
                sub_idx += 1

            elif evt["type"] == "timestamps":
                words += evt["words"]
                starts += evt["starts"]
                ends += evt["ends"]

        # All PCM delivered. Build the viseme schedule and send it as a
        # follow-up event keyed by (turnId, chunkIdx) so the frontend can
        # attach it to the already-queued audio.
        full_pcm = b"".join(pcm_collected)
        duration_ms = (len(full_pcm) / 2 / CARTESIA_SAMPLE_RATE) * 1000.0
        if words:
            schedule = _build_schedule_from_words(words, starts, ends, duration_ms)
        else:
            schedule = _build_schedule_fallback(sentence, duration_ms)
        await _send(send_lock, websocket, {
            "type": "tts.audio.schedule",
            "turnId": turn.turn_id,
            "chunkIdx": chunk_idx,
            "visemes": schedule,
            "duration_ms": duration_ms,
        })
    except Exception as exc:
        print(f"[tts] streaming chunk {chunk_idx} failed: {exc!r}")
        # Best-effort: emit an empty final marker so the client doesn't hang
        # waiting for more audio.
        await _send(send_lock, websocket, {
            "type": "tts.audio.error",
            "turnId": turn.turn_id,
            "chunkIdx": chunk_idx,
            "message": str(exc),
        })
    finally:
        my_done.set()


async def _generate_tts_chunk(
    session: SessionRecord,
    turn: TurnMetrics,
    sentence: str,
    chunk_idx: int,
) -> dict:
    """Generate one TTS chunk (audio + visemes). Pure compute, no socket write.

    Used only by the Kokoro fallback path now — the Cartesia path streams
    sub-chunks directly via `_stream_tts_sentence`.
    """
    voice_id = session.voice.get("voice") or None
    speed = float(session.voice.get("speed") or 1.0)
    tts_started = now_ms()

    if CARTESIA_API_KEY:
        try:
            wav_bytes, visemes, duration_ms, first_byte_ms = await cartesia_tts(
                sentence,
                voice_id=voice_id,
                speed=speed,
                context_id=getattr(turn, "cartesia_context_id", None),
                continue_=True,
            )
            return {
                "chunk_idx": chunk_idx,
                "wav_bytes": wav_bytes,
                "visemes": visemes,
                "duration_ms": duration_ms,
                "phonemes": "",
                # Honest provider time = first-byte, not full generation.
                "tts_generation_ms": round(first_byte_ms),
                "provider": "cartesia",
            }
        except Exception as exc:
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
    final: bool = True,
) -> None:
    """Emit one buffered TTS chunk (Kokoro fallback path only).

    The Cartesia streaming path uses `_stream_tts_sentence` instead, which
    forwards Cartesia PCM events to the browser as they arrive.
    """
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
        "final": final,
        "ttsFirstAudioMs": turn.tts_first_audio_ms,
        "firstMouthMovementMs": turn.first_mouth_movement_ms,
        "ttsGenerationMs": chunk["tts_generation_ms"],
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
    # Each sentence becomes one task that streams Cartesia → websocket and
    # signals its `done` event when finished. The next sentence's task waits
    # on the previous `done` before emitting its first sub-chunk, so wire
    # order is preserved while generation runs concurrently.
    sentence_tasks: list[asyncio.Task] = []
    sentence_done_events: list[asyncio.Event] = []
    cancel_evt = asyncio.Event()
    chunk_idx = 0
    session.add_message("user", text)
    turn.transcript_final_ms = round(now_ms() - turn.started_at_ms)

    await _send(send_lock, websocket, {"type": "transcript.final", "turnId": turn.turn_id, "text": text})
    await _send(send_lock, websocket, {"type": "avatar.state", "turnId": turn.turn_id, "state": "thinking"})

    async def schedule_sentence(sentence: str) -> None:
        nonlocal chunk_idx
        idx = chunk_idx
        chunk_idx += 1
        my_done = asyncio.Event()
        prev_done = sentence_done_events[-1] if sentence_done_events else None
        sentence_done_events.append(my_done)
        sentence_tasks.append(asyncio.create_task(_stream_tts_sentence(
            send_lock, websocket, session, turn, _normalize_for_tts(sentence), idx,
            prev_done, my_done, cancel_evt,
        )))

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
                found = _find_split(sentence_buffer)
                if not found:
                    break
                split_at, kind = found
                candidate = sentence_buffer[:split_at].strip()
                sentence_buffer = sentence_buffer[split_at:].lstrip()
                # Sentence ends keep the existing 2-word minimum so abbreviation
                # fragments like "Dr." / "1." / "Mrs." re-attach instead of
                # firing a tiny TTS call.
                # Clause ends fire much more aggressively (1 word / 4 chars) so
                # short discourse markers like "Hello," / "OK,"  / "So," can
                # dispatch immediately. The first sentence's TTS now begins
                # ~200ms after the LLM emits the first comma, instead of
                # waiting for the full sentence to terminate.
                min_words, min_chars = (2, 0) if kind == "sentence" else (1, 4)
                if (
                    candidate
                    and len(candidate.split()) >= min_words
                    and len(candidate) >= min_chars
                ):
                    await schedule_sentence(candidate)
                elif candidate:
                    sentence_buffer = candidate + " " + sentence_buffer

        if sentence_buffer.strip():
            await schedule_sentence(sentence_buffer.strip())
        # Wait for every sentence stream to finish writing to the wire.
        if sentence_tasks:
            await asyncio.gather(*sentence_tasks, return_exceptions=True)
        session.add_message("assistant", full_reply.strip())
        session.finish_turn(turn)
        await _send(send_lock, websocket, {"type": "metrics", **session.metrics_summary()})
        await _send(send_lock, websocket, {"type": "avatar.state", "turnId": turn.turn_id, "state": "idle"})
        await _send(send_lock, websocket, {"type": "turn.complete", "turnId": turn.turn_id, "text": full_reply.strip()})
    except asyncio.CancelledError:
        session.cancel_requested = True
        cancel_evt.set()
        for task in sentence_tasks:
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

    # Keepalive: send a ping every 20s so idle connections aren't dropped by
    # the OS or browser (default TCP idle timeout is ~30-60s).
    async def _keepalive():
        try:
            while True:
                await asyncio.sleep(20)
                await _send(send_lock, websocket, {"type": "ping"})
        except (asyncio.CancelledError, Exception):
            pass

    keepalive_task = asyncio.create_task(_keepalive())

    try:
        while True:
            evt = await websocket.receive_json()
            evt_type = evt.get("type")

            if evt_type == "pong":
                continue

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
        keepalive_task.cancel()
        if active_task and not active_task.done():
            active_task.cancel()
