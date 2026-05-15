"""Deepgram Nova-3 streaming STT proxy.

The frontend opens a WebSocket to the backend (`/v1/stt/stream`) and streams
16-bit little-endian PCM at 16 kHz mono. The backend opens its own WebSocket
to Deepgram, forwards audio, and relays partial + final transcripts back to
the frontend as JSON events.

We proxy through the backend so the Deepgram API key never reaches the
browser, and so STT events can be correlated with the existing session log.
"""

from __future__ import annotations

import asyncio
import json
import os
from typing import Any

import websockets
from fastapi import WebSocket, WebSocketDisconnect

DEEPGRAM_API_KEY = os.getenv("DEEPGRAM_API_KEY", "").strip()
DEEPGRAM_MODEL = os.getenv("DEEPGRAM_MODEL", "nova-3").strip()
# multi = automatic English / Hindi switching for code-switched speech,
# which is what most Indian English speakers actually do.
DEEPGRAM_LANGUAGE = os.getenv("DEEPGRAM_LANGUAGE", "multi").strip()
DEEPGRAM_SAMPLE_RATE = int(os.getenv("DEEPGRAM_SAMPLE_RATE", "16000"))
# Deepgram fires `is_final` after this much trailing silence. The frontend
# accumulates Deepgram finals across the entire hold and only commits to the
# LLM on mic-release, so a small value here just means the last-segment
# flush after release happens nearly instantly. 100ms hits the wire perceptibly
# faster than the 300ms default — the dominant gain on short utterances.
DEEPGRAM_ENDPOINTING_MS = int(os.getenv("DEEPGRAM_ENDPOINTING_MS", "100"))


def _deepgram_url() -> str:
    params = {
        "model": DEEPGRAM_MODEL,
        "encoding": "linear16",
        "sample_rate": str(DEEPGRAM_SAMPLE_RATE),
        "channels": "1",
        "language": DEEPGRAM_LANGUAGE,
        "interim_results": "true",
        # Endpointing controls how much trailing silence Deepgram requires
        # before firing `is_final`. We keep this low (default 100ms) because
        # the frontend buffers all `is_final` segments through the hold and
        # only commits to the LLM on mic-release; aggressive endpointing just
        # means that last-segment final lands faster after release.
        "endpointing": str(DEEPGRAM_ENDPOINTING_MS),
        "smart_format": "true",
        "punctuate": "true",
        "vad_events": "true",
    }
    qs = "&".join(f"{k}={v}" for k, v in params.items())
    return f"wss://api.deepgram.com/v1/listen?{qs}"


async def proxy_stt_websocket(client_ws: WebSocket) -> None:
    """Bridge a client WebSocket to Deepgram.

    Client → backend: binary PCM frames (16-bit LE, 16 kHz mono).
                      Optional JSON control messages: `{"type":"stop"}`.
    Backend → client: JSON events:
        { "type": "stt.partial", "text": "..." }
        { "type": "stt.final",   "text": "...", "duration_ms": 1234 }
        { "type": "stt.error",   "message": "..." }
    """
    if not DEEPGRAM_API_KEY:
        await client_ws.accept()
        await client_ws.send_json({"type": "stt.error", "message": "DEEPGRAM_API_KEY not configured"})
        await client_ws.close(code=1011)
        return

    await client_ws.accept()
    started_at = asyncio.get_event_loop().time()

    dg_url = _deepgram_url()
    dg_headers = {"Authorization": f"Token {DEEPGRAM_API_KEY}"}

    try:
        async with websockets.connect(dg_url, additional_headers=dg_headers) as dg_ws:
            async def forward_audio() -> None:
                """Pump client PCM into Deepgram. Stops on disconnect / explicit stop."""
                try:
                    while True:
                        msg = await client_ws.receive()
                        if msg.get("type") == "websocket.disconnect":
                            break
                        if "bytes" in msg and msg["bytes"]:
                            await dg_ws.send(msg["bytes"])
                        elif "text" in msg and msg["text"]:
                            try:
                                ctrl = json.loads(msg["text"])
                            except json.JSONDecodeError:
                                continue
                            if ctrl.get("type") == "stop":
                                # CloseStream payload — Deepgram flushes final transcript before closing.
                                await dg_ws.send(json.dumps({"type": "CloseStream"}))
                                break
                except WebSocketDisconnect:
                    pass

            async def forward_transcripts() -> None:
                """Pump Deepgram events back to the client."""
                async for raw in dg_ws:
                    try:
                        event = json.loads(raw) if isinstance(raw, str) else None
                    except json.JSONDecodeError:
                        continue
                    if not event:
                        continue
                    etype = event.get("type")
                    if etype == "Results":
                        alt = (event.get("channel") or {}).get("alternatives") or []
                        if not alt:
                            continue
                        text = (alt[0].get("transcript") or "").strip()
                        if not text:
                            continue
                        is_final = event.get("is_final", False)
                        out: dict[str, Any] = {
                            "type": "stt.final" if is_final else "stt.partial",
                            "text": text,
                        }
                        if is_final:
                            out["duration_ms"] = int((asyncio.get_event_loop().time() - started_at) * 1000)
                        await client_ws.send_json(out)
                    elif etype == "UtteranceEnd":
                        await client_ws.send_json({"type": "stt.utterance_end"})
                    elif etype == "SpeechStarted":
                        await client_ws.send_json({"type": "stt.speech_started"})

            await asyncio.gather(forward_audio(), forward_transcripts(), return_exceptions=True)
    except Exception as exc:
        try:
            await client_ws.send_json({"type": "stt.error", "message": f"{exc!r}"})
        except Exception:
            pass
    finally:
        try:
            await client_ws.close()
        except Exception:
            pass
