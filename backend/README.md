# Backend

FastAPI server: session orchestration, LLM relay, TTS, STT proxy, WebSocket event bus.

## Modules

| File | Role |
|---|---|
| `main.py` | App entrypoint, route registration, CORS |
| `realtime.py` | WebSocket handler: STT, LLM streaming, TTS dispatch, viseme schedule |
| `cartesia_tts.py` | Cartesia Sonic-2 SSE client: PCM to WAV, word timestamp to viseme schedule |
| `tts.py` | Kokoro TTS fallback (self-hosted) |
| `deepgram_stt.py` | Deepgram Nova-3 WebSocket proxy for streaming STT |
| `sessions.py` | Session creation, persona loading, provider selection |
| `personas.py` | Persona JSON loader and validator |
| `avatar_manifest.py` | GLB readiness check + morph target verification |
| `visemes.py` | Oculus viseme to ARKit blendshape mapping |

## Run

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

## Key Environment Variables

```bash
LLM_PROVIDER=groq                  # groq | anthropic | openrouter
GROQ_API_KEY=...
CARTESIA_API_KEY=...
CARTESIA_VOICE_ID=db6b0ed5-d5d3-463d-ae85-518a07d3c2b4
DEEPGRAM_API_KEY=...
ANTHROPIC_API_KEY=...              # optional, for LLM_PROVIDER=anthropic
CARTESIA_CONCURRENCY=1             # raise to 2 on a paid Cartesia plan
```

See `../.env.example` for the full list.

## API Surface

```
GET  /v1/health
GET  /v1/personas
GET  /v1/personas/{id}
GET  /v1/avatars/manifest
POST /v1/sessions
WS   /v1/sessions/{id}/stream
GET  /v1/sessions/{id}/metrics
```

Full WebSocket event contract: [`../docs/API_EVENTS.md`](../docs/API_EVENTS.md)
