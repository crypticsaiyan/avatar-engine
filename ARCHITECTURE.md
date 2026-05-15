# Architecture

**Demo video:** [https://youtu.be/-hpTyo_cFFU](https://youtu.be/-hpTyo_cFFU)

## Pipeline (mic → mouth)

```text
┌──────────────── Browser ─────────────────┐        ┌────── FastAPI backend ──────┐        ┌── Vendors ──┐
│                                          │        │                              │        │             │
│  <ProxaAvatar persona /> SDK             │        │  /v1/sessions   (create)     │        │  Groq       │
│   ├─ Web Speech API (Chrome/Android)     │        │  WS /sessions/{id}/stream    │        │   ├─ Llama  │
│   └─ MediaRecorder ─► /transcribe        │═══════►│   ├─ transcript.final         │═══════►│   └─ Whisper│
│      (iOS Safari, Firefox)               │        │   ├─ llm.delta (stream)       │        │             │
│                                          │        │   ├─ tts.audio.chunk          │        │  Cartesia   │
│  Three.js renderer (React Three Fiber)   │        │   │   { audio_b64,            │        │   └─ Sonic-2│
│   ├─ ARKit 52 blendshapes (Streamoji)    │◄═══════│   │     visemes:[…],          │◄═══════│             │
│   ├─ Bone-driven body/head motion        │        │   │     duration_ms }         │        │  (Streamoji │
│   ├─ WebAudio AnalyserNode (live RMS)    │        │   ├─ avatar.state             │        │   used      │
│   └─ Audio clock + viseme scheduler      │        │   └─ metrics / turn.complete  │        │   offline   │
│                                          │        │                              │        │   to bake   │
│  Barge-in VAD (mic during playback)      │        │  /v1/avatars/manifest        │        │   GLBs)     │
│                                          │        │  /personas/*                  │        │             │
└──────────────────────────────────────────┘        └──────────────────────────────┘        └─────────────┘
```

## Latency Budget (mic-release → first visible mouth movement)

Measured on local dev with Cartesia Sonic-2 + Groq Llama-3.3-70B + Streamoji GLB:

| Stage | Typical | Notes |
| --- | --- | --- |
| STT (final transcript) | 120-180 ms | Web Speech (Chrome) / Groq Whisper (Safari) |
| LLM first token | 90-160 ms | Groq Llama 3.3 70B, streaming |
| TTS first byte | 180-250 ms | Cartesia SSE, first sentence |
| Audio decode + WebAudio wiring | 20-40 ms | `MediaElementSource → AnalyserNode → destination` |
| Browser paint of first viseme | 16 ms | one rAF |
| **End-to-end (first sentence)** | **~ 430-650 ms** | sub-300ms is reachable on partial transcripts (future work) |

Subsequent sentences play with zero perceived gap because backend generates them in parallel and emits in spawn order over a single ordered websocket.

## Runtime Services

| Service | Purpose | Notes |
| --- | --- | --- |
| `frontend` | Vite-built React app + embeddable `@proxa/avatar` library (`npm run build:lib` → `dist-lib/`) | Three.js scene with ARKit 52 morph driver, procedural body motion, barge-in VAD |
| `backend` | FastAPI realtime session orchestrator | WebSocket multiplexer; calls Groq for LLM/STT, Cartesia for TTS, optional Kokoro fallback |
| `kokoro` (optional) | Local TTS fallback | Self-hosted, only used if `CARTESIA_API_KEY` missing or vendor request fails |

## Per-Turn Sequence

1. `POST /v1/sessions` → server returns `session_id` + WS URL. Persona resolved from `personas/*.json`.
2. Client opens WebSocket. Server emits `session.ready`.
3. User holds mic → STT → `transcript.final { turnId, text }`.
4. Server pushes `avatar.state: thinking`, then streams Claude/Llama tokens as `llm.delta`.
5. Sentences detected by regex `[.!?]["']?\s` and **scheduled in parallel** for TTS.
6. Each finished TTS chunk is **sent in spawn order** (sequential delivery, parallel gen) as
   ```json
   {
     "type": "tts.audio.chunk",
     "turnId": "…",
     "chunkIdx": 0,
     "audio_b64": "…",                       // WAV/PCM 24kHz
     "visemes": [{"viseme":"aa","t_start":0.12,"t_end":0.21}, …],
     "duration_ms": 1480
   }
   ```
7. Frontend queues each chunk; `<audio>` element pipes through `MediaElementSource → AnalyserNode → destination`. RMS is sampled every rAF for the live `amplitude` value the mouth uses as fallback.
8. Audio clock = `performance.now() − audioStartedAt`. The renderer reads it each frame, picks the active viseme, projects to ARKit blendshapes via `ARKIT_VISEME_MAP`, and lerps morph influences.
9. Body bones (Hips/Spine/Neck/Head/Eyes/Shoulders) are driven procedurally based on `status` (listening = lean in, thinking = head tilt, speaking = nod with syllables).
10. Mic VAD runs whenever the avatar is speaking; RMS above 0.18 for 280ms triggers barge-in: cancel TTS queue, send `turn.cancel`, re-engage STT.

## Design Decisions

- **Streaming TTS over batch.** Cartesia Sonic-2 emits chunked PCM + word timestamps over SSE, dropping TTS-first-byte from 30s (Kokoro on CPU) to ~200ms.
- **Inlined visemes per audio chunk.** Earlier iterations sent `viseme.batch` keyed by `turnId`; a later sentence's batch overwrote the schedule for the playing chunk. Now visemes ship inside `tts.audio.chunk` so each chunk owns its own schedule.
- **Sequential delivery, parallel generation.** Sentences are generated concurrently but emitted in spawn order. The frontend never re-orders audio, eliminating a class of "sentences play out of sequence" bugs that exists in naive `asyncio.gather` implementations.
- **Live RMS amplitude.** A `WebAudio AnalyserNode` taps the current `<audio>` element each frame and exposes a 0..1 amplitude. ARKit `jawOpen` uses this as a fallback when a phoneme is unmapped, so the jaw still moves with audio loudness instead of locking.
- **ARKit 52 blendshapes.** Streamoji exports ship the full Apple ARKit blendshape set. The renderer auto-detects them (`d.jawOpen !== undefined`) and switches to the ARKit viseme map; legacy Oculus `viseme_*` morphs (e.g. Ready Player Me) still work via the fallback path.
- **Procedural body motion.** Streamoji's bundled animations are hand-pose only (no idle/talk). The renderer drives Mixamo-style humanoid bones procedurally per status (breathing, head nod, lean-in, gaze).

## Integration Surface (SDK contract)

```ts
import { ProxaAvatar, useProxaSession } from "@proxa/avatar";

<ProxaAvatar
  persona={drChen}             // PersonaConfig
  apiBase="https://api.example"
  enableBargeIn
  onTurn={(turn) => …}
  onMetric={(m) => console.log(m.firstMouthMovement)}
/>
```

Or headless:

```ts
const session = useProxaSession({ persona, apiBase });
session.startListening();
session.sendMessage("Hello doctor");
// session.{ history, streamingReply, latency, avatarStatus, amplitude, … }
```

REST/WS surface:
- `POST /v1/sessions`  -  create
- `WS /v1/sessions/{id}/stream`  -  bidirectional events
- `GET /v1/sessions/{id}/metrics`  -  p50/p95 latency
- `GET /v1/avatars/manifest`  -  GLB readiness + required morph contract
- `POST /transcribe`  -  Groq Whisper STT fallback (iOS Safari)
