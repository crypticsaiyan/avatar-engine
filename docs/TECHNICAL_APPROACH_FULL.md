# Technical Approach

## Goal

Avatar Engine targets the enterprise real-time avatar gap: a browser-native, licensable stack for simulated HCP conversations without relying on closed one-way video-generation avatar APIs.

The design prioritizes reliable web delivery, low perceived latency, replaceable components, and a small embeddable surface that drops into any React 18 host app.

## Architecture

The system is split into three services:

- **Frontend**: React, Three.js, React Three Fiber, and Web Audio. Also ships as an `avatar-engine` ESM/CJS library.
- **Backend**: FastAPI orchestration for personas, async LLM streaming (Groq / Anthropic / OpenRouter), Cartesia TTS with viseme generation, Deepgram STT proxy, and transcription fallback.
- **TTS fallback**: Kokoro FastAPI container (Apache 2.0, self-hosted), called through the backend only when Cartesia is unavailable.

The primary production turn flow is:

1. User holds the mic button (or speaks freely to interrupt the avatar via barge-in).
2. Browser speech recognition transcribes when available; audio append/commit over `WS /v1/sessions/{id}/stream` is available for backend transcription.
3. `POST /v1/sessions` creates server-side persona, provider, voice, history, cancellation, and metric state.
4. The frontend sends `text.send` or `input_audio.commit` over the WebSocket.
5. The backend streams `llm.delta`, `viseme.batch`, `tts.audio.chunk`, `avatar.state`, and `metrics` events.
6. The frontend plays the first audio chunk as soon as it arrives and drives mouth animation from the matching viseme batch.
7. Barge-in sends `turn.cancel`, stops local audio, clears pending chunks, and returns the avatar to listening.

## Lip Sync Pipeline

Earlier amplitude-only mouth motion produced a generic chomp pattern. The current pipeline replaces it with phoneme-aware visemes driven by Cartesia word timestamps:

1. Cartesia Sonic-2 returns word-level timestamps (`word_start`, `word_end` in seconds) alongside the audio PCM stream.
2. `backend/cartesia_tts.py::_word_to_visemes` maps each word to one or more Oculus viseme tokens via a digraph-aware grapheme heuristic: `sh`/`ch`/`th`/`ph`/`ng` clusters are handled before single-character fallbacks. Result: 15 Oculus groups (`sil, PP, FF, TH, DD, kk, CH, SS, nn, RR, aa, E, I, O, U`).
3. `_build_schedule_from_words` distributes each word's time window across its viseme tokens weighted by per-class typical duration (vowels hold longer than plosives). The last frame is snapped to clip end to prevent drift.
4. The schedule `[{viseme, t_start, t_end}, ...]` is inlined into the `tts.audio.chunk` WebSocket event alongside the audio bytes, so the frontend never waits for a separate roundtrip.
5. The Three.js render loop picks the active frame each tick and lerps ARKit blendshape influences toward target with a ~55ms time constant for smooth transitions. Each Oculus viseme maps to a weighted blend of multiple ARKit targets (`jawOpen`, `mouthFunnel`, `mouthPucker`, `mouthSmileLeft/Right`, ...) via `ARKIT_VISEME_MAP` in `AvatarScene.jsx`.

If Cartesia word timestamps are absent the driver falls back to amplitude-driven `viseme_aa` + `viseme_O` motion automatically. The procedural fallback avatar uses the same amplitude signal so demos never break on a 404 GLB or a TTS hiccup.

A secondary legacy path (`backend/visemes.py` + Kokoro `/dev/phonemize`) converts IPA phoneme strings to the same 15-viseme groups and is available for the Kokoro TTS fallback path.

## Avatar Engine

The renderer supports two modes:

- **Streamoji GLB avatars** (primary): four persona GLBs (`dr_chen`, `dr_morrison`, `dr_patel`, `dr_williams`) pre-generated with Streamoji's API and stored under `frontend/public/avatars/`. Each model includes ARKit 52 blendshapes for lip sync. Any GLB with Oculus viseme morph targets works identically. Regenerate with `scripts/generate_streamoji_avatars.mjs`. *Ready Player Me was the original target but its DNS was offline as of May 2026.*
- **Procedural Three.js fallback**: lightweight primitives with persona-specific skin, hair, coat, glasses, and expression. Used when no `avatarUrl` is set or when the GLB fails to load (Suspense fallback + error boundary).

Persona-specific expression bias is layered on top of the viseme driver: skeptical personas weight `browDown_*`, engaged personas weight `mouthSmile_*`, blink and gaze run on independent clocks.

## Barge-In

`useBargeIn` opens a dedicated `getUserMedia` stream only while `avatarStatus === 'speaking'`. An `AnalyserNode` polls RMS energy on the vocal-range FFT bins at 60Hz. RMS above threshold for 140ms calls `abortPlayback()` - which pauses the current audio, clears the sentence queue, disconnects the analyser source, and re-engages STT in a single tick. Echo cancellation, noise suppression, and AGC are requested on the mic constraint; a headset is recommended in the demo to prevent the avatar's own playback from self-triggering.

## Latency Strategy

Every stage that materially affects perceived latency is streamed:

- LLM response text streams token by token over the session WebSocket.
- TTS fires on every sentence boundary instead of waiting for the full answer; the v1 event contract can accept provider-native audio chunks without changing the SDK.
- Inside `/tts/with-visemes`, speech and phonemize are awaited via `asyncio.gather` so phonemize latency hides behind speech synthesis.
- Audio playback begins as soon as the first sentence blob arrives.
- Viseme animation runs against `performance.now()` from the audio start, so visible mouth motion begins on the first audio frame.

The frontend HUD reports:

- STT completion time
- LLM first-token latency
- First TTS audio generation time
- First audio playback time
- Session p50/p95 first-mouth-movement metrics from `/v1/sessions/{id}/metrics`

## Realtime Session API

The v1 API adds a durable integration boundary for host applications:

- `POST /v1/sessions` initializes persona, provider, voice, session options, and server-side history.
- `WS /v1/sessions/{session_id}/stream` carries transcript, LLM, TTS, viseme, state, cancellation, and metrics events.
- `GET /v1/avatars/manifest` reports missing local GLB assets and the required Oculus viseme morph target contract.
- `GET /v1/sessions/{session_id}/metrics` exposes p50/p95 latency summaries for demo and regression tracking.

## Persona Configuration

Personas are JSON files in `personas/`. Fields:

- `id`, `name`, `role`, `specialty`, `personality`, `mood`
- `avatarUrl` - relative path to local GLB (e.g. `/avatars/dr_chen.glb`) or `null` for procedural fallback
- `voiceId` - Cartesia voice ID (overrides the global `CARTESIA_VOICE_ID` env var for this persona)
- `systemPrompt` injected as the LLM system message each turn

The backend preserves multi-turn conversation history (sent with every `/chat` request).

## Embeddable SDK

`vite.lib.config.js` builds `src/lib/index.js` as ESM + CJS with `react`, `react-dom`, `three`, `@react-three/fiber`, and `@react-three/drei` declared as peer dependencies. The library exports `<AvatarEngine />` (a complete drop-in) and `useAvatarSession()` (the headless state machine for custom UIs). `apiBase` is accepted as a prop and falls back to `VITE_BACKEND_URL`, so host apps can point the engine at their own backend without rebuilding.

## Key Design Decisions

- Use WebSocket (not SSE) for LLM streaming: bidirectional transport enables `turn.cancel` barge-in, `input_audio.append` server-side STT, and metrics pushes over the same connection.
- Keep TTS behind the backend so voice providers can be swapped without changing the frontend API.
- Map IPA → Oculus viseme groups on the backend so the frontend driver stays a pure renderer.
- Distribute visemes by weighted duration rather than uniform slicing - vowels hold longer than plosives.
- Run barge-in on a dedicated mic stream so it never contends with STT recording.
- Keep procedural fallback avatars so the demo survives a model-host outage.

## Known Limitations

- Viseme timing is estimated from phoneme count × weighted duration, not forced-alignment from a phoneme-aligning acoustic model. Mouth shape matches phoneme content; exact boundaries can drift by 30–80ms.
- TTS is sentence-chunked, not true audio streaming from the first generated sample.
- The procedural fallback avatar style is intentionally lightweight.
- Session state is held in the client in this build. Production should persist session records server-side.
- `ALLOWED_ORIGINS` defaults to `*` for local development and should be restricted before deployment.

## Commercialization Path

The engine is designed so integrators can replace individual components:

- Claude can be swapped for OpenAI GPT models or a private model gateway.
- Kokoro can be replaced by another TTS provider that exposes both speech and phoneme metadata.
- Procedural avatars can be replaced by licensed GLB HCP avatars with consistent Oculus viseme naming.
- The `<AvatarEngine />` library + `useAvatarSession` hook ship today as the embedding surface.
- Client-held session history can move to a persistent backend store without changing the frontend contract.

This keeps the core product independent from closed avatar video-generation platforms while preserving a browser-native integration path.
