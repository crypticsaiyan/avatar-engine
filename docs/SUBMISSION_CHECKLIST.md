# Hackathon Submission Checklist

## Must Finish Before Final Upload

- Replace the README demo placeholder with the final 3-5 minute video URL.
- Add 3-5 commercial-compatible GLB avatars under `frontend/public/avatars/`.
- Run `GET /v1/avatars/manifest` and confirm every persona reports `status: "ready"`.
- Record the demo on the same deployment path used for judging.
- Confirm the public GitHub repository includes `LICENSE`, setup instructions, architecture docs, and third-party API/model licensing notes.

## Demo Script

1. Open the React app and show `/v1/health` readiness.
2. Select Dr. Chen and ask a clinical-evidence question by voice.
3. Show the avatar responding with viseme lip sync and expression changes.
4. Speak over the avatar to trigger barge-in cancellation.
5. Switch to Dr. Morrison or Dr. Patel and show persona-specific behavior.
6. Show the latency HUD with p50/p95 first-mouth-movement metrics.
7. Open a mobile viewport or real mobile browser and repeat one turn.
8. Show `frontend/examples/proxa-echo-host.jsx` or a host app importing `<ProxaAvatar />`.

## Acceptance Gates

- Warm first-mouth-movement target: under 300ms p95 where provider latency allows.
- Barge-in stop target: under 150ms p50 from cancel request to idle/audio stop.
- At least 15 turns preserve persona and context.
- Chrome desktop, Android Chrome, and iOS Safari paths are exercised.
- The demo uses licensed assets or clearly documents fallback limitations.
