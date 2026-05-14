import json
from pathlib import Path
from typing import Any

PERSONAS_DIR = Path(__file__).parent.parent / "personas"


def load_all() -> list[dict[str, Any]]:
    personas = []
    for f in sorted(PERSONAS_DIR.glob("*.json")):
        data = json.loads(f.read_text())
        data.setdefault("id", f.stem)
        personas.append(data)
    return personas


def get_by_id(persona_id: str) -> dict[str, Any] | None:
    f = PERSONAS_DIR / f"{persona_id}.json"
    if not f.exists():
        return None
    data = json.loads(f.read_text())
    data.setdefault("id", f.stem)
    return data
