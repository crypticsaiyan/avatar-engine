# Third-Party APIs, Models, and Libraries

This document satisfies the hackathon submission requirement for **documentation of any third-party APIs or models used, including licensing terms**. Every external dependency is listed with its role, license, and commercial-use status.

## Summary

Proxa Avatar Engine ships under the **MIT License** (see [`LICENSE`](../LICENSE)). All runtime libraries it bundles are MIT/Apache/BSD compatible. External APIs (Cartesia, Groq, Anthropic, Streamoji, OpenAI) are commercial services — Proxa Labs uses them under their own customer agreements; **no vendor API keys ship with this repository**.

---

## 1. Cloud APIs (commercial services, used through customer keys)

| Service | Role | Endpoint / Model | License / Terms | Commercial Use |
|---|---|---|---|---|
| **Cartesia Sonic-2** | Streaming TTS (primary). Returns PCM + word timestamps over SSE. ~200 ms first-byte. | `https://api.cartesia.ai/tts/sse` · `sonic-2` | [cartesia.ai/terms](https://cartesia.ai/terms) · [cartesia.ai/privacy](https://cartesia.ai/privacy) | Yes, under Cartesia's commercial agreement. |
| **Groq · Llama 3.3 70B Versatile** | Primary LLM for persona dialogue. Streaming completions via OpenAI-compatible API. | `https://api.groq.com/openai/v1` · `llama-3.3-70b-versatile` | [groq.com terms](https://groq.com/terms-of-use/) · Llama 3.3 weights under [Llama 3.3 Community License](https://www.llama.com/llama3_3/license/) | Yes, Llama 3.3 Community License permits commercial use under its terms; Groq hosts under its own commercial agreement. |
| **Groq · Whisper Large v3 Turbo** | STT fallback for iOS Safari and other browsers without Web Speech API. | `https://api.groq.com/openai/v1/audio/transcriptions` · `whisper-large-v3-turbo` | [groq.com terms](https://groq.com/terms-of-use/) · Whisper weights under [MIT](https://github.com/openai/whisper/blob/main/LICENSE) | Yes. |
| **Anthropic Claude (optional)** | Alternative LLM provider. Drop-in via `LLM_PROVIDER=anthropic`. | `claude-sonnet-4-20250514` (default) | [Anthropic commercial terms](https://www.anthropic.com/legal/commercial-terms) | Yes, under Anthropic's commercial agreement. |
| **OpenRouter (optional)** | Alternative LLM gateway. | `meta-llama/llama-3.3-70b-instruct` (default) | [openrouter.ai terms](https://openrouter.ai/terms) | Yes. |
| **OpenAI Whisper (optional)** | Alternative STT fallback. Configurable via `OPENAI_TRANSCRIBE_MODEL`. | `gpt-4o-mini-transcribe` | [OpenAI business terms](https://openai.com/policies/business-terms) | Yes. |
| **Streamoji** | Source of the four HCP GLB avatars under `frontend/public/avatars/`. ARKit 52 blendshapes. | [avatars.streamoji.com](https://avatars.streamoji.com) developer console API | [Streamoji commercial terms](https://avatars.streamoji.com/terms) | Yes, under Streamoji's commercial agreement. GLBs are pre-baked — no runtime call to Streamoji is required. |

## 2. Self-Hostable Open-Source Models

| Component | Role | License | Notes |
|---|---|---|---|
| **Kokoro FastAPI** | Optional self-hosted TTS fallback when Cartesia is unreachable. | [Apache 2.0](https://github.com/remsky/Kokoro-FastAPI/blob/main/LICENSE) | Container image: `ghcr.io/remsky/kokoro-fastapi-cpu:v0.2.2`. Wrapped Kokoro v1.0 model under Apache 2.0. |
| **OpenAI Whisper (self-hosted variant)** | Optional self-hosted STT. | [MIT](https://github.com/openai/whisper/blob/main/LICENSE) | Not required for the demo; Groq Whisper is the default fallback. |

## 3. Frontend Libraries (bundled, MIT-compatible)

| Library | Role | License |
|---|---|---|
| [React](https://react.dev) 18 | UI framework | [MIT](https://github.com/facebook/react/blob/main/LICENSE) |
| [Three.js](https://threejs.org) | WebGL rendering | [MIT](https://github.com/mrdoob/three.js/blob/dev/LICENSE) |
| [@react-three/fiber](https://docs.pmnd.rs/react-three-fiber) | React renderer for Three.js | [MIT](https://github.com/pmndrs/react-three-fiber/blob/master/LICENSE) |
| [@react-three/drei](https://github.com/pmndrs/drei) | R3F helpers (`useGLTF`, `Environment`, `OrbitControls`) | [MIT](https://github.com/pmndrs/drei/blob/master/LICENSE) |
| [Vite](https://vitejs.dev) | Build tooling | [MIT](https://github.com/vitejs/vite/blob/main/LICENSE) |

## 4. Backend Libraries (bundled, permissive licenses)

| Library | Role | License |
|---|---|---|
| [FastAPI](https://fastapi.tiangolo.com) | HTTP + WebSocket framework | [MIT](https://github.com/fastapi/fastapi/blob/master/LICENSE) |
| [Uvicorn](https://www.uvicorn.org) | ASGI server | [BSD-3-Clause](https://github.com/encode/uvicorn/blob/master/LICENSE.md) |
| [httpx](https://www.python-httpx.org) | HTTP client | [BSD-3-Clause](https://github.com/encode/httpx/blob/master/LICENSE.md) |
| [Pydantic](https://docs.pydantic.dev) | Data validation | [MIT](https://github.com/pydantic/pydantic/blob/main/LICENSE) |
| [openai](https://github.com/openai/openai-python) (Python SDK) | Used as an OpenAI-compatible client for Groq, OpenRouter, and OpenAI | [Apache 2.0](https://github.com/openai/openai-python/blob/main/LICENSE) |
| [anthropic](https://github.com/anthropics/anthropic-sdk-python) | Optional Claude SDK | [MIT](https://github.com/anthropics/anthropic-sdk-python/blob/main/LICENSE) |

## 5. Avatar Asset Provenance

The four GLB files under `frontend/public/avatars/` (`dr_chen.glb`, `dr_morrison.glb`, `dr_patel.glb`, `dr_williams.glb`) and `facial_rig_test.glb` were generated through the Streamoji developer console (script: `scripts/generate_streamoji_avatars.mjs`). Regeneration requires Streamoji client credentials. The repository ships pre-baked GLBs; no runtime Streamoji call is made.

If Proxa Labs prefers to swap avatar providers, any GLB exporting either the Oculus viseme morph set (`viseme_aa`, `viseme_E`, …, `viseme_sil`) or the Apple ARKit 52 blendshape set works as a drop-in. See [`frontend/public/avatars/README.md`](../frontend/public/avatars/README.md) for the export checklist.

## 6. Image and Logo Assets

The `.png` files in the repository root and `frontend/public/` are screenshots and persona thumbnails created by team RTconvAI for this submission. They are released under the same MIT license as the rest of the repository.

## 7. Compliance Posture

- **No vendor API keys are committed.** `.env` is gitignored; `.env.example` shows the required variables.
- **All vendor calls are server-side.** The browser never holds a Cartesia, Groq, Anthropic, OpenAI, or Streamoji credential.
- **CORS** defaults to `*` for development — production deployments must set `ALLOWED_ORIGINS` to an explicit allowlist.
- **PHI / patient data:** Proxa Echo's HCP roleplay does not transmit real patient data. Sales reps speak in hypothetical scenarios. If Proxa Labs needs to pass real PHI through this engine, the LLM provider must be replaced with a HIPAA-eligible endpoint (Anthropic on AWS Bedrock or Azure OpenAI) and a BAA executed.
