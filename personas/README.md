# Personas

JSON config files defining each simulated HCP. One file per persona.

## Schema

```json
{
  "id": "dr_chen",
  "name": "Dr. Lisa Chen",
  "role": "Cardiologist",
  "specialty": "Interventional Cardiology",
  "personality": "One-line trait description shown in the UI",
  "mood": "Short mood label",
  "avatarUrl": "/avatars/dr_chen.glb",
  "systemPrompt": "Full Claude system prompt injected verbatim at session init."
}
```

| Field | Required | Notes |
|---|---|---|
| `id` | Yes | Must match the GLB filename (`dr_<id>.glb`) and be URL-safe |
| `name` | Yes | Display name |
| `role` | Yes | Shown in persona card |
| `specialty` | No | Shown in persona card subtitle |
| `personality` | Yes | One-line trait summary |
| `mood` | Yes | Short mood label (e.g. "Skeptical & pressed for time") |
| `avatarUrl` | Yes | Path to GLB in `frontend/public/` |
| `systemPrompt` | Yes | Injected as the Claude `system` message. Keep it in-character and instruction-complete. |

## Current Personas

| ID | Name | Specialty |
|---|---|---|
| `dr_chen` | Dr. Lisa Chen | Interventional Cardiologist |
| `dr_morrison` | Dr. James Morrison | General Practitioner |
| `dr_patel` | Dr. Raj Patel | Medical Oncologist |
| `dr_williams` | Dr. Sarah Williams | Orthopedic Surgeon |

## Adding a Persona

1. Create `personas/dr_<id>.json` following the schema above.
2. Export a GLB from Avaturn or Streamoji with ARKit blendshapes + Oculus visemes enabled.
3. Drop the GLB at `frontend/public/avatars/dr_<id>.glb`.
4. The backend picks up the new JSON on restart. No code changes needed.
