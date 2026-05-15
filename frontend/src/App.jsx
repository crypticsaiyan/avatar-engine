import { useState, useCallback } from "react";
import { AvatarScene } from "./components/AvatarScene";
import { PersonaSelector } from "./components/PersonaSelector";
import { useRealtimeSession } from "./hooks/useRealtimeSession";
import { useVoiceInput } from "./hooks/useVoiceInput";
import { useBargeIn } from "./hooks/useBargeIn";
import { LandingPage } from "./components/LandingPage";
import "./App.css";

export default function App() {
  const [started, setStarted] = useState(false);
  const [persona, setPersona] = useState(null);
  const [bargeInEnabled, setBargeInEnabled] = useState(false);
  // STT engine — persists across reloads. Default to Whisper when the browser
  // lacks Web Speech (most iOS Safari); otherwise honor saved choice.
  const [sttEngine, setSttEngine] = useState(() => {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem("proxa.stt") : null;
    if (saved === "whisper" || saved === "webspeech") return saved;
    const hasWebSpeech = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
    return hasWebSpeech ? "webspeech" : "whisper";
  });
  const handleSttEngineChange = useCallback((value) => {
    setSttEngine(value);
    try { localStorage.setItem("proxa.stt", value); } catch {}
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
  } = useVoiceInput({ onFinalTranscript: handleFinalTranscript, engine: sttEngine });

  const handleBargeIn = useCallback(() => {
    abortPlayback();
    startListening();
  }, [abortPlayback, startListening]);

  useBargeIn({
    active: bargeInEnabled && avatarStatus === "speaking" && !listening,
    onBargeIn: handleBargeIn,
    threshold: 0.18,
    holdMs: 280,
  });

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
          <div className="latency-grid" aria-label="Latency measurements">
            <span>STT</span>
            <strong>{visibleLatency.sttMs ? `${visibleLatency.sttMs}ms` : "--"}</strong>
            <span>LLM</span>
            <strong>{visibleLatency.llmFirstTokenMs ? `${visibleLatency.llmFirstTokenMs}ms` : "--"}</strong>
            <span>TTS</span>
            <strong>{visibleLatency.ttsFirstAudioMs ? `${visibleLatency.ttsFirstAudioMs}ms` : "--"}</strong>
            <span>Audio</span>
            <strong>{visibleLatency.audioStartMs ? `${visibleLatency.audioStartMs}ms` : "--"}</strong>
            <span>P95</span>
            <strong>{visibleLatency.firstMouthP95Ms ? `${visibleLatency.firstMouthP95Ms}ms` : "--"}</strong>
          </div>
        </div>
      </div>

      {/* Right: conversation + controls */}
      <div className="conversation-panel">
        <header className="panel-header">
          <h1>Proxa Avatar Engine</h1>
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
          <label className="hint-pill" title="Speak while the avatar is talking to interrupt it. Requires headset to avoid self-trigger.">
            <input
              type="checkbox"
              checked={bargeInEnabled}
              onChange={(e) => setBargeInEnabled(e.target.checked)}
              style={{ marginRight: 6 }}
            />
            🎙 barge-in {bargeInEnabled ? "ON" : "OFF"}
          </label>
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
