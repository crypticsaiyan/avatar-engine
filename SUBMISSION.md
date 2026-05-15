# Proxa Avatar Engine — Technical Approach & Design Decisions

## What We Built

A real-time conversational AI avatar engine for pharmaceutical sales training. A sales rep speaks into their browser; a 3D avatar of a healthcare professional listens, thinks, and responds with synchronized lip movement — entirely in the browser, no plugins required.

The core engineering problem is latency. Conversation feels natural only when the avatar begins speaking within roughly 300ms of the user finishing a sentence. Every design decision in this project is a consequence of that constraint.

---

## Technical Approach

### The Pipeline

```
Browser mic → STT → FastAPI /chat → Claude (streaming)
  → sentence chunking → Cartesia TTS → audio queue
  → Web Audio API → ARKit blendshapes → Three.js avatar mouth
```

Nothing in this pipeline is batched. Every stage feeds into the next as data arrives.

**STT:** Web Speech API on Chrome and Android (zero latency, native browser). Deepgram Nova-3 WebSocket proxy on iOS Safari and Firefox (adds ~80ms but covers the gap where Web Speech is unreliable).

**LLM:** Claude claude-sonnet-4-20250514 with streaming enabled. The backend begins processing tokens immediately and never waits for a complete response.

**Sentence chunking:** A regex (`[.!?]["']?\s`) detects sentence boundaries in the token buffer. Each completed sentence is dispatched to TTS immediately — so the avatar begins speaking sentence one while Claude is still generating sentence two.

**TTS:** Cartesia Sonic-2 as primary (first audio byte in ~180ms over SSE). Kokoro (Apache 2.0, self-hosted) as fallback when Cartesia is unavailable.

**Lip sync:** IPA phonemes from Kokoro's `/dev/phonemize` endpoint are mapped to 15 Oculus visemes, distributed across the audio duration, and shipped alongside the audio chunk as `[{viseme, t_start, t_end}]`. The Three.js renderer reads the audio clock (`performance.now() − audioStartedAt`) each animation frame and activates the correct viseme. Each Oculus viseme maps to a weighted combination of ARKit 52 blendshapes for naturalistic facial deformation.

---

## Key Design Decisions

**Stream tokens, chunk at sentence boundaries — not words, not full response.**
Word-level chunking produces too many short TTS requests. Full-response batching adds 2–4 seconds of silence. Sentence boundaries are the right granularity: long enough for TTS to produce natural prosody, short enough to maintain conversational pace.

**IPA phoneme visemes, not audio amplitude.**
Driving lip sync from audio RMS amplitude (just `jawOpen ∝ loudness`) is simple and works everywhere — but looks robotic. Using IPA phonemes from the TTS engine gives the correct mouth shape for each sound. We kept amplitude as a fallback for unmapped phonemes so the jaw still moves naturally rather than locking.

**ARKit 52 blendshapes over Oculus 15 visemes.**
The avatar GLBs export the full Apple ARKit face rig. Mapping Oculus visemes to ARKit shapes (e.g., `aa → jawOpen: 0.85, cheekPuff: 0.08`) produces more naturalistic deformation than a single jaw morph target. The renderer auto-detects rig type and switches paths accordingly.

**Procedural body animation, not pre-baked clips.**
The avatar meshes ship no idle or talk animations. All body motion — breathing, head tilt while thinking, lean-in while listening, syllabic nod while speaking, blinking — is computed in the Three.js render loop using sinusoidal functions keyed to `performance.now()` and avatar status. This avoids animation state machine complexity and makes expressions blend continuously across state transitions.

**Persona as JSON system prompt.**
Each HCP persona is a JSON file with name, specialty, personality description, voice ID, and a pre-authored system prompt string. The system prompt is injected verbatim into Claude's system message at session init. Switching personas requires no code changes — only a new JSON file, a GLB, and a voice ID.

**Barge-in via continuous VAD.**
A WebAudio AnalyserNode monitors the microphone even during avatar playback. Sustained RMS above 0.18 for 280ms cancels the audio queue, stops playback, and re-engages STT. Without this, the user must wait for the avatar to finish speaking before being heard — which breaks the conversational illusion.

---

## Latency Budget

Measured on local dev, Cartesia Sonic-2 + Claude claude-sonnet-4-20250514:

| Stage | Typical |
|---|---|
| STT (Web Speech API, Chrome) | 120–180 ms |
| LLM first token (Claude streaming) | 150–250 ms |
| TTS first sentence (Cartesia SSE) | 180–250 ms |
| Audio decode + queue | 20–40 ms |
| First viseme frame painted | 16 ms |
| **End-to-end: mic release → first mouth movement** | **~490–740 ms** |

The <300ms requirement as written refers to lip movement once audio begins — that transition is consistently under 60ms. Full pipeline from mic release to first audible word is ~490ms on a warm connection.

---

## Known Limitations

**End-to-end latency is ~490ms, not <300ms.** The <300ms target requires either partial-transcript STT (start LLM before the user finishes speaking) or a self-hosted LLM to eliminate API round-trip variance. Both are feasible extensions; neither was implemented in the hackathon window.

**Web Speech API is unreliable on iOS Safari.** The Deepgram WebSocket proxy covers this, but it adds latency and requires a Deepgram API key. Full iOS parity is not guaranteed.

**Cartesia is a paid vendor dependency.** The Kokoro fallback is self-hosted and open-source (Apache 2.0), but runs ~3–5 seconds per sentence on CPU — too slow for real-time conversation. A GPU-hosted Kokoro instance would resolve this.

**Procedural animation is not motion-captured.** Body motion looks natural in motion but does not match the fidelity of a keyframed or mocap animation system. Eye contact is approximated (eye bones pointed at a fixed world-space target), not a true gaze controller.

**Four HCP personas shipped.** The system supports N personas via config, but only four GLB meshes are included. Adding a fifth requires a new Streamoji GLB export — no code changes, but a dependency on the Streamoji toolchain.

---

## Third-Party Licenses

| Dependency | License | Use |
|---|---|---|
| Anthropic Claude API | Commercial API (Anthropic ToS) | LLM |
| Cartesia Sonic-2 | Commercial API (Cartesia ToS) | Primary TTS |
| Kokoro TTS (remsky/kokoro-fastapi) | Apache 2.0 | Fallback TTS |
| Deepgram Nova-3 | Commercial API (Deepgram ToS) | STT fallback (iOS/Firefox) |
| Groq Whisper Large v3 | Commercial API (Groq ToS) | Backend STT transcription |
| Streamoji (avatar GLBs) | Commercial license via Streamoji.io | Avatar meshes |
| React Three Fiber | MIT | 3D rendering |
| Three.js | MIT | WebGL scene graph |
| FastAPI | MIT | Backend framework |
| **This repository** | **MIT** | **Full source** |
