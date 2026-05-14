import { useEffect, useRef, useState, useCallback } from "react";

// Returns real-time amplitude [0,1] from an <audio> element via Web Audio API FFT.
export function useAudioAnalyser(audioRef) {
  const [amplitude, setAmplitude] = useState(0);
  const ctxRef = useRef(null);
  const analyserRef = useRef(null);
  const sourceRef = useRef(null);
  const rafRef = useRef(null);
  const dataRef = useRef(null);

  const connect = useCallback(() => {
    const audio = audioRef?.current;
    if (!audio || ctxRef.current) return;

    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.6;

    const source = ctx.createMediaElementSource(audio);
    source.connect(analyser);
    analyser.connect(ctx.destination);

    ctxRef.current = ctx;
    analyserRef.current = analyser;
    sourceRef.current = source;
    dataRef.current = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      analyser.getByteFrequencyData(dataRef.current);
      // RMS over lower half of bins (vocal range)
      const half = Math.floor(dataRef.current.length / 2);
      let sum = 0;
      for (let i = 0; i < half; i++) sum += dataRef.current[i] ** 2;
      const rms = Math.sqrt(sum / half) / 255;
      setAmplitude(rms);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [audioRef]);

  const disconnect = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    sourceRef.current?.disconnect();
    ctxRef.current?.close();
    ctxRef.current = null;
    analyserRef.current = null;
    sourceRef.current = null;
    setAmplitude(0);
  }, []);

  useEffect(() => {
    const audio = audioRef?.current;
    if (!audio) return;
    audio.addEventListener("play", connect);
    audio.addEventListener("ended", disconnect);
    audio.addEventListener("pause", disconnect);
    return () => {
      audio.removeEventListener("play", connect);
      audio.removeEventListener("ended", disconnect);
      audio.removeEventListener("pause", disconnect);
      disconnect();
    };
  }, [audioRef, connect, disconnect]);

  return amplitude;
}
