from __future__ import annotations

from pathlib import Path
from typing import Any

REQUIRED_VISEMES = [
    "viseme_aa",
    "viseme_E",
    "viseme_I",
    "viseme_O",
    "viseme_U",
    "viseme_PP",
    "viseme_FF",
    "viseme_TH",
    "viseme_DD",
    "viseme_kk",
    "viseme_CH",
    "viseme_SS",
    "viseme_nn",
    "viseme_RR",
    "viseme_sil",
]

OPTIONAL_EXPRESSIONS = [
    "eyeBlink_L",
    "eyeBlink_R",
    "browDown_L",
    "browDown_R",
    "mouthSmile_L",
    "mouthSmile_R",
]

PUBLIC_AVATAR_DIR = Path(__file__).parent.parent / "frontend" / "public" / "avatars"


def validate_avatar_manifest(personas: list[dict[str, Any]]) -> dict[str, Any]:
    """Report local avatar asset readiness without blocking fallback rendering.

    GLB morph target validation is intentionally manifest-level here because
    Python GLB parsing would add another runtime dependency. The frontend also
    protects runtime rendering with an error boundary and procedural fallback.
    """
    assets = []
    missing = []
    for persona in personas:
        avatar_url = persona.get("avatarUrl")
        if not avatar_url or not avatar_url.startswith("/avatars/"):
            assets.append({
                "personaId": persona.get("id"),
                "avatarUrl": avatar_url,
                "status": "fallback",
                "message": "No local GLB configured; procedural fallback will render.",
            })
            continue
        path = PUBLIC_AVATAR_DIR / avatar_url.removeprefix("/avatars/")
        exists = path.exists()
        entry = {
            "personaId": persona.get("id"),
            "avatarUrl": avatar_url,
            "status": "ready" if exists else "missing",
            "path": str(path),
            "requiredMorphTargets": REQUIRED_VISEMES,
            "optionalExpressionTargets": OPTIONAL_EXPRESSIONS,
        }
        assets.append(entry)
        if not exists:
            missing.append(persona.get("id"))
    return {
        "avatarDir": str(PUBLIC_AVATAR_DIR),
        "ready": not missing,
        "missingPersonaIds": missing,
        "assets": assets,
    }
