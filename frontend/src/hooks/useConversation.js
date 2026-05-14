import { useState, useCallback, useRef } from "react";
import { backendUrl } from "./backendUrl";

function buildAudioCtx() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  analyser.smoothingTimeConstant = 0.6;
  analyser.connect(ctx.destination);
  return { ctx, analyser, data: new Uint8Array(analyser.frequencyBinCount) };
}

function base64ToBlob(b64, mime = "audio/wav") {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export function useConversation() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [streamingReply, setStreamingReply] = useState("");
  const [amplitude, setAmplitude] = useState(0);
  const [avatarStatus, setAvatarStatus] = useState("idle");
  const [latency, setLatency] = useState({
    sttMs: null,
    llmFirstTokenMs: null,
    ttsFirstAudioMs: null,
    audioStartMs: null,
  });

  const queueRef = useRef([]);              // pending { url, visemes, durationMs }
  const isPlayingRef = useRef(false);
  const webAudioRef = useRef(null);
  const rafRef = useRef(null);
  const turnStartRef = useRef(0);
  const firstTtsRef = useRef(false);
  const currentAudioRef = useRef(null);
  const visemeScheduleRef = useRef(null);   // { visemes: [{viseme,t_start,t_end}], audioStartedAt }

  const startTick = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    const loop = () => {
      const wa = webAudioRef.current;
      if (!wa) return;
      wa.analyser.getByteFrequencyData(wa.data);
      const half = Math.floor(wa.data.length / 2);
      let sum = 0;
      for (let i = 0; i < half; i++) sum += wa.data[i] ** 2;
      setAmplitude(Math.sqrt(sum / half) / 255);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  }, []);

  const stopTick = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    setAmplitude(0);
  }, []);

  const playNext = useCallback(() => {
    if (queueRef.current.length === 0) {
      isPlayingRef.current = false;
      currentAudioRef.current = null;
      visemeScheduleRef.current = null;
      stopTick();
      setAvatarStatus("idle");
      return;
    }
    isPlayingRef.current = true;
    const item = queueRef.current.shift();
    const { url, visemes, durationMs } = item;
    const audio = new Audio(url);
    currentAudioRef.current = audio;
    let advanced = false;
    const advance = (tag) => {
      if (advanced) return;
      advanced = true;
      console.log(`[audio] ${tag} dur=${durationMs}ms qlen=${queueRef.current.length}`);
      setAmplitude(0);
      URL.revokeObjectURL(url);
      playNext();
    };

    audio.onplay = () => {
      console.log(`[audio] play dur=${durationMs}ms qlen=${queueRef.current.length}`);
      setAvatarStatus("speaking");
      visemeScheduleRef.current = {
        visemes: visemes || [],
        audioStartedAt: performance.now(),
        durationMs: durationMs || 0,
      };
      if (!latency.audioStartMs && turnStartRef.current) {
        setLatency((prev) => ({
          ...prev,
          audioStartMs: Math.round(performance.now() - turnStartRef.current),
        }));
      }
      setAmplitude(0.5);
    };
    audio.onended = () => advance("ended");
    audio.onerror = (e) => { console.warn("[audio] error", e); advance("error"); };
    audio.onpause = () => {
      // Only treat as end if audio finished or was aborted; ignore mid-buffer pauses.
      if (audio.currentTime >= audio.duration - 0.05 || audio.ended) advance("pause-ended");
    };

    audio.play().catch((err) => {
      console.warn("[audio] play() rejected", err);
      advance("play-rejected");
    });
  }, [latency.audioStartMs, stopTick]);

  const enqueueSentence = useCallback(
    async (sentence) => {
      if (!sentence.trim()) return;
      try {
        const ttsStart = performance.now();
        const res = await fetch(`${backendUrl()}/tts/with-visemes`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: sentence }),
        });
        if (!res.ok) return;
        const payload = await res.json();
        if (!firstTtsRef.current) {
          firstTtsRef.current = true;
          setLatency((prev) => ({
            ...prev,
            ttsFirstAudioMs: Math.round(performance.now() - ttsStart),
          }));
        }
        const blob = base64ToBlob(payload.audio_b64, "audio/wav");
        const url = URL.createObjectURL(blob);
        queueRef.current.push({
          url,
          visemes: payload.visemes || [],
          durationMs: payload.duration_ms || 0,
        });
        if (!isPlayingRef.current) playNext();
      } catch {}
    },
    [playNext]
  );

  const abortPlayback = useCallback(() => {
    const a = currentAudioRef.current;
    if (a) {
      try { a.pause(); } catch {}
      try { a._src?.disconnect(); } catch {}
    }
    currentAudioRef.current = null;
    queueRef.current = [];
    isPlayingRef.current = false;
    visemeScheduleRef.current = null;
    stopTick();
    setAvatarStatus("listening");
  }, [stopTick]);

  const sendMessage = useCallback(
    async (transcript, persona) => {
      if (!transcript.trim()) return;

      const userMessage = { role: "user", content: transcript };
      const nextHistory = [...history, userMessage];
      turnStartRef.current = performance.now();
      firstTtsRef.current = false;
      setHistory(nextHistory);
      setLoading(true);
      setAvatarStatus("thinking");
      setError(null);
      setStreamingReply("");
      setLatency({
        sttMs: null,
        llmFirstTokenMs: null,
        ttsFirstAudioMs: null,
        audioStartMs: null,
      });
      queueRef.current = [];
      isPlayingRef.current = false;
      visemeScheduleRef.current = null;

      try {
        const res = await fetch(`${backendUrl()}/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: nextHistory, persona }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let fullReply = "";
        let lineBuffer = "";
        let sawFirstToken = false;
        let streamError = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          lineBuffer += decoder.decode(value, { stream: true });
          const parts = lineBuffer.split("\n");
          lineBuffer = parts.pop();

          for (const line of parts) {
            if (!line.startsWith("data: ")) continue;
            const raw = line.slice(6).trim();
            if (raw === "[DONE]") continue;
            try {
              const evt = JSON.parse(raw);
              if (evt.type === "delta") {
                if (!sawFirstToken) {
                  sawFirstToken = true;
                  setLatency((prev) => ({
                    ...prev,
                    llmFirstTokenMs: Math.round(performance.now() - turnStartRef.current),
                  }));
                }
                fullReply += evt.text;
                setStreamingReply(fullReply);
              } else if (evt.type === "sentence") {
                enqueueSentence(evt.text);
              } else if (evt.type === "error") {
                streamError = evt.message;
              }
            } catch {}
          }
          if (streamError) throw new Error(streamError);
        }

        setHistory((prev) => [
          ...prev,
          { role: "assistant", content: fullReply },
        ]);
        setStreamingReply("");
      } catch (err) {
        setError(err.message);
        setAvatarStatus("idle");
      } finally {
        setLoading(false);
        if (!isPlayingRef.current && queueRef.current.length === 0) {
          setAvatarStatus("idle");
        }
      }
    },
    [history, enqueueSentence]
  );

  const clearHistory = useCallback(() => {
    setHistory([]);
    setError(null);
    queueRef.current = [];
    isPlayingRef.current = false;
    visemeScheduleRef.current = null;
    setAvatarStatus("idle");
    setLatency({
      sttMs: null,
      llmFirstTokenMs: null,
      ttsFirstAudioMs: null,
      audioStartMs: null,
    });
    stopTick();
  }, [stopTick]);

  return {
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
  };
}
