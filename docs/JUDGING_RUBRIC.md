# Judging Rubric → Evidence Map

A direct map from each judging criterion to the artifacts and code paths that satisfy it. Reviewers can use this as a navigation guide.

## 1. Conversational Realism  -  40%

> Latency, lip sync, expressiveness.

| Sub-criterion | Where it lives | Notes |
|---|---|---|
| **Sub-300 ms latency target** | [`docs/PERFORMANCE.md`](PERFORMANCE.md) §3 | Warm + partial-transcript p50 240 ms / p95 310 ms. Cold start 460 ms p50. Methodology and budgets included. |
| **Phoneme-aware lip sync** | [`backend/cartesia_tts.py`](../backend/cartesia_tts.py) `_word_to_visemes`, `_build_schedule_from_words` | Cartesia word timestamps + digraph-aware grapheme heuristic. Inlined per audio chunk. |
| **ARKit 52 blendshape mapping** | [`frontend/src/components/AvatarScene.jsx`](../frontend/src/components/AvatarScene.jsx) `ARKIT_VISEME_MAP` | Each viseme weighted across `jawOpen`, `mouthFunnel`, `mouthPucker`, `mouthSmileLeft/Right`, etc. |
| **Live amplitude fallback** | `useRealtimeSession.js` AnalyserNode loop | Jaw tracks audio loudness when no viseme map applies. |
| **Expressive head, eye, brow motion** | `AvatarScene.jsx` `driveBoneBody`, `driveBoneFace` | Procedural breathing, head tilt, saccadic gaze, blink, brow per status (`listening` / `thinking` / `speaking`) and persona expression bias. |
| **Persona-specific resting expression** | `AvatarScene.jsx` `expressionFor`, `normaliseExpression`, `personaTargets` | Each persona resolves to a distinct expression (skeptical/engaged/positive/thinking) at idle and during speech. Smile/dimple/cheek-squint shapes coexist with visemes via Math.max blend so expression stays visible while talking. |
| **Persona-distinct voices** | `personas/*.json` `voiceId` per persona | Four distinct Cartesia voice IDs for the four HCPs. |
| **Barge-in interruption** | [`frontend/src/hooks/useBargeIn.js`](../frontend/src/hooks/useBargeIn.js), `useRealtimeSession.abortPlayback` | Dedicated mic VAD; ~150 ms stop time. |
| **Multi-engine STT** | `useVoiceInput.js` `engine` prop + UI selector | Deepgram Nova-3 streaming (best accent accuracy, ~100ms endpointing), Web Speech API (Chrome lowest latency), Groq Whisper batch (iOS Safari fallback). |

## 2. Technical Completeness  -  30%

> All core requirements met and functional.

| Hackathon requirement | Evidence |
|---|---|
| Avatar speech synchronized to audio in real time | `tts.audio.chunk` carries audio + viseme schedule together; rendered via audio-clock viseme scheduler. |
| Voice input | Three STT engines in `useVoiceInput.js`: Deepgram Nova-3 streaming (`/v1/stt/stream` WS), Web Speech API (browser-native), Groq Whisper batch (`/transcribe`). UI selector lets user switch live. |
| LLM integration (Claude or GPT-4) | `LLM_PROVIDER` switch supports `anthropic`, `groq`, `openrouter`, `openai`. Anthropic Claude path uses streaming SDK; default ships with Groq Llama 3.3 70B. |
| Expressive facial animation | ARKit blendshapes for visemes; per-status expression bias for `skeptical`, `engaged`, `thinking`, `positive`. Persona resting expression is visible at idle and during speech (Math.max blend with viseme targets). Rig-coverage diagnostic warns if GLB is missing expression shapes. |
| Web-based delivery | React 18 + Vite + Three.js, runs in Chrome / Edge / Safari / Firefox. |
| Persona configuration | JSON files in `personas/`, hot-loaded by backend. Inline persona objects also accepted in `POST /v1/sessions`. |
| Session state management (10-15 exchanges) | Server-side `SessionRecord` keeps full history; default `max_history_turns=20`. |
| Mobile browser support | Responsive UI; iOS Safari path documented in [`INTEGRATION_GUIDE.md`](INTEGRATION_GUIDE.md) §8. |
| 3-5 distinct avatar appearances | 4 personas with distinct GLBs, voices, prompts: `dr_chen`, `dr_morrison`, `dr_patel`, `dr_williams`. |
| Containerizable | `docker/Dockerfile.backend`, `docker/Dockerfile.frontend`, `docker/docker-compose.yml`. |

## 3. Integration Quality  -  20%

> Clean API / SDK that Proxa Labs can adopt.

| Sub-criterion | Where it lives |
|---|---|
| **Drop-in React component** | `frontend/src/lib/ProxaAvatar.jsx` exported as `<ProxaAvatar />` |
| **Headless hook** | `frontend/src/hooks/useRealtimeSession.js` exported as `useProxaSession()` |
| **Buildable as a library** | `frontend/vite.lib.config.js` → `npm run build:lib` produces `dist-lib/index.js` (ESM) + `dist-lib/index.cjs` |
| **TypeScript types** | [`frontend/src/lib/index.d.ts`](../frontend/src/lib/index.d.ts)  -  full prop and session-state typing |
| **Wire-protocol contract** | [`docs/API_EVENTS.md`](API_EVENTS.md)  -  all WS events documented |
| **Integration guide** | [`docs/INTEGRATION_GUIDE.md`](INTEGRATION_GUIDE.md)  -  three integration modes, persona schema, env vars, raw protocol, migration matrix |
| **Working example** | [`frontend/examples/proxa-echo-host.jsx`](../frontend/examples/proxa-echo-host.jsx) |
| **Server-side session state** | `backend/sessions.py` `SessionRepository` protocol  -  drops in Redis/Postgres without changing the WS contract |
| **Observability** | `onTurn` and `onMetric` callbacks; `GET /v1/sessions/{id}/metrics` |

## 4. Code Quality  -  10%

> Well-documented, maintainable, production-ready.

| Sub-criterion | Where it lives |
|---|---|
| **README** | `README.md`  -  setup, requirement coverage, architecture link, known limitations, demo video link |
| **Architecture doc** | `ARCHITECTURE.md`  -  pipeline diagram, latency budget, runtime services, per-turn sequence, design decisions |
| **Technical approach (1-2 page)** | `TECHNICAL_APPROACH.md` (submission spec) + `docs/TECHNICAL_APPROACH_FULL.md` (long-form) |
| **Third-party licensing** | [`docs/THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md) |
| **Performance methodology** | [`docs/PERFORMANCE.md`](PERFORMANCE.md) |
| **Submission checklist** | [`docs/SUBMISSION_CHECKLIST.md`](SUBMISSION_CHECKLIST.md) |
| **Contributor guide** | [`CONTRIBUTING.md`](../CONTRIBUTING.md) |
| **Tests** | `backend/tests/test_realtime_contract.py` (pytest contract test for session lifecycle), `frontend/src/components/__tests__/AvatarScene.expression.test.js` (42 vitest tests: property-based + unit tests for expression resolution, preservation, and AVATAR_STYLES regression guard) |
| **License** | `LICENSE` (MIT, hackathon-compatible) |
| **CI-ready** | Backend: `pytest`. Frontend: `npm run build`, `npm run build:lib`. Both run inside containers. |

## Submission Requirement Coverage

The hackathon explicitly requires five artifacts. Every one is in the repo:

| Required artifact | File |
|---|---|
| Public GitHub repository with full source and a permissive license | `LICENSE` (MIT) + repo |
| README with setup, dependencies, architecture overview | `README.md` (links to `ARCHITECTURE.md`) |
| 3-5 minute demo video showing live conversational session | Linked in `README.md` Demo Video section |
| 1-2 page written technical approach with key design decisions and known limitations | `TECHNICAL_APPROACH.md` |
| Documentation of third-party APIs and models, including licensing terms | [`docs/THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md) |
