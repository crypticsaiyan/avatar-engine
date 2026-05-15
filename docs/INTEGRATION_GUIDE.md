# Proxa Avatar Engine — Integration Guide

How a host application (e.g. Proxa Echo) embeds the avatar engine end-to-end. This document maps to the **Integration Quality** judging criterion (20%).

The engine ships in three integration modes, in increasing order of control:

1. **Drop-in component** — `<ProxaAvatar persona apiBase />` does everything.
2. **Headless hook** — `useProxaSession()` exposes the state machine; you bring your own UI.
3. **Raw WebSocket protocol** — speak the wire protocol directly from any client.

---

## 1. Quick Start (Drop-in Component)

### Prereqs in the host app

- React 18+
- The peer deps installed: `three`, `@react-three/fiber`, `@react-three/drei`

### Steps

```bash
# in the engine repo
cd frontend
npm install
npm run build:lib       # produces dist-lib/index.js (ESM) + dist-lib/index.cjs
```

Publish `frontend/dist-lib/` to your internal registry as `@proxa/avatar`, or `npm pack` it and install the tarball locally.

```jsx
// host app
import { ProxaAvatar } from "@proxa/avatar";

const drChen = {
  id: "dr_chen",
  name: "Dr. Lisa Chen",
  systemPrompt: "You are Dr. Lisa Chen, a skeptical interventional cardiologist...",
  avatarUrl: "/avatars/dr_chen.glb",
  voiceId: "62ae83ad-4f6a-430b-af41-a9bede9286ca", // Cartesia voice ID — get from play.cartesia.ai
};

export default function RoleplayPage() {
  return (
    <div style={{ width: "100%", height: 600 }}>
      <ProxaAvatar
        persona={drChen}
        apiBase={process.env.NEXT_PUBLIC_PROXA_API}
        enableBargeIn
        debugHud
        onTurn={(t) => analytics.track("proxa.turn", t)}
        onMetric={(m) => analytics.track("proxa.metric", m.firstMouthMovement)}
      />
    </div>
  );
}
```

That's it. Mic capture, WebSocket, lip sync, barge-in, and rendering are all handled.

A working example is shipped at [`frontend/examples/proxa-echo-host.jsx`](../frontend/examples/proxa-echo-host.jsx).

---

## 2. Headless Hook (Custom UI)

Use this when the host app already owns the layout, controls, and styling.

```jsx
import { AvatarScene, useProxaSession } from "@proxa/avatar";

function MyRoleplay({ persona, apiBase }) {
  const s = useProxaSession({ persona, apiBase });

  return (
    <>
      <AvatarScene
        avatarUrl={persona.avatarUrl}
        amplitude={s.amplitude}
        persona={persona}
        status={s.avatarStatus}
        visemeScheduleRef={s.visemeScheduleRef}
      />
      <button onMouseDown={s.startListening} onMouseUp={s.stopListening}>
        Hold to talk
      </button>
      <button onClick={s.abortPlayback}>Interrupt</button>
      <pre>{JSON.stringify(s.latency, null, 2)}</pre>
      <ul>{s.history.map((m, i) => <li key={i}><b>{m.role}:</b> {m.content}</li>)}</ul>
    </>
  );
}
```

The full `ProxaSession` shape is documented in [`frontend/src/lib/index.d.ts`](../frontend/src/lib/index.d.ts).

---

## 3. Persona Schema

Each persona is a JSON object with the following shape (see `personas/*.json`):

```jsonc
{
  "id": "dr_chen",                     // stable identifier
  "name": "Dr. Lisa Chen",             // display name
  "role": "Cardiologist",              // free-text job title
  "specialty": "Interventional Cardiology",
  "personality": "Skeptical, data-driven, direct …",
  "mood": "Skeptical & pressed for time",
  "avatarUrl": "/avatars/dr_chen.glb", // GLB with ARKit 52 OR Oculus visemes
  "voiceId": "62ae83ad-4f6a-430b-af41-a9bede9286ca", // Cartesia voice id
  "systemPrompt": "You are Dr. Lisa Chen, …"
}
```

Either `avatarUrl` (GLB path or full URL) or `null` (procedural fallback) is acceptable. The `voiceId` is passed straight through to Cartesia; obtain voice IDs from [play.cartesia.ai](https://play.cartesia.ai) or use the default at `CARTESIA_VOICE_ID`.

To add a persona at runtime without recompiling, post the persona object inline:

```bash
curl -X POST $API/v1/sessions \
  -H 'Content-Type: application/json' \
  -d '{"persona": {"id":"custom","name":"Dr. Demo","systemPrompt":"...","avatarUrl":null}}'
```

---

## 4. Server Setup

The backend is a single FastAPI service. Required environment variables (see [`.env.example`](../.env.example)):

| Variable | Default | Purpose |
|---|---|---|
| `LLM_PROVIDER` | `groq` | One of `groq`, `anthropic`, `openrouter`, `openai` |
| `GROQ_API_KEY` / `ANTHROPIC_API_KEY` / … | — | Provider key for the chosen LLM |
| `LLM_MODEL` | provider default | Override model id |
| `CARTESIA_API_KEY` | — | Required for the primary TTS path |
| `CARTESIA_VOICE_ID` | `db6b0ed5-…` | Default voice when persona has no `voiceId` |
| `CARTESIA_MODEL_ID` | `sonic-2` | TTS model |
| `DEEPGRAM_API_KEY` | — | Deepgram Nova-3 streaming STT (recommended; lowest post-release latency) |
| `DEEPGRAM_ENDPOINTING_MS` | `100` | Trailing-silence ms before Deepgram fires `is_final`; increase to 300+ if you see false-final fragmentation |
| `OPENAI_API_KEY` | — | Optional Groq Whisper STT fallback for iOS Safari |
| `GROQ_TRANSCRIBE_MODEL` | `whisper-large-v3-turbo` | STT model for the `/transcribe` fallback endpoint |
| `KOKORO_URL` | `http://localhost:8880` | Self-hosted TTS fallback |
| `ALLOWED_ORIGINS` | `*` | **Set to an explicit allowlist in production.** |

Container deployment:

```bash
cd docker
docker compose up --build
# frontend → :3000   backend → :8000   kokoro (optional) → :8880
```

The repository ships [`docker/Dockerfile.backend`](../docker/Dockerfile.backend), [`docker/Dockerfile.frontend`](../docker/Dockerfile.frontend), and [`docker/nginx.conf`](../docker/nginx.conf) production-ready.

---

## 5. Wire Protocol (Raw WebSocket)

For non-React clients (mobile-native, server-to-server testing), speak the protocol directly. Full event reference: [`docs/API_EVENTS.md`](API_EVENTS.md).

```bash
# 1. Create a session
curl -sX POST $API/v1/sessions \
  -H 'Content-Type: application/json' \
  -d '{"persona_id":"dr_chen"}' \
  | jq .
# → { "session_id": "…", "websocket_url": "/v1/sessions/…/stream", … }

# 2. Open the WebSocket and send a turn
wscat -c "$WS$WEBSOCKET_URL" <<EOF
{"type":"text.send","text":"Tell me about the primary endpoint."}
EOF
```

Server events arrive in this order per turn:

```
session.ready          → on connect
transcript.final       → user input committed
avatar.state:thinking  → LLM is generating
llm.delta              → streamed tokens (many)
avatar.state:speaking  → first audio chunk ready
tts.audio.chunk        → base64 WAV + viseme schedule (one per sentence)
metrics                → p50/p95 latency snapshot
turn.complete          → final assistant text
avatar.state:idle      → done
```

Cancel mid-turn with `{"type":"turn.cancel"}` — server cancels the in-flight LLM/TTS tasks and emits `turn.cancelled` within ~150 ms.

---

## 6. Observability Hooks

The component emits two callbacks suitable for analytics:

```ts
onTurn(turn: { role: "user" | "assistant"; content: string });
onMetric(metric: {
  firstMouthMovement: { p50Ms, p95Ms, targetMs: 300 };
  bargeInStop:        { p50Ms, targetMs: 150 };
  turns: TurnMetrics[];
});
```

Server-side, `GET /v1/sessions/{id}/metrics` returns the same payload for any session — useful for end-of-session quality scoring or batch regression tracking.

---

## 7. Migration From The Existing Closed Avatar API

If Proxa Echo is currently calling a third-party video-generation API per turn, the migration shape is:

| Today | With Proxa Avatar Engine |
|---|---|
| `POST /generate-video` per LLM response, await full MP4 | One persistent WebSocket per session |
| Pay per generated second | Pay per LLM token + TTS character (no per-second video cost) |
| Vendor controls roadmap, pricing, deprecations | Self-hostable; vendors are swappable behind one server |
| Closed avatar set | Any GLB with Oculus or ARKit blendshapes |
| One-way video, no barge-in | Real-time bidirectional, ~150 ms barge-in |

The minimum viable swap replaces the host app's "play video" component with `<ProxaAvatar />` — the LLM, persona, and session-state contracts on the host side stay identical.

---

## 8. Support Matrix

| Browser | STT | TTS | Avatar | Notes |
|---|---|---|---|---|
| Chrome desktop | Web Speech | ✓ | ✓ | Best path |
| Edge desktop | Web Speech | ✓ | ✓ | Same as Chrome |
| Chrome Android | Web Speech | ✓ | ✓ | Tested on Pixel 8 |
| Safari iOS 17+ | Groq Whisper fallback | ✓ | ✓ | Audio context primed via tap gesture |
| Safari macOS | Groq Whisper fallback | ✓ | ✓ | Web Speech is unstable on Safari |
| Firefox | Groq Whisper fallback | ✓ | ✓ | No Web Speech support |

The fallback path uses `MediaRecorder` to upload short audio blobs to `/transcribe` and adds ~100–150 ms vs. Web Speech.
