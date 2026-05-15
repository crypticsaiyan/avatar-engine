from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field
from statistics import median
from typing import Any, Protocol


def now_ms() -> float:
    return time.perf_counter() * 1000


def percentile(values: list[float], pct: float) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    if len(ordered) == 1:
        return ordered[0]
    rank = (len(ordered) - 1) * pct
    lo = int(rank)
    hi = min(lo + 1, len(ordered) - 1)
    weight = rank - lo
    return ordered[lo] * (1 - weight) + ordered[hi] * weight


@dataclass
class TurnMetrics:
    turn_id: str
    started_at_ms: float
    transcript_final_ms: float | None = None
    llm_first_token_ms: float | None = None
    tts_first_audio_ms: float | None = None
    first_mouth_movement_ms: float | None = None
    completed_ms: float | None = None
    cancelled: bool = False
    # Cartesia context_id for streaming continuation. All TTS chunks within
    # one turn pass the same id so Cartesia treats them as a continuation of
    # the same voice context — saves ~30-50ms per chunk and produces audio
    # that sounds like one continuous utterance instead of stitched clips.
    cartesia_context_id: str | None = None

    def as_dict(self) -> dict[str, Any]:
        return {
            "turnId": self.turn_id,
            "transcriptFinalMs": self.transcript_final_ms,
            "llmFirstTokenMs": self.llm_first_token_ms,
            "ttsFirstAudioMs": self.tts_first_audio_ms,
            "firstMouthMovementMs": self.first_mouth_movement_ms,
            "completedMs": self.completed_ms,
            "cancelled": self.cancelled,
        }


@dataclass
class SessionRecord:
    session_id: str
    persona: dict[str, Any]
    provider: dict[str, Any]
    voice: dict[str, Any]
    options: dict[str, Any]
    created_at_ms: float = field(default_factory=now_ms)
    updated_at_ms: float = field(default_factory=now_ms)
    history: list[dict[str, str]] = field(default_factory=list)
    active_turn_id: str | None = None
    cancel_requested: bool = False
    audio_chunks: list[bytes] = field(default_factory=list)
    turns: list[TurnMetrics] = field(default_factory=list)

    def add_message(self, role: str, content: str) -> None:
        self.history.append({"role": role, "content": content})
        self.updated_at_ms = now_ms()

    def start_turn(self) -> TurnMetrics:
        turn = TurnMetrics(
            turn_id=str(uuid.uuid4()),
            started_at_ms=now_ms(),
            cartesia_context_id=str(uuid.uuid4()),
        )
        self.active_turn_id = turn.turn_id
        self.cancel_requested = False
        self.turns.append(turn)
        self.updated_at_ms = now_ms()
        return turn

    def finish_turn(self, turn: TurnMetrics, cancelled: bool = False) -> None:
        turn.cancelled = cancelled
        turn.completed_ms = round(now_ms() - turn.started_at_ms)
        if self.active_turn_id == turn.turn_id:
            self.active_turn_id = None
        self.cancel_requested = False
        self.updated_at_ms = now_ms()

    def metrics_summary(self) -> dict[str, Any]:
        mouth = [t.first_mouth_movement_ms for t in self.turns if t.first_mouth_movement_ms is not None]
        barge = [t.completed_ms for t in self.turns if t.cancelled and t.completed_ms is not None]
        return {
            "sessionId": self.session_id,
            "turnCount": len(self.turns),
            "historyLength": len(self.history),
            "activeTurnId": self.active_turn_id,
            "firstMouthMovement": {
                "p50Ms": round(median(mouth), 1) if mouth else None,
                "p95Ms": round(percentile(mouth, 0.95), 1) if mouth else None,
                "targetMs": 300,
            },
            "bargeInStop": {
                "p50Ms": round(median(barge), 1) if barge else None,
                "targetMs": 150,
            },
            "turns": [t.as_dict() for t in self.turns[-20:]],
        }


class SessionRepository(Protocol):
    def create(
        self,
        persona: dict[str, Any],
        provider: dict[str, Any],
        voice: dict[str, Any],
        options: dict[str, Any],
    ) -> SessionRecord: ...

    def get(self, session_id: str) -> SessionRecord | None: ...

    def delete(self, session_id: str) -> None: ...


class InMemorySessionRepository:
    """Small repository boundary so Redis/Postgres can replace memory later."""

    def __init__(self) -> None:
        self._sessions: dict[str, SessionRecord] = {}

    def create(
        self,
        persona: dict[str, Any],
        provider: dict[str, Any],
        voice: dict[str, Any],
        options: dict[str, Any],
    ) -> SessionRecord:
        session = SessionRecord(
            session_id=str(uuid.uuid4()),
            persona=persona,
            provider=provider,
            voice=voice,
            options=options,
        )
        self._sessions[session.session_id] = session
        return session

    def get(self, session_id: str) -> SessionRecord | None:
        return self._sessions.get(session_id)

    def delete(self, session_id: str) -> None:
        self._sessions.pop(session_id, None)


session_repo = InMemorySessionRepository()
