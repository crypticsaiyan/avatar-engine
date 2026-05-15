# Scripts

Utility scripts for asset generation and maintenance.

## generate_streamoji_avatars.mjs

Generates persona GLB files via the Streamoji Avatars API and saves them to `frontend/public/avatars/`.

**Requires:**
- Node.js 18+
- A Streamoji developer account with Client ID and Client Secret

```bash
export STREAMOJI_CLIENT_ID=your_client_id
export STREAMOJI_CLIENT_SECRET=your_client_secret
node scripts/generate_streamoji_avatars.mjs
```

**What it does:**
1. Mints a 30-minute auth token from Streamoji's auth endpoint
2. Fetches the asset catalog for each customization category
3. Creates one avatar per persona using the appearance config in the script
4. Downloads each GLB to `frontend/public/avatars/dr_<id>.glb`

**Persona appearance configs** are defined at the top of the script. Edit to adjust skin tone, hair style, glasses, outfit, etc. See `frontend/public/avatars/README.md` for per-persona specs.

**GLB requirements:** The downloaded files must include ARKit blendshapes and Oculus visemes. Verify with:

```bash
curl http://localhost:8000/v1/avatars/manifest
```

All personas should report `status: "ready"`.
