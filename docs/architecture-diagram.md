# Architecture Diagram

The full system architecture is available as an interactive Excalidraw diagram:

**[Open in Excalidraw (editable)](https://excalidraw.com/#json=dWqmvlRB3kRPkVFwicTNg,nmYX3XvkTG5WE9C1iM8I-w)**

## What the diagram shows

### Layer 1: User (Sales Rep)
- Voice input via mic
- Hold-to-speak or barge-in interruption

### Layer 2: Browser (React 18 + Three.js + WebAudio)
- **STT (three engines)** — Deepgram Nova-3 streaming (default, `/v1/stt/stream`), Web Speech API (Chrome lowest-latency), Groq Whisper batch (iOS Safari fallback); user-selectable in UI
- **Barge-in VAD** — dedicated mic stream, ~150ms cancel time
- **WebSocket Client** — bidirectional event transport (`/v1/sessions/{id}/stream`)
- **Three.js Avatar (React Three Fiber)** — ARKit 52 blendshapes, Oculus viseme fallback, procedural body motion
- **Viseme Scheduler** — audio-clock-synced phoneme rendering
- **Gapless WebAudio Queue** — `AudioBufferSource` scheduling on `AudioContext` clock
- **`<ProxaAvatar />` SDK** — ESM + CJS library with `useProxaSession()` hook
- **Persona Selector** — 4 HCP personas with distinct voices
- **Mobile Support** — iOS Safari via Groq Whisper STT fallback
- **Latency HUD** — STT / LLM / TTS / Total metrics

### Layer 3: FastAPI Backend (Python 3.12)
- **Session Store** — persona, history, `cartesia_context_id`, turn metrics
- **Persona Loader** — `personas/*.json` with voiceId, avatarUrl, systemPrompt
- **Clause Splitter** ⭐ — splits on `,` `;` `:` `.` `!` `?` with number-comma guard
- **LLM Stream** — token-by-token streaming with sentence boundary detection
- **TTS Stream Tasks** — parallel generation, sequential delivery via `asyncio.Event` chains
- **PCM Sub-chunk Forwarder** ⭐ — streams Cartesia PCM events to browser as they arrive (~200ms first byte)
- **Viseme Builder** — grapheme heuristic + Cartesia word timestamps → Oculus/ARKit schedule
- **Metrics Engine** — p50/p95 per session, exposed via `/v1/sessions/{id}/metrics`

### Layer 4: External Vendors
| Vendor | Role | Latency |
|--------|------|---------|
| Deepgram Nova-3 | Streaming STT | 100ms endpointing |
| Groq Llama 3.3 70B | Primary LLM | ~110ms first token |
| Anthropic Claude | Alternative LLM | Direct SDK (no router) |
| Cartesia Sonic-2 | Streaming TTS | ~200ms first byte, word timestamps, context_id |
| Groq Whisper v3 Turbo | iOS Safari STT fallback | ~150ms |
| Kokoro FastAPI | Self-hosted TTS fallback | Apache 2.0 |
| Streamoji | GLB Avatars | ARKit 52 blendshapes, 4 personas |

### Layer 5: Docker Compose
- `frontend :3000` — Vite React app (`:3001` if 3000 is occupied)
- `backend :8001` — FastAPI + Uvicorn (`:8000` used by nginx in some Docker setups)
- `kokoro :8880` — Self-hosted TTS fallback
- `nginx` — Reverse proxy

### Latency Budget (warm turn)
```
STT final:        80–150ms (mic-release → transcript)
LLM first token:  90–250ms
TTS first byte:   180–250ms (Cartesia)
First audio:      350–550ms (text.send → audible)
Barge-in stop:    ~150ms

Target: <300ms via partial-transcript path
```

## Per-Turn Sequence (detailed)

```
1. User holds mic → Web Speech / Deepgram streams partials
2. Mic release → final transcript → text.send over WebSocket
3. Backend: transcript.final event → avatar.state: thinking
4. LLM streams tokens → llm.delta events to browser
5. Clause splitter detects , ; : . ! ? boundary
6. TTS task spawns → Cartesia SSE with context_id
7. PCM sub-chunks stream to browser as Cartesia generates
8. Browser: AudioBuffer decoded → scheduled on AudioContext clock
9. tts.audio.schedule arrives → viseme frames attached to anchor
10. Renderer: audio-clock picks active viseme → ARKit blendshape lerp
11. Body bones driven procedurally (breathing, nod, gaze, lean)
12. Next clause fires in parallel while first is still playing
13. Barge-in: mic VAD detects speech → abortPlayback → turn.cancel
14. turn.complete → metrics summary → avatar.state: idle
```

## Key Innovations (highlighted in diagram)

1. **Clause-aware splitting** — TTS fires on first comma, not first period
2. **PCM sub-chunk streaming** — audio plays ~200ms after Cartesia starts, not ~800ms when it finishes
3. **Cartesia context_id** — all chunks in one turn share voice state (~30-50ms saved per chunk)
4. **Gapless WebAudio scheduling** — no gaps between sentences or sub-chunks
5. **Barge-in on dedicated mic stream** — doesn't contend with STT recording
