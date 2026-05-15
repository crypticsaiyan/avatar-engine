# Avatar GLB Files

Active persona GLBs live here. Originals backed up in `backup/`.

## Persona Appearance Specs

### dr_chen.glb — Dr. Lisa Chen (Cardiologist)
- Gender: Female
- Ethnicity: East Asian (Chinese)
- Age: ~45
- Hair: Dark black, pulled back in a bun or short professional cut
- Glasses: Yes — thin rectangular frames, dark
- Clothing: White lab coat over dark scrubs or blouse
- Expression preset: Neutral/serious (not smiling)
- Build: Average

### dr_morrison.glb — Dr. James Morrison (General Practitioner)
- Gender: Male
- Ethnicity: White/Caucasian
- Age: ~55
- Hair: Salt-and-pepper, slightly disheveled
- Glasses: Optional reading glasses, half-frame
- Clothing: Business casual — blue Oxford shirt, no tie, no coat
- Expression preset: Tired but friendly
- Build: Slightly heavyset

### dr_patel.glb — Dr. Raj Patel (Oncologist)
- Gender: Male
- Ethnicity: South Asian (Indian)
- Age: ~40
- Hair: Dark, neatly combed
- Glasses: No
- Clothing: White lab coat over a collared shirt
- Expression preset: Warm, curious, slight smile
- Build: Slim

### dr_williams.glb — Dr. Sarah Williams (Orthopedic Surgeon)
- Gender: Female
- Ethnicity: White/Caucasian
- Age: ~38
- Hair: Blonde or light brown, shoulder-length or tied back
- Glasses: No
- Clothing: Surgical scrubs (blue/green) or white coat
- Expression preset: Confident, composed
- Build: Athletic

## How to create (Avaturn — free tier, ~10 min per avatar)

Ready Player Me is offline as of 2026-05. Use [Avaturn](https://avaturn.me) instead — same GLB + Oculus viseme contract.

1. Sign up at https://avaturn.me (free tier).
2. Create avatar using the appearance specs above. Pick **"Realistic"** body style.
3. In export settings, enable **ARKit Blendshapes** AND **Oculus Visemes** (both required for lip sync).
4. Export as GLB. Download.
5. Rename to `dr_<id>.glb` and drop in this directory (replacing the existing file).
6. Refresh the dev server. Vite serves `frontend/public/` at the site root, so `/avatars/dr_chen.glb` resolves automatically.

**Camera already frames half-body** — the frontend camera (`fov: 28`, `position [0, 1.5, 2.2]`) crops to bust/portrait. No special model modification needed; export full-body and the framing handles the rest.

## Backup

Original GLBs preserved in `backup/`. To restore:
```bash
cp backup/dr_chen.glb dr_chen.glb
# repeat for each persona
```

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
