# Technical Approach

## Goal

Proxa Avatar Engine targets the enterprise real-time avatar gap: a browser-native, licensable stack for simulated HCP conversations without relying on closed one-way video-generation avatar APIs.

The design prioritizes reliable web delivery, low perceived latency, replaceable components, and a small embeddable surface that drops into any React 18 host app.

## Architecture

The system is split into three services:

- **Frontend**: React, Three.js, React Three Fiber, and Web Audio. Also ships as an `@proxa/avatar` ESM/CJS library.
- **Backend**: FastAPI orchestration for personas, async Claude streaming, viseme-aligned TTS, and transcription fallback.
- **TTS**: Kokoro FastAPI container, called through the backend.

The primary production turn flow is:

1. User holds the mic button (or speaks freely to interrupt the avatar via barge-in).
2. Browser speech recognition transcribes when available; audio append/commit over `WS /v1/sessions/{id}/stream` is available for backend transcription.
3. `POST /v1/sessions` creates server-side persona, provider, voice, history, cancellation, and metric state.
4. The frontend sends `text.send` or `input_audio.commit` over the WebSocket.
5. The backend streams `llm.delta`, `viseme.batch`, `tts.audio.chunk`, `avatar.state`, and `metrics` events.
6. The frontend plays the first audio chunk as soon as it arrives and drives mouth animation from the matching viseme batch.
7. Barge-in sends `turn.cancel`, stops local audio, clears pending chunks, and returns the avatar to listening.

## Lip Sync Pipeline

Earlier amplitude-only mouth motion produced a generic chomp pattern. The current pipeline replaces it with phoneme-aware visemes:

1. The backend calls Kokoro `/dev/phonemize` to get an espeak-style IPA phoneme string for the sentence.
2. `backend/visemes.py` collapses IPA digraphs (e.g. `oʊ`, `tʃ`, `aɪ`) and single characters into 15 Oculus viseme groups: `sil, PP, FF, TH, DD, kk, CH, SS, nn, RR, aa, E, I, O, U`. These match the morph targets exposed by Ready Player Me's `Oculus%20Visemes` morph set.
3. WAV duration is parsed from the RIFF header (sample rate, channels, bits per sample, data chunk length).
4. Each viseme token is given a per-class typical length weight; the schedule is scaled so the sum of weighted lengths equals the actual audio duration. The last frame is snapped to clip end to prevent drift.
5. The schedule is returned as `[{viseme, t_start, t_end}, ...]` in seconds from audio start.
6. The Three.js render loop picks the active frame each tick and lerps morph influences toward target with a ~55ms time constant for smooth transitions.

If Kokoro's phonemize call fails or returns empty, the driver falls back to amplitude-driven `viseme_aa` + `viseme_O` motion automatically. The procedural fallback avatar uses the same amplitude signal so demos never break on a 404 GLB or a phonemizer hiccup.

## Avatar Engine

The renderer supports two modes:

- **Ready Player Me GLB avatars** (primary): set `avatarUrl` per persona. The recommended URL form appends `?morphTargets=ARKit,Oculus%20Visemes` so visemes ship with the model.
- **Procedural Three.js fallback**: lightweight primitives with persona-specific skin, hair, coat, glasses, and expression. Used when no `avatarUrl` is set or when the GLB fails to load (Suspense fallback + error boundary).

Persona-specific expression bias is layered on top of the viseme driver: skeptical personas weight `browDown_*`, engaged personas weight `mouthSmile_*`, blink and gaze run on independent clocks.

## Barge-In

`useBargeIn` opens a dedicated `getUserMedia` stream only while `avatarStatus === 'speaking'`. An `AnalyserNode` polls RMS energy on the vocal-range FFT bins at 60Hz. RMS above threshold for 140ms calls `abortPlayback()` — which pauses the current audio, clears the sentence queue, disconnects the analyser source, and re-engages STT in a single tick. Echo cancellation, noise suppression, and AGC are requested on the mic constraint; a headset is recommended in the demo to prevent the avatar's own playback from self-triggering.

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

The v1 API adds a durable integration boundary for Proxa Echo:

- `POST /v1/sessions` initializes persona, provider, voice, session options, and server-side history.
- `WS /v1/sessions/{session_id}/stream` carries transcript, LLM, TTS, viseme, state, cancellation, and metrics events.
- `GET /v1/avatars/manifest` reports missing local GLB assets and the required Oculus viseme morph target contract.
- `GET /v1/sessions/{session_id}/metrics` exposes p50/p95 latency summaries for demo and regression tracking.

## Persona Configuration

Personas are JSON files in `personas/`. Fields:

- `id`, `name`, `role`, `specialty`, `personality`, `mood`
- `avatarUrl` (Ready Player Me GLB URL or `null` for procedural fallback)
- `systemPrompt` injected into the Claude request

The backend preserves multi-turn conversation history (sent with every `/chat` request).

## Embeddable SDK

`vite.lib.config.js` builds `src/lib/index.js` as ESM + CJS with `react`, `react-dom`, `three`, `@react-three/fiber`, and `@react-three/drei` declared as peer dependencies. The library exports `<ProxaAvatar />` (a complete drop-in) and `useProxaSession()` (the headless state machine for custom UIs). `apiBase` is honored via a `window.__PROXA_API_BASE__` override so host apps without a Vite env file still work.

## Key Design Decisions

- Use SSE for LLM streaming because it is simple, browser-native, and easy to deploy behind common HTTP infrastructure.
- Keep TTS behind the backend so voice providers can be swapped without changing the frontend API.
- Map IPA → Oculus viseme groups on the backend so the frontend driver stays a pure renderer.
- Distribute visemes by weighted duration rather than uniform slicing — vowels hold longer than plosives.
- Run barge-in on a dedicated mic stream so it never contends with STT recording.
- Keep procedural fallback avatars so the demo survives a model-host outage.

## Known Limitations

- Viseme timing is estimated from phoneme count × weighted duration, not forced-alignment from a phoneme-aligning acoustic model. Mouth shape matches phoneme content; exact boundaries can drift by 30–80ms.
- TTS is sentence-chunked, not true audio streaming from the first generated sample.
- The procedural fallback avatar style is intentionally lightweight.
- Session state is held in the client for the hackathon demo. Production should persist session records server-side.
- `ALLOWED_ORIGINS` defaults to `*` for local development and should be restricted before deployment.

## Commercialization Path

The engine is designed so Proxa Labs can replace individual components:

- Claude can be swapped for OpenAI GPT models or a private model gateway.
- Kokoro can be replaced by another TTS provider that exposes both speech and phoneme metadata.
- Procedural avatars can be replaced by licensed GLB HCP avatars with consistent Oculus viseme naming.
- The `<ProxaAvatar />` library + `useProxaSession` hook ship today as the embedding surface.
- Client-held session history can move to a persistent backend store without changing the frontend contract.

This keeps the core product independent from closed avatar video-generation platforms while preserving a browser-native integration path.
