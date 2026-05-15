import os
import re
import json
import asyncio
from typing import Any

from dotenv import load_dotenv
load_dotenv(override=True)

from fastapi import FastAPI, File, HTTPException, UploadFile, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from openai import AsyncOpenAI, OpenAI

from personas import load_all, get_by_id
from tts import router as tts_router
from realtime import router as realtime_router
from deepgram_stt import proxy_stt_websocket

app = FastAPI(title="Proxa Avatar Engine API")

_ALLOWED_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "*").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_ALLOWED_ORIGINS or ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(tts_router)
app.include_router(realtime_router)


@app.websocket("/v1/stt/stream")
async def stt_stream(websocket: WebSocket) -> None:
    """Browser ↔ backend ↔ Deepgram Nova-3 PCM proxy. Returns partial + final
    transcript events as JSON so the frontend can drive UI without exposing
    the Deepgram API key client-side."""
    await proxy_stt_websocket(websocket)

# ── LLM provider selection ──────────────────────────────────────────────────
# Set LLM_PROVIDER to: groq | openrouter | anthropic (default)
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "anthropic").lower().strip()

_PROVIDER_DEFAULTS = {
    "groq":        ("GROQ_API_KEY",        "https://api.groq.com/openai/v1",  "llama-3.3-70b-versatile"),
    "openrouter":  ("OPENROUTER_API_KEY",  "https://openrouter.ai/api/v1",    "meta-llama/llama-3.3-70b-instruct"),
    "anthropic":   ("ANTHROPIC_API_KEY",   None,                               "claude-sonnet-4-20250514"),
}

_key_env, _base_url, _default_model = _PROVIDER_DEFAULTS.get(LLM_PROVIDER, _PROVIDER_DEFAULTS["anthropic"])
LLM_API_KEY = os.getenv("LLM_API_KEY") or os.getenv(_key_env, "").strip()
MODEL = os.getenv("LLM_MODEL", _default_model)

LLM_CONFIGURED = bool(LLM_API_KEY) and "YOUR_KEY_HERE" not in LLM_API_KEY

if LLM_PROVIDER == "anthropic" and LLM_CONFIGURED:
    # Use Anthropic SDK for the Anthropic path
    try:
        import anthropic as _anthropic
        from anthropic import AsyncAnthropic
        llm_client = AsyncAnthropic(api_key=LLM_API_KEY)
        _USE_ANTHROPIC_SDK = True
    except ImportError:
        llm_client = AsyncOpenAI(api_key=LLM_API_KEY, base_url=None)
        _USE_ANTHROPIC_SDK = False
elif LLM_CONFIGURED:
    llm_client = AsyncOpenAI(api_key=LLM_API_KEY, base_url=_base_url)
    _USE_ANTHROPIC_SDK = False
else:
    llm_client = None
    _USE_ANTHROPIC_SDK = False

openai_client = OpenAI(api_key=os.getenv("OPENAI_API_KEY")) if os.getenv("OPENAI_API_KEY") else None
TRANSCRIBE_MODEL = os.getenv("OPENAI_TRANSCRIBE_MODEL", "gpt-4o-mini-transcribe")

# Groq Whisper Large v3 Turbo is ~10x faster than OpenAI Whisper and free with the
# existing GROQ_API_KEY. Used as the backend STT fallback when the browser lacks
# Web Speech (iOS Safari, Android Firefox).
GROQ_STT_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
groq_stt_client = (
    OpenAI(api_key=GROQ_STT_API_KEY, base_url="https://api.groq.com/openai/v1")
    if GROQ_STT_API_KEY else None
)
# whisper-large-v3 (non-turbo) is ~2x slower but markedly more accurate on
# Indian / British / Australian English than the turbo distill. Worth the
# extra ~150-300ms for a hackathon demo. Override via GROQ_TRANSCRIBE_MODEL.
GROQ_TRANSCRIBE_MODEL = os.getenv("GROQ_TRANSCRIBE_MODEL", "whisper-large-v3")

# Matches sentence-ending punctuation followed by whitespace
SENTENCE_END_RE = re.compile(r'[.!?]["\']?\s')


class Message(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    messages: list[Message]
    persona: dict[str, Any]


def demo_reply(persona: dict[str, Any], user_text: str) -> str:
    name = persona.get("name", "Doctor")
    persona_id = persona.get("id", "")
    if persona_id == "dr_chen":
        return (
            "I'm listening, but I need specifics. Which trial are you relying on, "
            "what was the primary endpoint, and how clinically meaningful was the effect size?"
        )
    if persona_id == "dr_morrison":
        return (
            "Give me the practical version. Is it once daily, is it covered, and what side effects "
            "will make my patients call the office tomorrow?"
        )
    if persona_id == "dr_patel":
        return (
            "That's interesting. Walk me through the mechanism and the patient-selection logic, "
            "especially where resistance patterns might change my decision."
        )
    return f"I'm {name}. I heard you say: {user_text}. Tell me the clinical reason I should care."


async def emit_text_as_sse(text: str):
    words = text.split(" ")
    sentence_buffer = ""
    for word in words:
        delta = word + " "
        sentence_buffer += delta
        yield f"data: {json.dumps({'type': 'delta', 'text': delta})}\n\n"
        await asyncio.sleep(0.035)
    for sentence in re.split(r'(?<=[.!?])\s+', text.strip()):
        if sentence:
            yield f"data: {json.dumps({'type': 'sentence', 'text': sentence})}\n\n"
    yield "data: [DONE]\n\n"


@app.get("/personas")
def list_personas():
    return load_all()


@app.get("/personas/{persona_id}")
def get_persona(persona_id: str):
    p = get_by_id(persona_id)
    if not p:
        raise HTTPException(status_code=404, detail="Persona not found")
    return p


@app.post("/chat")
async def chat(req: ChatRequest):
    persona = req.persona
    system_prompt = persona.get(
        "systemPrompt",
        f"You are {persona.get('name', 'an AI')}. {persona.get('personality', '')}",
    )

    messages = [{"role": m.role, "content": m.content} for m in req.messages]
    if not messages:
        raise HTTPException(status_code=400, detail="messages is empty")

    async def event_stream():
        if llm_client is None:
            async for chunk in emit_text_as_sse(demo_reply(persona, messages[-1]["content"])):
                yield chunk
            return

        buffer = ""
        try:
            if _USE_ANTHROPIC_SDK:
                async with llm_client.messages.stream(
                    model=MODEL,
                    max_tokens=220,
                    system=system_prompt,
                    messages=messages,
                ) as stream:
                    async for text in stream.text_stream:
                        yield f"data: {json.dumps({'type': 'delta', 'text': text})}\n\n"
                        buffer += text
                        while True:
                            m = SENTENCE_END_RE.search(buffer)
                            if not m:
                                break
                            split_at = m.start() + 1
                            sentence = buffer[:split_at].strip()
                            buffer = buffer[split_at:].lstrip()
                            if sentence:
                                yield f"data: {json.dumps({'type': 'sentence', 'text': sentence})}\n\n"
            else:
                oai_messages = [{"role": "system", "content": system_prompt}] + messages
                stream = await llm_client.chat.completions.create(
                    model=MODEL,
                    max_tokens=220,
                    messages=oai_messages,
                    stream=True,
                )
                async for chunk in stream:
                    text = (chunk.choices[0].delta.content or "") if chunk.choices else ""
                    if not text:
                        continue
                    yield f"data: {json.dumps({'type': 'delta', 'text': text})}\n\n"
                    buffer += text
                    while True:
                        m = SENTENCE_END_RE.search(buffer)
                        if not m:
                            break
                        split_at = m.start() + 1
                        sentence = buffer[:split_at].strip()
                        buffer = buffer[split_at:].lstrip()
                        if sentence:
                            yield f"data: {json.dumps({'type': 'sentence', 'text': sentence})}\n\n"
        except Exception as exc:
            yield f"data: {json.dumps({'type': 'error', 'message': f'LLM stream failed ({LLM_PROVIDER}): {exc}'})}\n\n"
            yield "data: [DONE]\n\n"
            return

        if buffer.strip():
            yield f"data: {json.dumps({'type': 'sentence', 'text': buffer.strip()})}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


# Whisper is trained on a lot of YouTube — when given silence or near-silent
# input it confidently hallucinates one of these short phrases. We drop them
# so the avatar doesn't reply to imaginary speech.
_WHISPER_HALLUCINATIONS = {
    "thank you.", "thank you", "thanks for watching.", "thanks for watching",
    "thanks.", "thanks", "you", ".", ". .", "...", "bye.", "bye",
    "subscribe.", "please subscribe.", "okay.", "ok.", "hmm.", "uh.", "um.",
    "i'm sorry.", "i'm sorry, i can't.", "sorry.",
}


@app.post("/transcribe")
async def transcribe(audio: UploadFile = File(...)):
    # Prefer Groq Whisper (fast + free). Fall back to OpenAI if Groq missing.
    client, model = (groq_stt_client, GROQ_TRANSCRIBE_MODEL) if groq_stt_client else (openai_client, TRANSCRIBE_MODEL)
    if client is None:
        raise HTTPException(
            status_code=503,
            detail="No STT backend configured. Set GROQ_API_KEY or OPENAI_API_KEY.",
        )

    content = await audio.read()
    if not content:
        raise HTTPException(status_code=400, detail="audio file is empty")
    # Reject very small clips that are almost certainly silence — these are
    # the inputs that make Whisper hallucinate "Thank you." most reliably.
    if len(content) < 4_000:  # ~0.1s of webm/opus
        return {"text": "", "rejected": "audio_too_short"}

    try:
        transcription = client.audio.transcriptions.create(
            model=model,
            file=(audio.filename or "speech.webm", content, audio.content_type or "audio/webm"),
            response_format="json",
            # Constrain to English to avoid lang-detect cost + drift.
            language="en",
            # Context prompt nudges Whisper away from YouTube boilerplate and
            # toward pharma-sales vocabulary. Whisper accepts up to 224 tokens.
            prompt=(
                "Pharmaceutical sales call. Sales rep speaking with a doctor about clinical trials, "
                "endpoints, p-values, dosing, side effects, formulary coverage, mechanism of action."
            ),
            temperature=0,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Transcription failed: {exc}") from exc

    text = (transcription.text or "").strip()
    if text.lower() in _WHISPER_HALLUCINATIONS:
        return {"text": "", "rejected": "hallucination", "raw": text}
    # Reject transcripts that are >30% non-ASCII — Whisper hallucinates Icelandic,
    # Portuguese, or random scripts when the audio is unclear or English with a
    # heavy accent. We constrained language="en" already, but Whisper still leaks.
    if text:
        non_ascii = sum(1 for c in text if ord(c) > 127)
        if non_ascii / max(len(text), 1) > 0.3:
            return {"text": "", "rejected": "non_english_hallucination", "raw": text}
    return {"text": text}


@app.get("/health")
def health():
    return {"status": "ok", "llmProvider": LLM_PROVIDER, "llmConfigured": LLM_CONFIGURED, "llmModel": MODEL}
