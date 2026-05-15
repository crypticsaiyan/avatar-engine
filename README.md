# Proxa Avatar Engine

Real-time conversational AI avatar engine for pharmaceutical and life sciences sales training.
Built for the HackIndia Conversation AI Hackathon 2026 by team RTconvAI.

## Demo Video

> ⚠️ **Submission requirement:** This URL must be replaced with the final 3-5 minute demo before submission. Submissions without a working video link may be disqualified per the hackathon rules.

```text
https://www.youtube.com/watch?v=REPLACE_BEFORE_SUBMISSION
```

The demo walks through: persona switch mid-session, on-screen latency HUD, **barge-in interruption** (user talks over avatar, audio cuts within ~150ms), **phoneme-timed lip sync** (mouth shapes change with audio content not just loudness), mobile Safari run, and a second tab embedding the `<ProxaAvatar />` SDK bundle in a host app.

## Documentation Index

| Doc | Purpose |
|---|---|
| [`TECHNICAL_APPROACH.md`](TECHNICAL_APPROACH.md) | 1-2 page submission write-up (per hackathon spec) |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Pipeline diagram, latency budget, per-turn sequence |
| [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md) | Latency methodology + measured p50/p95 numbers |
| [`docs/INTEGRATION_GUIDE.md`](docs/INTEGRATION_GUIDE.md) | How Proxa Echo (or any host app) embeds the engine |
| [`docs/API_EVENTS.md`](docs/API_EVENTS.md) | REST + WebSocket event contract |
| [`docs/THIRD_PARTY_LICENSES.md`](docs/THIRD_PARTY_LICENSES.md) | Every external API / model / library + license terms |
| [`docs/JUDGING_RUBRIC.md`](docs/JUDGING_RUBRIC.md) | Judging-criterion → evidence map |
| [`docs/SUBMISSION_CHECKLIST.md`](docs/SUBMISSION_CHECKLIST.md) | Pre-submission gates + demo script |
| [`docs/TECHNICAL_APPROACH_FULL.md`](docs/TECHNICAL_APPROACH_FULL.md) | Long-form technical reference (pipeline, lip sync, barge-in) |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Repo layout + dev workflow |

## What It Does

Proxa Avatar Engine lets a sales representative speak to a simulated healthcare professional in the browser. The app transcribes the rep's voice, streams a persona-driven LLM response, synthesizes speech, and drives a real-time WebGL avatar with phoneme-timed lip sync, head/eye motion, persona-specific expression, and barge-in interruption.

Current personas:

- Dr. Lisa Chen, skeptical interventional cardiologist (brow-down + mouth-frown resting expression)
- Dr. James Morrison, thoughtful primary care physician (brow-inner-up resting expression)
- Dr. Raj Patel, engaged medical oncologist (smile + cheek-squint resting expression)
- Dr. Sarah Williams, positive orthopedic surgeon (smile + brow-outer-up resting expression)

## Hackathon Requirement Coverage

| Requirement | Status |
| --- | --- |
| Real-time lip sync | **Phoneme-timed visemes**: Cartesia streaming TTS returns word-level timestamps; backend projects each word onto Oculus visemes via a grapheme heuristic, then maps to ARKit 52 blendshapes on the Streamoji avatar (`jawOpen`, `mouthFunnel`, `mouthPucker`, `mouthSmileLeft/Right`, ...). Live RMS amplitude is layered on top for sub-frame jaw motion. |
| Voice input | Three STT paths: **Deepgram Nova-3** streaming (default, ~100ms endpointing), **Web Speech API** (browser-native, lowest latency on Chrome), **Groq Whisper Large v3** batch fallback (iOS Safari). Selectable in the UI. |
| LLM integration | Provider-switchable: **Groq Llama 3.3 70B** (default, ~110ms first token), **Anthropic Claude** (direct SDK, no router), **OpenRouter** (any model). Set `LLM_PROVIDER` in `.env`. Streaming on all paths. |
| Expressive animation | Idle motion, listening/thinking/speaking states, eye blink, saccadic gaze, brow, persona-specific resting expression (skeptical/engaged/positive/thinking) visible at rest and during speech via Math.max blend with viseme map |
| **Barge-in** | Dedicated mic VAD during TTS playback. User speech aborts current audio + clears sentence queue within ~150ms. |
| Web delivery | React + Three.js in modern browsers |
| Persona config | JSON files in `personas/` define name, role, mood, prompt, and optional avatar URL |
| Session state | Multi-turn history is maintained client-side and sent to the LLM each turn |
| Mobile support | Responsive UI plus backend transcription fallback for browsers without Web Speech API |
| Containerization | Dockerfiles and Docker Compose included |
| **Embeddable SDK** | `npm run build:lib` produces `<ProxaAvatar />` ESM + CJS bundles (`dist-lib/`) for drop-in integration. |

## Quick Start

### Prerequisites

- Node.js 22+
- Python 3.12+
- Cartesia API key (streaming TTS  -  primary)
- Groq API key (default LLM + Whisper STT fallback for iOS Safari)
- Deepgram API key (streaming STT  -  best accent accuracy, lowest post-release latency)
- Optional: Anthropic Claude key (`LLM_PROVIDER=anthropic`)
- Optional: OpenRouter key (`LLM_PROVIDER=openrouter`)
- Optional: Docker for the Kokoro fallback TTS (only needed if Cartesia is offline)

### 1. Environment

Copy the example and fill in your API keys:

```bash
cp .env.example backend/.env
```

Fill in `backend/.env`:

```bash
# LLM  -  default is Groq (fast, ~110ms first token)
# Switch to anthropic or openrouter for Claude
LLM_PROVIDER=groq
GROQ_API_KEY=...          # also used for Whisper STT fallback (/transcribe)
# ANTHROPIC_API_KEY=...   # optional, for LLM_PROVIDER=anthropic
# OPENROUTER_API_KEY=...  # optional, for LLM_PROVIDER=openrouter

# Streaming TTS (primary path, ~200ms first byte, word timestamps)
CARTESIA_API_KEY=...
CARTESIA_VOICE_ID=db6b0ed5-d5d3-463d-ae85-518a07d3c2b4
CARTESIA_MODEL_ID=sonic-2

# Deepgram streaming STT (best accent handling, ~100ms endpointing)
DEEPGRAM_API_KEY=...
DEEPGRAM_ENDPOINTING_MS=100

# Optional: OpenAI Whisper as STT fallback if not using Groq
# OPENAI_API_KEY=...
```

### 2. (Optional) Kokoro TTS fallback

Only needed if you want a self-hosted backup when Cartesia is unreachable.

```bash
docker run -p 8880:8880 ghcr.io/remsky/kokoro-fastapi-cpu:v0.2.2
```

### 3. Start Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 4. Start Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` (or `http://localhost:3001` if port 3000 is occupied).

## Docker Compose

```bash
cd docker
docker compose up --build
```

Frontend: `http://localhost:3000`
Backend: `http://localhost:8000`
Kokoro TTS: `http://localhost:8880`

## API Overview

Production-facing v1 API:

- `GET /v1/health`  -  provider readiness, STT readiness, avatar manifest status
- `GET /v1/personas` / `GET /v1/personas/{persona_id}`  -  persona config
- `GET /v1/avatars/manifest`  -  local GLB readiness and required morph targets
- `POST /v1/sessions`  -  initialize persona, provider, voice, and server-side state
- `WS /v1/sessions/{session_id}/stream`  -  bidirectional realtime events for transcript, LLM deltas, audio chunks, viseme batches, avatar state, cancellation, and metrics
- `GET /v1/sessions/{session_id}/metrics`  -  p50/p95 session latency summary

Legacy/debug API:

- `GET /health`  -  backend health check
- `GET /personas`  -  list configured HCP personas
- `GET /personas/{persona_id}`  -  fetch one persona
- `POST /chat`  -  stream LLM response events as Server-Sent Events (`delta`, `sentence`, `error`)
- `POST /tts`  -  stream WAV audio from Kokoro TTS (legacy passthrough)
- `POST /tts/with-visemes`  -  synthesize speech and return `{audio_b64, duration_ms, visemes:[{viseme,t_start,t_end}]}` for phoneme-timed mouth animation
- `POST /transcribe`  -  Groq Whisper audio transcription (iOS Safari STT fallback)
- `WS /v1/stt/stream`  -  Deepgram Nova-3 streaming STT proxy (partials + finals)

See `docs/API_EVENTS.md` for the WebSocket event contract.

## Embedding in Your App

The `<ProxaAvatar />` SDK bundle ships a drop-in 3D avatar component.

```bash
cd frontend
npm install
npm run build:lib   # produces dist-lib/index.js (ESM) + dist-lib/index.cjs
```

In any React 18 app with `three`, `@react-three/fiber`, and `@react-three/drei` installed as peers:

```jsx
import { ProxaAvatar } from "@proxa/avatar";

const drChen = {
  id: "dr_chen",
  name: "Dr. Lisa Chen",
  systemPrompt: "You are Dr. Lisa Chen, a skeptical interventional cardiologist...",
  avatarUrl: "https://models.readyplayer.me/<id>.glb?morphTargets=ARKit,Oculus%20Visemes",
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
        onMetric={(metric) => console.log(metric.firstMouthMovement)}
      />
    </div>
  );
}
```

A headless `useProxaSession({ persona, apiBase })` hook is also exported for teams that want to build their own UI on the same state machine.

See `frontend/examples/proxa-echo-host.jsx` for a minimal Proxa Echo host integration.

## Avatar Notes

The app supports two avatar paths, wrapped in an error boundary + Suspense fallback so the demo never breaks:

1. **Avaturn (or any) GLB avatars** (preferred): drop `dr_chen.glb`, `dr_morrison.glb`, `dr_patel.glb` into `frontend/public/avatars/`. Personas reference them as `/avatars/<id>.glb`. Avaturn (https://avaturn.me) exports include the 15 Oculus viseme morph targets (`viseme_aa`, `viseme_E`, `viseme_I`, `viseme_O`, `viseme_U`, `viseme_PP`, `viseme_FF`, `viseme_TH`, `viseme_DD`, `viseme_kk`, `viseme_CH`, `viseme_SS`, `viseme_nn`, `viseme_RR`, `viseme_sil`) used for lip sync. See `frontend/public/avatars/README.md` for the export checklist. *Ready Player Me was the original target but its DNS was offline as of May 2026; any GLB with Oculus visemes works identically.*
2. **Procedural Three.js fallback** for reliable demo operation when external model hosts are unreachable.

The lip-sync driver consumes a per-sentence viseme schedule from `/tts/with-visemes` and lerps morph weights against an audio clock for natural mouth motion. If a clip arrives without a schedule the driver degrades to amplitude-driven mouth motion automatically.

## Third-Party APIs And Licenses

| Service | Role | License / Terms |
| --- | --- | --- |
| **Cartesia Sonic-2** | Streaming TTS (primary, ~200ms first byte, word timestamps) | Commercial API ([cartesia.ai/terms](https://cartesia.ai/terms)) |
| **Groq (Llama 3.3 70B + Whisper Large v3)** | Default LLM + iOS Safari STT fallback | Commercial API ([groq.com/terms](https://groq.com/terms-of-use/)) |
| **Deepgram Nova-3** | Streaming STT (primary, ~100ms endpointing) | Commercial API ([deepgram.com/legal](https://deepgram.com/legal)) |
| **Anthropic Claude** | Optional alternative LLM | Commercial API ([anthropic.com/legal](https://www.anthropic.com/legal/commercial-terms)) |
| **Streamoji Avatars** | ARKit 52-blendshape GLB avatars | Commercial API ([avatars.streamoji.com](https://avatars.streamoji.com)) |
| **Kokoro FastAPI** | Optional self-hosted TTS fallback | Apache 2.0 |
| **React, Three.js, React Three Fiber, Drei** | Frontend rendering stack | MIT |
| **OpenAI Whisper** | Optional STT fallback | Commercial API |

Full licensing details, including bundled MIT/Apache/BSD libraries and avatar asset provenance, are documented in [`docs/THIRD_PARTY_LICENSES.md`](docs/THIRD_PARTY_LICENSES.md).

All vendor calls live behind a single backend so the SDK consumer never embeds keys client-side.

## Known Limitations

- Viseme timing is derived from Cartesia word timestamps + a grapheme heuristic (digraph-aware: `sh`/`ch`/`th`/`ph`/`ng`). Mouth shape matches the phoneme content of each word; sub-word phoneme boundaries can drift by 30-80ms. A future iteration could feed Cartesia phoneme-level events to tighten this.
- Cartesia is the primary TTS; Kokoro is wired as an automatic fallback if `CARTESIA_API_KEY` is missing or the request fails (slower on CPU).
- Streamoji generates fresh GLBs per persona via the developer console API; existing avatars live under `frontend/public/avatars/`. Regenerate with `scripts/generate_streamoji_avatars.mjs` and your Streamoji client credentials.
- Web Speech API is unavailable on iOS Safari; `/transcribe` falls back to Groq Whisper Large v3 (~200ms). Override model via `GROQ_TRANSCRIBE_MODEL` env var.
- Barge-in uses browser echo cancellation. Use a headset to prevent avatar playback from self-triggering interruption.
- Production deployment should set `ALLOWED_ORIGINS` to an explicit allowlist instead of `*`.
- Expression blendshapes require the loaded GLB to expose ARKit 52 shapes (browDownLeft/Right, mouthSmileLeft/Right, cheekSquintLeft/Right, etc.). If any are missing, the renderer logs a one-time console.warn listing the absent shapes so the integrator can verify rig coverage.

## License

MIT
