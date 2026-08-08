# Realtime API And Event Contract

This is the production-facing integration surface for host applications. The legacy
`/chat`, `/tts`, and `/tts/with-visemes` routes remain available for debugging,
but new integrations should use `/v1/sessions` plus the WebSocket stream.

## REST

- `GET /v1/health` returns provider readiness, STT readiness, and avatar manifest status.
- `GET /v1/personas` lists configured HCP personas.
- `GET /v1/personas/{id}` returns one persona.
- `GET /v1/avatars/manifest` reports expected local GLB files and required morph targets.
- `POST /v1/sessions` creates a server-side session.
- `GET /v1/sessions/{session_id}/metrics` returns turn latency summaries.

## Create Session

```json
{
  "persona_id": "dr_chen",
  "provider": { "name": "anthropic", "model": "claude-sonnet-4-20250514" },
  "voice": { "voice": "af_heart", "speed": 1.0 },
  "options": { "max_history_turns": 20, "prewarm": true, "debug_metrics": true }
}
```

The response includes `session_id`, `websocket_url`, selected `persona`, and
capability flags.

## Client Events

- `text.send`: `{ "type": "text.send", "text": "What about the endpoint?" }`
- `input_audio.append`: `{ "type": "input_audio.append", "audio_b64": "..." }`
- `input_audio.commit`: `{ "type": "input_audio.commit" }`
- `turn.cancel`: `{ "type": "turn.cancel" }`
- `session.update`: `{ "type": "session.update", "session": { "persona": {...} } }`

## Server Events

- `session.ready`: session metadata after WebSocket accept.
- `transcript.partial`: audio bytes accepted while collecting browser audio.
- `transcript.final`: final transcript that starts an LLM turn.
- `llm.delta`: streamed text delta with `llmFirstTokenMs` once available.
- `viseme.batch`: timestamped viseme frames for the matching turn.
- `tts.audio.chunk`: base64 WAV audio chunk with `ttsFirstAudioMs` and `firstMouthMovementMs`.
- `avatar.state`: `idle`, `listening`, `thinking`, `speaking`, or expression-biased states.
- `metrics`: p50/p95 first-mouth-movement summaries and recent turn metrics.
- `turn.complete`: assistant text for durable transcript storage.
- `turn.cancelled`: active turn was interrupted.
- `error`: recoverable protocol or provider error.

## Latency Notes

The contract is streaming-first: text, audio, visemes, cancellation, state, and
metrics flow over one session WebSocket. The current local Kokoro path emits
sentence-level WAV chunks; provider-native streaming TTS can replace that
implementation without changing the client event contract.
