# Avatar GLB Files

Drop persona GLB files here:

- `dr_chen.glb` — Asian female, ~45, glasses, lab coat, serious
- `dr_morrison.glb` — white male, ~55, casual professional, tired-busy
- `dr_patel.glb` — Indian male, ~40, warm, white coat

## How to source (Avaturn)

Ready Player Me is offline as of 2026-05. Use [Avaturn](https://avaturn.me) instead — same GLB + Oculus viseme contract.

1. Sign up at https://avaturn.me (free tier).
2. Create avatar matching the persona. Pick "Realistic" body style.
3. In export settings, enable **ARKit Blendshapes** and **Oculus Visemes** (both are required for lip sync to work).
4. Export as GLB. Download.
5. Rename to `dr_<id>.glb` and drop in this directory.
6. Refresh the dev server. Vite serves `frontend/public/` at the site root, so `/avatars/dr_chen.glb` resolves automatically.

## What happens if a file is missing

`AvatarScene.jsx` wraps `<AvatarModel />` in an error boundary + Suspense fallback. If a GLB 404s, the renderer drops to the procedural Three.js avatar for that persona. Demo never breaks.

Before recording or submitting, run the backend and check:

```bash
curl http://localhost:8000/v1/avatars/manifest
```

Every judged persona should report `status: "ready"`. A `missing` status means
the app will still run, but the demo is relying on the procedural fallback.

## Morph target requirements

The viseme-driven mouth animation reads these morph targets if present:

`viseme_aa, viseme_E, viseme_I, viseme_O, viseme_U, viseme_PP, viseme_FF, viseme_TH, viseme_DD, viseme_kk, viseme_CH, viseme_SS, viseme_nn, viseme_RR, viseme_sil`

Plus optional ARKit shapes for expression: `eyeBlink_L`, `eyeBlink_R`, `browDown_L`, `browDown_R`, `mouthSmile_L`, `mouthSmile_R`.

Avaturn's "Oculus Visemes" export includes all 15 mouth shapes.
