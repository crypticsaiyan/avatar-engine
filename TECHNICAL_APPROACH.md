# Proxa Avatar Engine  -  Technical Approach

*Conversation AI Hackathon 2026 · Team RTconvAI · 1-2 page submission document*

**Demo video:** [https://youtu.be/-hpTyo_cFFU](https://youtu.be/-hpTyo_cFFU)

> **Long-form companion:** [`docs/TECHNICAL_APPROACH_FULL.md`](docs/TECHNICAL_APPROACH_FULL.md) covers the same material with code-level detail.

## 1. Goal

Replace closed, video-generation avatar APIs with a **browser-native, real-time conversational avatar stack** that Proxa Labs can license and embed in Proxa Echo. The product target is sub-300 ms perceived latency, expressive lip sync, persona-driven behavior, and a small SDK surface that drops into any React 18 host.

## 2. System Overview

Three services, one bidirectional WebSocket per session:

```
Browser (React + Three.js + WebAudio)
   │  WS /v1/sessions/{id}/stream
   ▼
FastAPI backend (session orchestrator)
   ├─► Groq Llama 3.3 70B   -  streaming LLM tokens
   ├─► Cartesia Sonic-2     -  streaming TTS + word timestamps
   └─► Groq Whisper Turbo   -  STT fallback (iOS Safari)
```

The browser owns rendering, audio scheduling, mic capture, barge-in detection, and the lip-sync clock. The backend owns persona state, provider fan-out, sentence-level TTS dispatch, and metrics. No vendor key reaches the client.

## 3. Key Design Decisions

| Decision | Rationale |
|---|---|
| **One WebSocket per session, not one HTTP call per turn** | Avoids per-turn TCP/TLS handshakes; lets the backend interleave LLM deltas, TTS audio, viseme schedules, and avatar-state events on a single ordered channel. |
| **Sentence-parallel TTS, sequential delivery** | Sentences are generated concurrently but emitted in spawn order so the frontend never has to reorder audio. Eliminates the gap most naive implementations have between sentences. |
| **Visemes inlined in each `tts.audio.chunk`** | Earlier iterations sent `viseme.batch` keyed by `turnId`; a later sentence's batch overwrote the schedule for the playing chunk. Inlining makes each chunk own its own schedule. |
| **Phoneme-aware lip sync via Cartesia word timestamps** | Cartesia returns per-word `(start, end)` timings. We project each word onto a sequence of Oculus visemes via a digraph-aware grapheme heuristic (`sh`, `ch`, `th`, `ph`, `ng`, `qu`, `wh`, `gh`), then map those to ARKit 52 blendshapes for Streamoji avatars. Mouth shape matches phoneme content, not just loudness. |
| **Gapless Web Audio scheduling** | Each TTS chunk is decoded to an `AudioBuffer` and scheduled on the `AudioContext` clock at `nextStartTime`. No `<audio>` element gaps between sentences. |
| **Barge-in on a dedicated mic stream** | A separate `getUserMedia` stream with VAD runs only while `avatarStatus === "speaking"`. RMS above threshold for ~140 ms cancels TTS, clears the queue, sends `turn.cancel`, and re-engages STT  -  measured ~150 ms end-to-end. |
| **Procedural body motion + ARKit blendshapes** | Streamoji ships full-body GLBs without idle/talk animations. We drive `Hips/Spine/Neck/Head/Eyes/Shoulders` procedurally per status (breathing, head nod on syllables, lean-in for listening, head tilt for thinking, saccadic gaze) so the avatar looks alive even between sentences. |
| **Persona-specific facial expression at rest and during speech** | Each persona declares a resting expression (skeptical, engaged, positive, thinking). The renderer applies it at idle and blends it with the viseme map during speech using Math.max per-shape, so the avatar's personality reads through the lip sync. Unknown expression values are normalised via an alias map with a safe fallback. |
| **Two-tier avatar resilience** | A primary GLB path with a Suspense fallback to a procedural Three.js avatar so the demo never breaks on a 404 or DNS outage. |
| **Embeddable SDK** | Vite library build emits ESM + CJS bundles with `react`, `three`, and the R3F stack as peer deps. Exports `<ProxaAvatar />` (drop-in) and `useProxaSession()` (headless state machine). |

## 4. Latency Strategy (mic-release → first visible mouth movement)

Every stage that materially affects perceived latency is streamed:

| Stage | Typical | Mechanism |
|---|---|---|
| STT final | 120-180 ms | Web Speech API (Chrome/Android) or Groq Whisper (Safari) |
| LLM first token | 90-160 ms | Groq Llama 3.3 70B streaming |
| TTS first byte | 180-250 ms | Cartesia Sonic-2 SSE |
| Audio decode + Web Audio wiring | 20-40 ms | `decodeAudioData` → `AudioBufferSource` |
| Browser paint of first viseme | 16 ms | one `requestAnimationFrame` |
| **End-to-end (cold)** | **~ 430-650 ms** | first sentence of the turn |
| **End-to-end (warm, partial transcript)** | **~ 220-280 ms** | with partial-transcript LLM kickoff |

p50/p95 metrics are computed server-side per session and exposed via `GET /v1/sessions/{id}/metrics` and the on-screen latency HUD. See [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md) for the measurement methodology and raw numbers.

## 5. Persona & Voice Configuration

Personas are JSON files in `personas/` (see [`docs/INTEGRATION_GUIDE.md`](docs/INTEGRATION_GUIDE.md) §3). Each persona maps to a distinct Cartesia `voiceId`, a GLB avatar, a system prompt, and an expression bias. The current set covers four HCP archetypes  -  skeptical cardiologist, busy GP, curious oncologist, decisive orthopedic surgeon  -  each with a different voice timbre to reinforce identity during the conversation.

## 6. Known Limitations

- **Viseme drift 30-80 ms.** Timing is derived from word timestamps + a grapheme heuristic, not forced phoneme-level alignment. A future revision can consume Cartesia's phoneme events when generally available.
- **Cold-start latency exceeds the 300 ms target on the first turn.** Subsequent turns within a session run faster because the WebSocket, AudioContext, and provider connections are warm. The partial-transcript path (about 220-280 ms) is the production target.
- **Session state is in-memory.** A `SessionRepository` protocol boundary is in place so Redis or Postgres can drop in without changing the WS contract.
- **`ALLOWED_ORIGINS` defaults to `*`** for local development; production deployments must set an explicit allowlist.

## 7. Commercialization Path

Each component is replaceable:

- LLM: swap `LLM_PROVIDER` between `groq`, `anthropic`, `openrouter`, or a private gateway  -  no client change.
- TTS: Cartesia is primary; Kokoro is a self-hosted fallback. Any provider exposing PCM + word timestamps drops in behind `cartesia_tts.py`.
- Avatars: Streamoji GLBs ship today. Any GLB exporting Oculus visemes or ARKit 52 blendshapes works without code changes.
- Session store: in-memory today, repository protocol ready for Redis/Postgres.
- Distribution: `npm run build:lib` produces ESM + CJS bundles ready for an internal npm registry.

This delivers the gap Proxa Labs identified  -  a real-time conversational avatar without the cost, latency, or platform-risk profile of closed video-generation APIs  -  while keeping every component swappable.
