# Contributing

This document covers the local development workflow for Proxa Avatar Engine. It is part of the **Code Quality** judging rubric.

## Repo Layout

```
.
├── backend/                   FastAPI server (Python 3.12)
│   ├── main.py                App entry; mounts /v1 and legacy routers
│   ├── realtime.py            /v1 routes + WebSocket session orchestrator
│   ├── cartesia_tts.py        Streaming TTS + viseme schedule from word timestamps
│   ├── tts.py                 Kokoro fallback TTS
│   ├── visemes.py             IPA → Oculus viseme grouping (Kokoro path)
│   ├── personas.py            Persona loader (reads ../personas/*.json)
│   ├── sessions.py            In-memory SessionRecord + SessionRepository protocol
│   ├── deepgram_stt.py        (optional) Deepgram STT path
│   └── tests/                 pytest contract tests
├── frontend/                  React + Vite app + library build
│   ├── src/
│   │   ├── App.jsx            Demo host
│   │   ├── components/
│   │   │   ├── AvatarScene.jsx     Three.js renderer + viseme/expression driver
│   │   │   ├── PersonaSelector.jsx Persona picker UI
│   │   │   └── LandingPage.jsx     Marketing front
│   │   ├── hooks/
│   │   │   ├── useRealtimeSession.js  WS client + audio scheduler + viseme buffer
│   │   │   ├── useVoiceInput.js       Web Speech / MediaRecorder mic
│   │   │   ├── useBargeIn.js          Mic VAD during avatar speech
│   │   │   └── useAudioAnalyser.js    AnalyserNode wrapper
│   │   └── lib/
│   │       ├── ProxaAvatar.jsx        Drop-in component
│   │       ├── index.js               Library exports
│   │       └── index.d.ts             TypeScript declarations
│   ├── examples/              Host-app integration sample
│   └── public/avatars/        GLB persona avatars
├── personas/                  HCP persona JSON files
├── docker/                    Dockerfiles + compose
├── docs/                      Architecture, API, performance, integration guide
└── scripts/                   Avatar generation utilities
```

## Local Development

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev          # Vite dev server on :3000
npm run build        # production build
npm run build:lib    # SDK library build → dist-lib/
```

### Both, via Docker

```bash
cd docker
docker compose up --build
```

## Tests

```bash
# backend
cd backend
pytest -q

# frontend (build sanity)
cd frontend
npm run build && npm run build:lib
```

## Code Style

- **Python:** PEP 8, type hints on public functions. Use `from __future__ import annotations` (already enabled in `realtime.py`, `sessions.py`, `cartesia_tts.py`).
- **JavaScript / JSX:** ESM modules, hooks-based React, no class components except for the `AvatarErrorBoundary`. Prefer functional updates in `useState` setters when reading prior state.
- **Imports:** Absolute imports inside `frontend/src/` are not configured; use relative paths.
- **Comments:** Explain *why*, not *what*. The non-obvious latency tricks in `useRealtimeSession.js` and the viseme race fix in `realtime.py` are good examples.

## Adding A Persona

1. Pick a `voiceId` from [play.cartesia.ai](https://play.cartesia.ai).
2. Generate a GLB with ARKit 52 or Oculus visemes (see `frontend/public/avatars/README.md`).
3. Add a JSON file to `personas/` (schema in [`docs/INTEGRATION_GUIDE.md`](docs/INTEGRATION_GUIDE.md) §3).
4. Restart the backend; the persona is loaded by `personas.load_all()`.

## Adding An LLM Provider

The provider switch lives in `backend/realtime.py::_llm_text_stream`. To add a new provider:

1. Add a branch on `provider == "myprovider"`.
2. Set `base_url` and the default model id.
3. The OpenAI-compatible providers (`groq`, `openrouter`, `openai`) reuse the `AsyncOpenAI` client. Anthropic uses its own SDK.
4. Update `LLM_PROVIDER` and `LLM_API_KEY` env-var mapping at the top of `realtime.py`.

## Adding A TTS Provider

The TTS dispatcher is `backend/realtime.py::_generate_tts_chunk`. To add a provider:

1. Implement an `async def myprovider_tts(sentence, voice_id, speed) -> (wav_bytes, viseme_schedule, duration_ms)` in a new module.
2. Add a branch in `_generate_tts_chunk` similar to the existing Cartesia → Kokoro fallback chain.
3. Each provider must return either a real word-level viseme schedule or an empty list (the frontend falls back to live amplitude when the schedule is empty).

## Pull Request Checklist

- [ ] `pytest -q` passes
- [ ] `npm run build && npm run build:lib` succeeds
- [ ] No vendor API keys committed (search the diff for the `your_…_here` placeholders if you touched `.env.example`)
- [ ] If you added a new dependency, add a row to [`docs/THIRD_PARTY_LICENSES.md`](docs/THIRD_PARTY_LICENSES.md)
- [ ] If you changed the WS protocol, update [`docs/API_EVENTS.md`](docs/API_EVENTS.md)
- [ ] If you changed a public SDK prop, update [`frontend/src/lib/index.d.ts`](frontend/src/lib/index.d.ts) and [`docs/INTEGRATION_GUIDE.md`](docs/INTEGRATION_GUIDE.md)

## License

Contributions are licensed under MIT (see [`LICENSE`](LICENSE)). By submitting a PR you agree your contribution is released under the same terms.
