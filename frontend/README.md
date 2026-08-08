# Frontend

React 18 + Vite app. Renders the 3D avatar, drives lip sync via Web Audio API, handles STT and barge-in, and exposes a drop-in SDK bundle.

## Dev Server

```bash
npm install
npm run dev
# http://localhost:3000
```

## Build SDK Bundle

```bash
npm run build:lib
# Outputs dist-lib/index.js (ESM) and dist-lib/index.cjs
```

## Key Files

| Path | Role |
|---|---|
| `src/components/AvatarScene.jsx` | Three.js canvas: GLB loader, morph target driver, bone animation, procedural fallback |
| `src/components/LandingPage.jsx` | Landing UI: persona selector, voice controls, latency HUD |
| `src/components/PersonaSelector.jsx` | Persona card grid |
| `src/hooks/useRealtimeSession.js` | WebSocket session state machine, audio scheduling, viseme schedule, barge-in |
| `src/hooks/useVoiceInput.js` | Web Speech API + Deepgram streaming STT |
| `src/hooks/useBargeIn.js` | VAD mic monitoring during avatar playback |
| `src/hooks/useConversation.js` | Turn history and streaming reply state |
| `src/lib/AvatarEngine.jsx` | SDK-exported component wrapping session hook + avatar scene |
| `src/lib/index.js` | SDK entry point: exports `AvatarEngine` and `useAvatarSession` |
| `public/avatars/` | GLB files for each persona |
| `examples/host-app-example.jsx` | Minimal host app integration example |

## Lip Sync Pipeline

```
tts.audio.chunk (WS event)
  -> enqueueAudio: decode, schedule on AudioContext clock
  -> visemeScheduleRef: [{visemes, audioStartedAt, durationMs}]
  -> useFrame (Three.js): read active viseme by elapsed time
  -> set ARKit blendshape weights on GLB morph targets
```

## Persona Avatars

Drop GLB files in `public/avatars/`. Required morph targets: 15 Oculus visemes + optional ARKit 52 shapes for expressions. See `public/avatars/README.md`.
