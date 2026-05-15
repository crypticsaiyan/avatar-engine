import { useCallback, useEffect, useRef, useState } from "react";
import { backendUrl, websocketUrl } from "./backendUrl";

function base64ToBlob(b64, mime = "audio/wav") {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function emptyLatency() {
  return {
    sttMs: null,
    llmFirstTokenMs: null,
    ttsFirstAudioMs: null,
    audioStartMs: null,
    firstMouthP50Ms: null,
    firstMouthP95Ms: null,
  };
}

export function useRealtimeSession({
  persona,
  personaId,
  apiBase,
  provider,
  voice,
  options,
  onTurn,
  onMetric,
  onStateChange,
  onError,
} = {}) {
  const [sessionInfo, setSessionInfo] = useState(null);
  const [connected, setConnected] = useState(false);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [streamingReply, setStreamingReply] = useState("");
  const [avatarStatus, setAvatarStatus] = useState("idle");
  const [amplitude, setAmplitude] = useState(0);
  const [latency, setLatency] = useState(emptyLatency);

  const wsRef = useRef(null);
  // Array of { visemes, audioStartedAt (performance.now ms), durationMs }.
  // Kept as an array so multiple chunks queued for one turn all have their own
  // time window — the render loop picks whichever entry is currently active.
  const visemeScheduleRef = useRef([]);
  const activeTurnRef = useRef(null);
  // Gapless Web Audio pipeline: decode each chunk to an AudioBuffer and
  // schedule it on the AudioContext clock so consecutive sentences play
  // without the gap that separate <audio> elements introduce.
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const analyserBufRef = useRef(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef(new Set());
  const ampRafRef = useRef(0);
  const speakingTimersRef = useRef([]); // pending setTimeout ids

  const setStatus = useCallback((status) => {
    setAvatarStatus(status);
    onStateChange?.(status);
  }, [onStateChange]);

  const ensureAnalyser = useCallback(() => {
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtxRef.current = new Ctx();
      const analyser = audioCtxRef.current.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.4;
      analyser.connect(audioCtxRef.current.destination);
      analyserRef.current = analyser;
      analyserBufRef.current = new Uint8Array(analyser.fftSize);
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const startAmpLoop = useCallback(() => {
    if (ampRafRef.current) return;
    const buf = analyserBufRef.current;
    const tick = () => {
      const analyser = analyserRef.current;
      if (!analyser || activeSourcesRef.current.size === 0) {
        ampRafRef.current = 0;
        setAmplitude(0);
        return;
      }
      analyser.getByteTimeDomainData(buf);
      let sumSq = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / buf.length);
      setAmplitude(Math.min(1, rms * 4.0));
      ampRafRef.current = requestAnimationFrame(tick);
    };
    ampRafRef.current = requestAnimationFrame(tick);
  }, []);

  const enqueueAudio = useCallback(async (evt) => {
    try {
      const ctx = ensureAnalyser();
      if (!ctx) return;
      const blob = base64ToBlob(evt.audio_b64, evt.mime || "audio/wav");
      const arrayBuf = await blob.arrayBuffer();
      const audioBuf = await ctx.decodeAudioData(arrayBuf);
      if (audioBuf.duration < 0.01) return; // skip near-empty chunks

      const source = ctx.createBufferSource();
      source.buffer = audioBuf;
      source.connect(analyserRef.current);

      // Gapless scheduling: each chunk starts immediately after the previous.
      const now = ctx.currentTime;
      const startTime = Math.max(now + 0.02, nextStartTimeRef.current);
      source.start(startTime);
      nextStartTimeRef.current = startTime + audioBuf.duration;
      activeSourcesRef.current.add(source);

      // Push a schedule entry for this chunk immediately (before the timeout
      // fires) so the render loop can check elapsedSec < 0 and skip it until
      // audio actually starts — eliminates lips-before-audio.
      const msUntilStart = Math.max(0, (startTime - now) * 1000);
      const startedAtPerf = performance.now() + msUntilStart;
      if (!Array.isArray(visemeScheduleRef.current)) visemeScheduleRef.current = [];
      visemeScheduleRef.current.push({
        visemes: evt.visemes?.length ? evt.visemes : [],
        audioStartedAt: startedAtPerf,
        durationMs: audioBuf.duration * 1000,
      });

      const chunkReceivedAt = performance.now();
      const t1 = setTimeout(() => {
        setStatus("speaking");
        // Measure from when transcript arrived (approximated via ttsFirstAudioMs
        // server timestamp) plus the browser-side scheduling delay.
        setLatency((prev) => {
          if (prev.audioStartMs) return prev;
          const serverToFirstAudio = evt.ttsFirstAudioMs || 0;
          const browserDelay = Math.round(performance.now() - chunkReceivedAt);
          return { ...prev, audioStartMs: serverToFirstAudio + browserDelay };
        });
        startAmpLoop();
      }, msUntilStart);
      speakingTimersRef.current.push(t1);

      source.onended = () => {
        activeSourcesRef.current.delete(source);
        // Prune schedule entries that have fully played (200ms grace).
        if (Array.isArray(visemeScheduleRef.current)) {
          const now2 = performance.now();
          visemeScheduleRef.current = visemeScheduleRef.current.filter(
            (s) => now2 < s.audioStartedAt + s.durationMs + 200,
          );
        }
        if (activeSourcesRef.current.size === 0) {
          setAmplitude(0);
          if (!activeTurnRef.current) {
            // Turn complete + all audio done → idle.
            visemeScheduleRef.current = [];
            nextStartTimeRef.current = 0;
            setStatus("idle");
          } else {
            // Turn still active — more TTS chunks are on the way.
            // Show "thinking" so the avatar doesn't mouth-flap with no audio.
            setStatus("thinking");
          }
        }
      };
    } catch (err) {
      console.error("[realtime] audio decode/schedule failed:", err);
    }
  }, [ensureAnalyser, setStatus, startAmpLoop]);

  // Call from any user-gesture handler before the avatar ever plays audio.
  // iOS Safari refuses to start an AudioContext outside a gesture.
  const primeAudio = useCallback(() => {
    try { ensureAnalyser(); } catch (err) { console.warn("[realtime] primeAudio:", err); }
  }, [ensureAnalyser]);

  const abortPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try { src.onended = null; src.stop(); } catch {}
    }
    activeSourcesRef.current.clear();
    for (const id of speakingTimersRef.current) clearTimeout(id);
    speakingTimersRef.current = [];
    nextStartTimeRef.current = 0;
    wsRef.current?.send(JSON.stringify({ type: "turn.cancel" }));
    visemeScheduleRef.current = [];
    setAmplitude(0);
    setStatus("listening");
  }, [setStatus]);

  useEffect(() => {
    if (!persona && !personaId) return;
    let cancelled = false;
    let ws = null;

    async function connect() {
      setError(null);
      setConnected(false);
      setSessionInfo(null);
      setLatency(emptyLatency());
      setLoading(false);
      setStreamingReply("");
      setStatus("idle");
      const res = await fetch(`${backendUrl(apiBase)}/v1/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          persona_id: personaId || persona?.id,
          persona,
          provider,
          voice,
          options,
        }),
      });
      if (!res.ok) throw new Error(`Session create failed: HTTP ${res.status}`);
      const info = await res.json();
      if (cancelled) return;
      setSessionInfo(info);
      ws = new WebSocket(websocketUrl(apiBase, info.websocket_url));
      wsRef.current = ws;

      ws.onopen = () => { if (!cancelled) setConnected(true); };
      ws.onclose = () => { if (!cancelled) setConnected(false); };
      ws.onerror = () => {
        const message = "Realtime websocket failed";
        setError(message);
        onError?.(message);
      };
      ws.onmessage = (message) => {
        const evt = JSON.parse(message.data);
        if (evt.type === "session.ready") {
          setSessionInfo(evt);
        } else if (evt.type === "transcript.final") {
          activeTurnRef.current = evt.turnId;
          setLoading(true);
          setStreamingReply("");
          setLatency(emptyLatency());
          setHistory((prev) => [...prev, { role: "user", content: evt.text }]);
          onTurn?.({ role: "user", content: evt.text });
        } else if (evt.type === "llm.delta") {
          setStreamingReply((prev) => prev + evt.text);
          setLatency((prev) => prev.llmFirstTokenMs ? prev : { ...prev, llmFirstTokenMs: evt.llmFirstTokenMs || null });
        } else if (evt.type === "viseme.batch") {
          // Legacy event — current backend inlines visemes in tts.audio.chunk.
        } else if (evt.type === "tts.audio.chunk") {
          setLatency((prev) => ({
            ...prev,
            ttsFirstAudioMs: prev.ttsFirstAudioMs || evt.ttsFirstAudioMs || evt.generationMs || null,
            audioStartMs: prev.audioStartMs || null,
          }));
          enqueueAudio(evt);
        } else if (evt.type === "avatar.state") {
          // Local audio scheduling owns "speaking" and "idle" while sources are active.
          // Ignore server state changes that would override a playing chunk's status.
          if (evt.state === "speaking") return;
          if (activeSourcesRef.current.size > 0) return;
          setStatus(evt.state || "idle");
        } else if (evt.type === "turn.complete") {
          setHistory((prev) => [...prev, { role: "assistant", content: evt.text }]);
          onTurn?.({ role: "assistant", content: evt.text });
          setStreamingReply("");
          setLoading(false);
          activeTurnRef.current = null;
          // If all audio already finished playing, go idle immediately.
          if (activeSourcesRef.current.size === 0) {
            visemeScheduleRef.current = [];
            setAmplitude(0);
            nextStartTimeRef.current = 0;
            setStatus("idle");
          }
        } else if (evt.type === "turn.cancelled") {
          setStreamingReply("");
          setLoading(false);
          activeTurnRef.current = null;
        } else if (evt.type === "metrics") {
          const first = evt.firstMouthMovement || {};
          setLatency((prev) => ({
            ...prev,
            firstMouthP50Ms: first.p50Ms,
            firstMouthP95Ms: first.p95Ms,
          }));
          onMetric?.(evt);
        } else if (evt.type === "error") {
          setError(evt.message);
          setLoading(false);
          onError?.(evt.message);
        }
      };
    }

    connect().catch((err) => {
      if (!cancelled) {
        setError(err.message);
        onError?.(err.message);
      }
    });

    return () => {
      cancelled = true;
      if (ws) ws.close();
      if (wsRef.current === ws) wsRef.current = null;
      for (const src of activeSourcesRef.current) {
        try { src.onended = null; src.stop(); } catch {}
      }
      activeSourcesRef.current.clear();
      for (const id of speakingTimersRef.current) clearTimeout(id);
      speakingTimersRef.current = [];
      nextStartTimeRef.current = 0;
    };
  }, [apiBase, enqueueAudio, onError, onMetric, onStateChange, onTurn, options, persona, personaId, provider, setStatus, voice]);

  const sendMessage = useCallback((text) => {
    const trimmed = text?.trim();
    if (!trimmed || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    setLoading(true);
    setStatus("thinking");
    wsRef.current.send(JSON.stringify({ type: "text.send", text: trimmed }));
  }, [setStatus]);

  const sendAudioChunk = useCallback((audio_b64) => {
    if (!audio_b64 || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: "input_audio.append", audio_b64 }));
  }, []);

  const commitAudio = useCallback(() => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: "input_audio.commit" }));
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    setStreamingReply("");
    setLatency(emptyLatency());
  }, []);

  return {
    sessionInfo,
    connected,
    history,
    loading,
    error,
    streamingReply,
    avatarStatus,
    amplitude,
    latency,
    visemeScheduleRef,
    sendMessage,
    sendAudioChunk,
    commitAudio,
    abortPlayback,
    clearHistory,
    primeAudio,
  };
}
