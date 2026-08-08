import { useCallback, useEffect } from "react";
import { AvatarScene } from "../components/AvatarScene";
import { useRealtimeSession } from "../hooks/useRealtimeSession";
import { useVoiceInput } from "../hooks/useVoiceInput";
import { useBargeIn } from "../hooks/useBargeIn";

/**
 * Headless session hook for integrators who want to build their own UI.
 *
 * Returns the same state machine the bundled <AvatarEngine /> uses:
 * conversation history, streaming reply, latency stats, mic controls,
 * barge-in abort handle, and the viseme schedule ref the renderer reads.
 *
 *   const session = useAvatarSession({ persona, apiBase: '/api', enableBargeIn: true });
 *   session.sendMessage('Hello doctor');
 *   session.startListening();
 */
export function useAvatarSession({
  persona,
  personaId,
  apiBase,
  provider,
  voice: voiceConfig,
  options,
  enableBargeIn = true,
  onTurn,
  onMetric,
  onStateChange,
  onError,
} = {}) {
  const conv = useRealtimeSession({
    persona,
    personaId,
    apiBase,
    provider,
    voice: voiceConfig,
    options,
    onTurn,
    onMetric,
    onStateChange,
    onError,
  });
  const voice = useVoiceInput({
    onFinalTranscript: (t) => {
      if (persona || personaId) conv.sendMessage(t);
    },
  });

  const handleBargeIn = useCallback(() => {
    conv.abortPlayback();
    voice.startListening();
  }, [conv.abortPlayback, voice.startListening]);

  useBargeIn({
    active: enableBargeIn && conv.avatarStatus === "speaking" && !voice.listening,
    onBargeIn: handleBargeIn,
  });

  // iOS Safari needs the AudioContext to be created/resumed inside a user
  // gesture. Bundle that prime with startListening so any consumer that uses
  // our mic button gets working audio automatically.
  const startListeningPrimed = useCallback(() => {
    conv.primeAudio?.();
    voice.startListening();
  }, [conv.primeAudio, voice.startListening]);

  return {
    history: conv.history,
    sessionInfo: conv.sessionInfo,
    connected: conv.connected,
    streamingReply: conv.streamingReply,
    loading: conv.loading,
    error: conv.error || voice.error,
    latency: { ...conv.latency, sttMs: voice.sttLatencyMs },
    avatarStatus: voice.listening ? "listening" : conv.avatarStatus,
    amplitude: conv.amplitude,
    visemeScheduleRef: conv.visemeScheduleRef,
    listening: voice.listening,
    interim: voice.interim,
    voiceSupported: voice.supported,
    sendMessage: (t) => (persona || personaId) && conv.sendMessage(t),
    sendAudioChunk: conv.sendAudioChunk,
    commitAudio: conv.commitAudio,
    startListening: startListeningPrimed,
    stopListening: voice.stopListening,
    primeAudio: conv.primeAudio,
    abortPlayback: conv.abortPlayback,
    clearHistory: conv.clearHistory,
  };
}

/**
 * Drop-in 3D avatar component for React apps.
 *
 *   import { AvatarEngine } from "avatar-engine";
 *   <AvatarEngine persona={drChen} apiBase="https://my-api.example.com" />
 *
 * Props:
 *  - persona/personaId: HCP persona config or server persona id
 *  - apiBase: backend base URL (defaults to VITE_BACKEND_URL)
 *  - transport: websocket event transport (default)
 *  - enableBargeIn: allow user voice to interrupt avatar mid-sentence (default true)
 *  - onTurn/onMetric/onStateChange/onError: integration callbacks
 *  - showControls: render built-in hold-to-speak button (default true)
 *  - avatarQuality/debugHud: renderer and diagnostics options
 *  - className / style: passthrough to the wrapping div
 */
export function AvatarEngine({
  persona,
  personaId,
  apiBase,
  provider,
  voice,
  options,
  transport = "websocket",
  enableBargeIn = true,
  onTurn,
  onMetric,
  onStateChange,
  onError,
  showControls = true,
  avatarQuality = "high",
  debugHud = false,
  className,
  style,
}) {
  const session = useAvatarSession({
    persona,
    personaId,
    apiBase,
    provider,
    voice,
    options,
    enableBargeIn,
    onTurn,
    onMetric,
    onStateChange,
    onError,
  });
  // Prime the WebAudio graph as soon as the component mounts. iOS Safari
  // requires a user gesture to start an AudioContext, so the host page must
  // mount <AvatarEngine /> in response to one (e.g. inside an onClick handler).
  // Doing this here hides the AudioContext setup behind the mount instead of
  // the first mic press, eliminating ~30-80ms of first-turn audio latency.
  useEffect(() => {
    session.primeAudio?.();
  }, [session.primeAudio]);
  return (
    <div className={className} style={{ width: "100%", height: "100%", position: "relative", ...style }}>
      <AvatarScene
        avatarUrl={persona?.avatarUrl ?? session.sessionInfo?.persona?.avatarUrl ?? null}
        amplitude={session.amplitude}
        persona={persona ?? session.sessionInfo?.persona}
        status={session.avatarStatus}
        visemeScheduleRef={session.visemeScheduleRef}
        quality={avatarQuality}
      />
      {debugHud && (
        <div style={{ position: "absolute", right: 16, top: 16, padding: "8px 10px", borderRadius: 8, background: "rgba(10,12,18,.78)", color: "#fff", font: "12px system-ui" }}>
          {transport} · {session.connected ? "connected" : "offline"} · P95 {session.latency.firstMouthP95Ms ?? "--"}ms
        </div>
      )}
      {showControls && (
        <div style={{ position: "absolute", left: 16, bottom: 16, display: "flex", gap: 8 }}>
          <button
            onMouseDown={session.startListening}
            onMouseUp={session.stopListening}
            onTouchStart={session.startListening}
            onTouchEnd={session.stopListening}
            disabled={!persona || session.loading}
            style={{
              padding: "10px 14px",
              borderRadius: 999,
              border: "none",
              background: session.listening ? "#e23939" : "#3f7cc1",
              color: "#fff",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {session.listening ? "🎙 Listening…" : "Hold to Speak"}
          </button>
        </div>
      )}
    </div>
  );
}
