import { useEffect, useRef } from "react";

/**
 * Detect user speech during TTS playback to interrupt the avatar.
 *
 * Opens a dedicated mic stream while `active` is true, runs RAF FFT
 * polling, and fires `onBargeIn` once RMS energy stays above
 * `threshold` for at least `holdMs`. Designed to coexist with the
 * STT recorder — barge-in tears its stream down as soon as it fires
 * so the STT path can re-open the mic without contention.
 *
 * Echo cancellation is requested on the mic constraint, but for the
 * hackathon demo a headset is recommended to avoid the avatar's own
 * playback bleeding into the mic and self-triggering.
 */
export function useBargeIn({
  active,
  onBargeIn,
  threshold = 0.06,
  holdMs = 140,
}) {
  const cbRef = useRef(onBargeIn);
  cbRef.current = onBargeIn;

  const stateRef = useRef({
    ctx: null,
    stream: null,
    analyser: null,
    data: null,
    raf: null,
    aboveSince: 0,
    fired: false,
  });

  useEffect(() => {
    if (!active) return;
    let cancelled = false;

    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const AC = window.AudioContext || window.webkitAudioContext;
        const ctx = new AC();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.4;
        src.connect(analyser);
        const s = stateRef.current;
        s.ctx = ctx;
        s.stream = stream;
        s.analyser = analyser;
        s.data = new Uint8Array(analyser.frequencyBinCount);
        s.aboveSince = 0;
        s.fired = false;

        const loop = () => {
          const st = stateRef.current;
          if (!st.analyser || st.fired) return;
          st.analyser.getByteFrequencyData(st.data);
          // Focus on vocal-range bins (skip DC + sub-bass) to reduce room rumble triggers.
          const start = 2;
          const end = Math.min(st.data.length, 64);
          let sum = 0;
          for (let i = start; i < end; i++) sum += st.data[i] ** 2;
          const rms = Math.sqrt(sum / (end - start)) / 255;
          const now = performance.now();
          if (rms > threshold) {
            if (!st.aboveSince) st.aboveSince = now;
            if (now - st.aboveSince >= holdMs) {
              st.fired = true;
              st.aboveSince = 0;
              try { cbRef.current?.(); } catch {}
              return;
            }
          } else {
            st.aboveSince = 0;
          }
          st.raf = requestAnimationFrame(loop);
        };
        s.raf = requestAnimationFrame(loop);
      } catch {
        /* mic denied or unsupported; barge-in silently disabled */
      }
    }

    start();

    return () => {
      cancelled = true;
      const s = stateRef.current;
      if (s.raf) cancelAnimationFrame(s.raf);
      s.raf = null;
      s.analyser = null;
      s.data = null;
      s.aboveSince = 0;
      s.fired = false;
      if (s.ctx) {
        try { s.ctx.close(); } catch {}
        s.ctx = null;
      }
      if (s.stream) {
        s.stream.getTracks().forEach((t) => t.stop());
        s.stream = null;
      }
    };
  }, [active, threshold, holdMs]);
}
