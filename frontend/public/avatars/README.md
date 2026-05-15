# Avatar GLB Files

Active persona GLBs live here. Generated via Streamoji API. Originals backed up in `backup/`.

Regenerate with:
```bash
STREAMOJI_CLIENT_ID=... STREAMOJI_CLIENT_SECRET=... node scripts/generate_streamoji_avatars.mjs
```

## Current GLBs

### dr_chen.glb — Dr. Lisa Chen (Cardiologist)
- Gender: Female
- Ethnicity: East Asian
- Glasses: Yes
- Clothing: Formal occasion-wear jacket (runtime color: crimson `#8b1a1a`), navy trousers, orange blouse
- Voice: Cartesia — Gemma (confident British female)
- Expression preset: Skeptical

### dr_morrison.glb — Dr. James Morrison (General Practitioner)
- Gender: Male
- Ethnicity: White/Caucasian, older
- Glasses: No
- Facial hair: Yes (light stubble)
- Clothing: Formal occasion-wear jacket (runtime color: deep navy `#2e4a6b`), espresso trousers, ivory shirt
- Voice: Cartesia — Rupert (warm mature male)
- Expression preset: Busy/tired

### dr_patel.glb — Dr. Raj Patel (Oncologist)
- Gender: Male
- Ethnicity: South Asian
- Glasses: Yes
- Clothing: Formal occasion-wear jacket (runtime color: forest green `#1e4d2e`), dark trousers, gold-cream shirt
- Voice: Cartesia — Rohan (Hindi male)
- Expression preset: Engaged

### dr_williams.glb — Dr. Sarah Williams (Orthopedic Surgeon)
- Gender: Female
- Ethnicity: White/Caucasian
- Glasses: No
- Clothing: Hoodie-style top (runtime color: purple `#6b2080`), plum trousers, lavender undershirt
- Voice: Cartesia — Brooke (confident adult female)
- Expression preset: Positive/confident

## Runtime color overrides

GLB meshes named `Streamoji_Outfit_Top`, `Streamoji_Outfit_Bottom`, `Streamoji_Outfit_Footwear`,
and `Streamoji_Hands` have their `MeshStandardMaterial` replaced at load time using
`AVATAR_STYLES` in `frontend/src/components/AvatarScene.jsx`. Mesh shapes are baked into
the GLB; only colors can be changed without regenerating.

## GLB Download (Google Drive)

The generated GLBs are also available on Google Drive for easy setup without re-running the Streamoji script:

[Google Drive - Avatar GLBs](https://drive.google.com/drive/u/0/folders/1J7OizxlbH1bwUHmAoGDT691xZH1dWWnU)

Download all four `.glb` files and place them in this directory (`frontend/public/avatars/`).

## How to regenerate

Streamoji credits are consumed per save+download. With current credentials:

1. Edit `PERSONA_PICKS` in `scripts/generate_streamoji_avatars.mjs` — adjust `top`/`bottom`/`faceShape`/`skin` indices.
2. Run: `STREAMOJI_CLIENT_ID=... STREAMOJI_CLIENT_SECRET=... node scripts/generate_streamoji_avatars.mjs`
3. Previous GLBs auto-backed-up to `backup/` before overwrite.

To restore a backup:
```bash
cp backup/dr_chen.glb dr_chen.glb
```

## Fallback behavior

`AvatarScene.jsx` wraps `<AvatarModel />` in an error boundary + Suspense fallback. If a GLB 404s,
the renderer drops to the procedural Three.js avatar for that persona. Demo never breaks.

Check readiness before submitting:
```bash
curl http://localhost:8001/v1/avatars/manifest
```

Every persona should report `status: "ready"`. A `missing` status means the demo runs on
the procedural fallback for that persona.

## Required morph targets

Viseme-driven mouth animation reads these if present (Oculus viseme set):

`viseme_aa, viseme_E, viseme_I, viseme_O, viseme_U, viseme_PP, viseme_FF, viseme_TH, viseme_DD, viseme_kk, viseme_CH, viseme_SS, viseme_nn, viseme_RR, viseme_sil`

Optional ARKit expression shapes: `eyeBlink_L`, `eyeBlink_R`, `browDown_L`, `browDown_R`, `mouthSmile_L`, `mouthSmile_R`, `jawOpen`, `mouthFunnel`, `mouthPucker`.

Streamoji GLBs export the full ARKit 52 blendshape set which includes all of the above.

## Camera framing

Frontend camera (`fov: 28`, `position [0, 1.5, 2.2]`, `lookAt [0, 1.4, 0]`) crops to
bust/portrait. GLBs are full-body — no special export modification needed.
A `Plane` clipping plane at `y = 0.35` additionally hides the lower body for a clean half-body frame.
