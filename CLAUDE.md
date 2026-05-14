# Proxa Avatar Engine — Claude Code Context

## What This Project Is

A real-time conversational AI avatar engine for pharmaceutical sales training.
Built for the HackIndia Conversation AI Hackathon 2026.

## Judging Criteria (ALWAYS keep these in mind)

1. Conversational Realism — latency <300ms, lip sync, expressiveness (40%)
2. Technical Completeness — all requirements functional (30%)
3. Integration Quality — clean API/SDK for Proxa Labs to adopt (20%)
4. Code Quality — documented, maintainable, production-ready (10%)

## Hard Requirements Checklist

- [ ] Voice input → STT → LLM → TTS → avatar lip sync pipeline
- [ ] Latency under 300ms from audio input to visible lip movement
- [ ] Claude API (claude-sonnet-4-20250514) with STREAMING — never wait for full response
- [ ] Ready Player Me avatars with viseme morph targets for lip sync
- [ ] React Three Fiber for 3D rendering in browser (no install required)
- [ ] Web Speech API for STT (lowest latency, native browser)
- [ ] Kokoro TTS (open-source, Apache 2.0) for voice output
- [ ] Persona config via JSON system prompt (name, role, personality, mood)
- [ ] Session state: full conversation history passed to Claude each turn
- [ ] 3–5 distinct avatar appearances (different HCP personas)
- [ ] Works on Chrome + Safari + iOS + Android
- [ ] Containerized with Docker
- [ ] MIT or Apache 2.0 license

## Tech Stack

- Frontend: React + Vite + React Three Fiber + Three.js
- Avatar: Ready Player Me GLB models with ARKit blend shapes
- STT: Web Speech API (browser-native, primary)
- LLM: Anthropic Claude claude-sonnet-4-20250514 with streaming
- TTS: Kokoro TTS (self-hosted FastAPI microservice)
- Lip Sync: Web Audio API amplitude → viseme morph targets
- Backend: FastAPI + Python
- Infra: Docker, AWS-compatible

## Architecture (pipeline must always stream — never batch)

Browser Mic → Web Speech API → FastAPI /chat → Claude stream
→ sentence chunking → Kokoro TTS stream → Web Audio API
→ amplitude analysis → Three.js viseme morph targets → avatar mouth

## Key Design Decisions

- Stream tokens from Claude, chunk at sentence boundaries for TTS
- Drive lip sync from audio amplitude (FFT) not phoneme lookup — lower latency
- Persona = JSON config loaded at session init, injected as Claude system prompt
- Conversation history stored in React state, sent with every Claude request
- Ready Player Me provides free rigged avatars with viseme\_ blend shapes built in

## File Structure

/frontend — React + Vite app
/backend — FastAPI server (LLM relay + TTS)
/personas — JSON config files for HCP personas
/docker — Dockerfiles
README.md — setup instructions
ARCHITECTURE.md — technical design doc (for submission)

## Non-Negotiables for Submission

- Public GitHub repo, MIT license
- Working demo video 3–5 min (show latency, show persona switch)
- README with setup + architecture
- 1–2 page ARCHITECTURE.md describing approach + limitations
- All third-party API licenses documented
