import { useState, useCallback, useEffect } from "react";
import { AvatarScene } from "./components/AvatarScene";
import { PersonaSelector } from "./components/PersonaSelector";
import { useRealtimeSession } from "./hooks/useRealtimeSession";
import { useVoiceInput } from "./hooks/useVoiceInput";
import { LandingPage } from "./components/LandingPage";
import "./App.css";

export default function App() {
  const [started, setStarted] = useState(false);
  const [persona, setPersona] = useState(null);
  // STT engine — persists across reloads. Default to Whisper when the browser
  // lacks Web Speech (most iOS Safari); otherwise honor saved choice.
  const [sttEngine, setSttEngine] = useState(() => {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem("avatarEngine.stt") : null;
    if (saved === "whisper" || saved === "webspeech") return saved;
    const hasWebSpeech = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
    return hasWebSpeech ? "webspeech" : "whisper";
  });
  const handleSttEngineChange = useCallback((value) => {
    setSttEngine(value);
    try { localStorage.setItem("avatarEngine.stt", value); } catch {}
  }, []);

  const session = useRealtimeSession({ persona });
  const {
    connected,
    history,
    loading,
    error,
    streamingReply,
    sendMessage,
    clearHistory,
    abortPlayback,
    amplitude,
    avatarStatus,
    latency,
    visemeScheduleRef,
    primeAudio,
  } = session;

  // Prime the WebAudio graph the moment the user enters the demo (clicking
  // "Start Demo" on the landing page). The AudioContext requires a user
  // gesture on iOS Safari, so we pay that cost once during the page
  // transition instead of inside the first mic-press handler — that shaves
  // ~30-80ms off first-turn TTS startup latency on mobile and removes the
  // possibility of "first audio chunk arrives before AudioContext is ready"
  // races on slow devices.
  useEffect(() => {
    if (started) primeAudio?.();
  }, [started, primeAudio]);

  const handleFinalTranscript = (transcript) => {
    if (persona) sendMessage(transcript);
  };

  const {
    listening,
    interim,
    error: voiceError,
    supported: voiceSupported,
    sttLatencyMs,
    startListening,
    stopListening,
    resetSttLatency,
  } = useVoiceInput({ onFinalTranscript: handleFinalTranscript, engine: sttEngine });

  // STT latency lives in useVoiceInput, separate from the per-turn latency
  // object in useConversation. Without this, switching persona resets every
  // other stat to "--" but leaves the stale STT number behind.
  useEffect(() => {
    resetSttLatency?.();
  }, [persona, resetSttLatency]);

  const avatarUrl = persona?.avatarUrl ?? null;
  const visibleAvatarStatus = listening ? "listening" : avatarStatus;
  const visibleLatency = { ...latency, sttMs: sttLatencyMs };

  if (!started) {
    return <LandingPage onStart={() => setStarted(true)} />;
  }

  return (
    <div className="app-layout">
      {/* Left: 3D avatar canvas */}
      <div className="avatar-panel">
        <AvatarScene
          avatarUrl={avatarUrl}
          amplitude={amplitude}
          persona={persona}
          status={visibleAvatarStatus}
          visemeScheduleRef={visemeScheduleRef}
        />
        <div className="avatar-hud">
          <span className={`status-pill status-pill--${visibleAvatarStatus}`}>
            {visibleAvatarStatus}
          </span>
          {/* Each cell is annotated with what it actually measures so the
              labels can't be misread. The headline number for the
              <300ms target is "Total" — it's the only end-to-end value. */}
          <div className="latency-grid" aria-label="Latency measurements">
            <span title="Mic-release → final transcript arrived (excludes user speaking time)">STT</span>
            <strong>{visibleLatency.sttMs ? `${visibleLatency.sttMs}ms` : "--"}</strong>
            <span title="text.send → first LLM token streamed back">LLM</span>
            <strong>{visibleLatency.llmFirstTokenMs ? `${visibleLatency.llmFirstTokenMs}ms` : "--"}</strong>
            <span title="Cartesia TTS provider time on the first chunk (call → audio bytes returned)">TTS</span>
            <strong>{visibleLatency.ttsMs ? `${visibleLatency.ttsMs}ms` : "--"}</strong>
            <span title="text.send → first audio audible in the browser. <300ms target.">Total</span>
            <strong>{visibleLatency.audioMs ? `${visibleLatency.audioMs}ms` : "--"}</strong>
          </div>
        </div>
      </div>

      {/* Right: conversation + controls */}
      <div className="conversation-panel">
        <header className="panel-header">
          <h1>Avatar Engine</h1>
          <PersonaSelector value={persona} onChange={setPersona} />
          <span className={`connection-dot ${connected ? "connection-dot--on" : ""}`}>
            {connected ? "Realtime connected" : "Starting realtime session"}
          </span>
        </header>

        <div className="message-list">
          {history.map((msg, i) => (
            <div key={i} className={`message message--${msg.role}`}>
              <span className="message-role">
                {msg.role === "user" ? "You" : persona?.name ?? "Avatar"}
              </span>
              <p>{msg.content}</p>
            </div>
          ))}
          {(loading || streamingReply) && (
            <div className="message message--assistant streaming">
              <span className="message-role">{persona?.name ?? "Avatar"}</span>
              <p>{streamingReply || "…"}</p>
            </div>
          )}
          {interim && (
            <div className="message message--interim">
              <span className="message-role">You (speaking…)</span>
              <p>{interim}</p>
            </div>
          )}
        </div>

        {(error || voiceError) && (
          <p className="error-banner">{error || voiceError}</p>
        )}
        {!voiceSupported && (
          <p className="error-banner">
            Browser speech recognition is unavailable; using backend audio transcription fallback.
          </p>
        )}

        <div className="controls">
          <button
            className={`mic-btn ${listening ? "mic-btn--active" : ""}`}
            onMouseDown={() => { primeAudio?.(); abortPlayback(); startListening(); }}
            onMouseUp={stopListening}
            onTouchStart={() => { primeAudio?.(); abortPlayback(); startListening(); }}
            onTouchEnd={stopListening}
            disabled={!persona || !connected}
          >
            {listening ? "🎙 Listening…" : "Hold to Speak"}
          </button>
          <button
            className={`stop-btn ${avatarStatus === "speaking" ? "stop-btn--active" : ""}`}
            onClick={abortPlayback}
            disabled={avatarStatus !== "speaking"}
            title="Stop the avatar's current response"
          >
            ⏹ Stop
          </button>
          <label className="hint-pill" title="Web Speech is lowest latency on Chrome/Android. Whisper handles accents (e.g. Indian English) much better but adds ~200ms.">
            STT&nbsp;
            <select
              value={sttEngine}
              onChange={(e) => handleSttEngineChange(e.target.value)}
              style={{ background: "transparent", color: "inherit", border: "1px solid #ffffff33", borderRadius: 6, padding: "2px 6px" }}
            >
              <option value="deepgram">Deepgram (streaming)</option>
              <option value="webspeech">Web Speech (fast)</option>
              <option value="whisper">Whisper (batch)</option>
            </select>
          </label>
          <button
            className="clear-btn"
            onClick={clearHistory}
            disabled={history.length === 0}
          >
            Clear
          </button>
        </div>
      </div>
    </div>
  );
}
