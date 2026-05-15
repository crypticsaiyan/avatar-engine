# Proxa Avatar Engine

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Hackathon](https://img.shields.io/badge/Hackathon-Conversation%20AI%202026-6366f1)](https://github.com/crypticsaiyan/proxa-avatar-engine)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL-000000?logo=threedotjs)](https://threejs.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-Python%203.12-009688?logo=fastapi)](https://fastapi.tiangolo.com)
[![Powered by Claude](https://img.shields.io/badge/Powered%20by-Anthropic%20Claude-D97706)](https://anthropic.com)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker)](docker/)

Real-time conversational AI avatar engine for pharmaceutical and life sciences sales training.  
Built for the **HackIndia Conversation AI Hackathon 2026** by team RTconvAI.

---

## Demo Video

[![Demo Video](https://img.youtube.com/vi/-hpTyo_cFFU/maxresdefault.jpg)](https://youtu.be/-hpTyo_cFFU)


The demo covers: persona switch mid-session, on-screen latency HUD, barge-in interruption (audio cuts within ~150ms), phoneme-timed lip sync (mouth shapes follow audio content), mobile Safari run, and a second tab embedding the `<ProxaAvatar />` SDK component.

---

## What It Does

![Landing](assets/landing.png)

Proxa Avatar Engine lets a sales representative speak to a simulated healthcare professional (HCP) in the browser. The app transcribes the rep's voice, streams a persona-driven LLM response, synthesizes speech, and drives a real-time WebGL avatar with phoneme-timed lip sync, head/eye motion, persona-specific expressions, and barge-in interruption - all within a 300ms latency budget.

![Interactive Session](assets/interactive.png)

**Personas:**

| Persona | Specialty | Expression Profile |
|---|---|---|
| Dr. Lisa Chen | Interventional Cardiologist | Skeptical, brow-down, data-demanding |
| Dr. James Morrison | General Practitioner | Tired, practical, distracted |
| Dr. Raj Patel | Medical Oncologist | Curious, warm, mechanistically rigorous |
| Dr. Sarah Williams | Orthopedic Surgeon | Confident, outcome-focused, decisive |

---

## Hackathon Requirement Coverage

| Requirement | Status | Implementation |
|---|---|---|
| Real-time lip sync (<300ms) | **Phoneme-timed visemes** | Cartesia word timestamps → grapheme heuristic → Oculus visemes → ARKit 52 blendshapes (`jawOpen`, `mouthFunnel`, `mouthPucker`, ...) on Streamoji GLB. RMS amplitude layered on top for sub-frame jaw motion. |
| Voice input | **Three STT paths** | Deepgram Nova-3 streaming (~100ms, default), Web Speech API (browser-native, Chrome), Groq Whisper Large v3 (iOS Safari fallback). |
| LLM integration | **Provider-switchable** | Groq Llama 3.3 70B (default, ~110ms first token), Anthropic Claude claude-sonnet-4-20250514 (direct SDK), OpenRouter (any model). Streaming on all paths via `LLM_PROVIDER` env var. |
| Expressive animation | **Status-aware expressions** | Idle breathing, blink, saccadic gaze, per-persona resting expression (skeptical/engaged/positive/thinking). All driven by `useFrame` bone + morph target updates. |
| Barge-in | **<150ms p50** | Dedicated mic VAD during TTS playback. User speech aborts current audio + clears sentence queue. |
| Web delivery | **React + Three.js** | Modern browser, no install required. |
| Persona config | **JSON** | `personas/` folder. Each file defines name, role, mood, system prompt, and avatar URL. |
| Session state | **Multi-turn** | Full conversation history maintained client-side, sent to LLM each turn. 15+ turns tested. |
| Mobile | **iOS + Android** | Responsive UI. Deepgram + Groq Whisper fallback for Safari. Audio primed on first gesture. |
| Docker | **Compose** | `docker/docker-compose.yml` - backend + frontend in one command. |
| Embeddable SDK | **ESM + CJS bundles** | `npm run build:lib` produces `dist-lib/`. Drop-in `<ProxaAvatar />` component + `useProxaSession` hook. |

---

## Architecture

```
Browser mic
    │ Web Speech API / Deepgram WS
    ▼
FastAPI backend  (/v1/sessions/{id}/stream - bidirectional WS)
    ├─► Groq Llama 3.3 70B      streaming LLM tokens
    ├─► Cartesia Sonic-2        streaming TTS + word timestamps → viseme schedule
    └─► Groq Whisper Large v3   STT fallback (iOS Safari)
    ▼
Browser (React + React Three Fiber)
    ├─ Web Audio API            gapless audio scheduling, amplitude RMS
    ├─ Three.js useFrame        morph target + bone drives each frame
    └─ Streamoji GLB avatar     ARKit 52 blendshapes, Mixamo rig
```

No vendor key reaches the client - all API calls go through the FastAPI backend.

![Architecture](assets/arch.svg)

Full pipeline detail: [ARCHITECTURE.md](ARCHITECTURE.md) | [docs/TECHNICAL_APPROACH_FULL.md](docs/TECHNICAL_APPROACH_FULL.md)

---

## Quick Start

### Prerequisites

- Node.js 22+, Python 3.12+
- [Cartesia](https://cartesia.ai) API key (streaming TTS)
- [Groq](https://groq.com) API key (LLM + Whisper fallback)
- [Deepgram](https://deepgram.com) API key (streaming STT)
- Optional: Anthropic key (`LLM_PROVIDER=anthropic`), OpenRouter key (`LLM_PROVIDER=openrouter`)

### 1. Environment

```bash
cp .env.example backend/.env
# Fill in GROQ_API_KEY, CARTESIA_API_KEY, DEEPGRAM_API_KEY at minimum
```

Key variables:

```bash
LLM_PROVIDER=groq                    # groq | anthropic | openrouter
GROQ_API_KEY=...
CARTESIA_API_KEY=...
CARTESIA_VOICE_ID=db6b0ed5-d5d3-463d-ae85-518a07d3c2b4
DEEPGRAM_API_KEY=...
# ANTHROPIC_API_KEY=...              # optional
```

See [`.env.example`](.env.example) for the full list including Kokoro TTS fallback and CORS settings.

### 2. Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

### 4. Verify

```bash
curl http://localhost:8000/v1/health
curl http://localhost:8000/v1/avatars/manifest
```

Both should return `status: "ready"` for all four personas.

### Docker Compose (optional)

```bash
cd docker
docker compose up --build
# Frontend: http://localhost:3000
# Backend:  http://localhost:8000
```

---

## Avatars

The app supports two rendering paths behind an error boundary + Suspense fallback - the demo never breaks on a missing GLB.

**Path 1 - Streamoji GLBs (preferred):**  
Drop `dr_chen.glb`, `dr_morrison.glb`, `dr_patel.glb`, `dr_williams.glb` into `frontend/public/avatars/`.

**Download pre-built GLBs (Google Drive):**  
[https://drive.google.com/drive/u/0/folders/1J7OizxlbH1bwUHmAoGDT691xZH1dWWnU](https://drive.google.com/drive/u/0/folders/1J7OizxlbH1bwUHmAoGDT691xZH1dWWnU)

Or regenerate with your Streamoji client credentials:

```bash
node scripts/generate_streamoji_avatars.mjs
```

Required export settings: **ARKit Blendshapes + Oculus Visemes**. See [`frontend/public/avatars/README.md`](frontend/public/avatars/README.md) for per-persona appearance specs and morph target checklist.

**Path 2 - Procedural Three.js fallback:**  
Automatically used when a GLB is missing or fails to load. Mouth, blink, and expression all work via bone/scale animation. Reliable for demo recording when external model hosts are unavailable.

---

## API

```
GET  /v1/health                         provider + STT + avatar manifest readiness
GET  /v1/personas                       list all configured HCP personas
GET  /v1/personas/{persona_id}          single persona config
GET  /v1/avatars/manifest               GLB readiness + required morph target check
POST /v1/sessions                       create session (returns session_id + websocket_url)
WS   /v1/sessions/{session_id}/stream   bidirectional realtime: transcript, LLM deltas,
                                        audio chunks, viseme batches, avatar state, metrics
GET  /v1/sessions/{session_id}/metrics  p50/p95 latency summary
```

Full WebSocket event contract: [docs/API_EVENTS.md](docs/API_EVENTS.md)

---

## Embedding the SDK

```bash
cd frontend && npm run build:lib
# Outputs dist-lib/index.js (ESM) + dist-lib/index.cjs
```

In any React 18 app with `three`, `@react-three/fiber`, `@react-three/drei` as peers:

```jsx
import { ProxaAvatar } from "@proxa/avatar";

const drChen = {
  id: "dr_chen",
  name: "Dr. Lisa Chen",
  systemPrompt: "You are Dr. Lisa Chen, a skeptical interventional cardiologist...",
  avatarUrl: "/avatars/dr_chen.glb",
};

export default function Page() {
  return (
    <div style={{ width: "100%", height: 600 }}>
      <ProxaAvatar
        persona={drChen}
        apiBase="https://your-backend.example.com"
        transport="websocket"
        enableBargeIn
        debugHud
        onTurn={(turn) => console.log(turn)}
        onMetric={(m) => console.log(m.firstMouthMovement)}
      />
    </div>
  );
}
```

Headless hook also exported:

```js
import { useProxaSession } from "@proxa/avatar";
const { sendMessage, avatarStatus, history, latency } = useProxaSession({ persona, apiBase });
```

See [`frontend/examples/proxa-echo-host.jsx`](frontend/examples/proxa-echo-host.jsx) for a minimal Proxa Echo integration.

---

## Documentation

| Doc | Purpose |
|---|---|
| [TECHNICAL_APPROACH.md](TECHNICAL_APPROACH.md) | 1-2 page submission write-up |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Pipeline diagram, latency budget, per-turn sequence |
| [docs/TECHNICAL_APPROACH_FULL.md](docs/TECHNICAL_APPROACH_FULL.md) | Full pipeline with code-level detail |
| [docs/PERFORMANCE.md](docs/PERFORMANCE.md) | Latency methodology + measured p50/p95 |
| [docs/INTEGRATION_GUIDE.md](docs/INTEGRATION_GUIDE.md) | How Proxa Echo (or any host) embeds the engine |
| [docs/API_EVENTS.md](docs/API_EVENTS.md) | REST + WebSocket event contract |
| [docs/THIRD_PARTY_LICENSES.md](docs/THIRD_PARTY_LICENSES.md) | Every external API, model, and library + license |
| [docs/JUDGING_RUBRIC.md](docs/JUDGING_RUBRIC.md) | Judging criterion to evidence map |

---

## Third-Party APIs and Licenses

| Service | Role | License |
|---|---|---|
| Cartesia Sonic-2 | Streaming TTS, ~200ms first byte, word timestamps | Commercial API |
| Groq (Llama 3.3 70B + Whisper Large v3) | Default LLM + iOS STT fallback | Commercial API |
| Deepgram Nova-3 | Streaming STT, ~100ms endpointing | Commercial API |
| Anthropic Claude | Optional LLM (claude-sonnet-4-20250514) | Commercial API |
| Streamoji Avatars | ARKit 52-blendshape GLB avatars | Commercial API |
| Kokoro FastAPI | Self-hosted TTS fallback | Apache 2.0 |
| React, Three.js, React Three Fiber, Drei | Frontend rendering stack | MIT |

Full detail including bundled library licenses: [docs/THIRD_PARTY_LICENSES.md](docs/THIRD_PARTY_LICENSES.md)

---

## Known Limitations

- Viseme timing uses Cartesia word timestamps + a digraph-aware grapheme heuristic. Sub-word phoneme boundaries can drift 30-80ms from ground truth. A future iteration could use phoneme-level Cartesia events.
- Cartesia is the primary TTS. Kokoro is the self-hosted fallback if `CARTESIA_API_KEY` is absent or the request fails.
- Web Speech API is unavailable on iOS Safari. The backend `/transcribe` falls back to Groq Whisper Large v3 (~200ms extra latency).
- Barge-in relies on browser echo cancellation. Use a headset to prevent avatar playback from triggering self-interruption.
- Production deployments should set `ALLOWED_ORIGINS` to an explicit allowlist instead of `*`.
- Expression blendshapes require the loaded GLB to expose ARKit 52 shapes. Missing shapes are logged once to console with the absent shape names.

---

## License

[MIT](LICENSE) - Copyright (c) 2026 Rahul Joshi
