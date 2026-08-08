import { useState, useRef, useCallback, useEffect } from "react";
import { backendUrl, websocketUrl } from "./backendUrl";

// `engine` controls which STT path is used:
//   "webspeech" — browser Web Speech API (default, lowest latency on Chrome/Android)
//   "whisper"   — server-side Groq Whisper Large v3 (better accent accuracy, batch)
//   "deepgram"  — server-proxied Deepgram Nova-3 streaming (partials in ~120ms,
//                 best accent handling, no hallucinations)
// When the browser lacks Web Speech AND no other engine is selected, we
// automatically degrade to Whisper.
export function useVoiceInput({ onFinalTranscript, onInterimTranscript, engine = "webspeech" } = {}) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState(null);
  const [supported, setSupported] = useState(true);
  const [sttLatencyMs, setSttLatencyMs] = useState(null);
  const recogRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  // performance.now() at the user gesture that *started* the hold.
  // Used only as a fallback; per-stage latency is measured from `releasedAtRef`
  // (mic-release) so we don't include the speaking duration in STT/LLM/TTS.
  const startedAtRef = useRef(0);
  // performance.now() at the user gesture that *ended* the hold (mic-release).
  // STT latency = transcript-arrival - releasedAtRef. This is what the user
  // actually feels: "I let go of the button, how long until something happens?"
  const releasedAtRef = useRef(0);
  // performance.now() when the Web Speech final transcript arrived. Needed
  // because the final can land before mic-release is stamped; recog.onend then
  // resolves latency from this timestamp.
  const finalArrivedAtRef = useRef(0);
  // True once STT latency has been recorded for the current turn. Ensures only
  // the *first* post-release transcript counts, not every subsequent result.
  const sttMeasuredRef = useRef(false);
  // Deepgram streaming refs — kept here so stopListening can tear them down
  // even if the component re-renders mid-stream.
  const dgWsRef = useRef(null);
  const dgStreamRef = useRef(null);
  const dgCtxRef = useRef(null);
  const dgProcessorRef = useRef(null);
  const dgInterimRef = useRef("");
  // Accumulator for Deepgram finals that arrive mid-hold. Deepgram emits
  // `is_final` on every endpointed segment (300-800ms of silence) so a single
  // hold can produce 3+ finals. We concatenate them here and only fire
  // onFinalTranscript when the user releases the mic, so the LLM sees the
  // whole utterance as one turn.
  const dgAccumRef = useRef("");

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSupported(false);
      return;
    }

    const recog = new SpeechRecognition();
    recog.continuous = false;
    recog.interimResults = true;
    // Use the browser locale (e.g. en-IN, en-GB) so accent models match.
    // Falls back to en-US if the navigator reports a non-English language.
    const navLang = (typeof navigator !== "undefined" && navigator.language) || "en-US";
    recog.lang = navLang.startsWith("en") ? navLang : "en-US";
    recog.maxAlternatives = 3;

    recog.onresult = (event) => {
      let interimText = "";
      let finalText = "";
      for (const result of event.results) {
        if (result.isFinal) {
          finalText += result[0].transcript;
        } else {
          interimText += result[0].transcript;
        }
      }
      // STT latency = first transcript (interim or final) that arrives after
      // mic-release. Measuring the first token instead of waiting for the final
      // gives a number on far more turns and reflects how fast text starts
      // appearing. Only the first result per turn counts (sttMeasuredRef).
      const arrived = performance.now();
      if (
        (interimText || finalText) &&
        releasedAtRef.current &&
        !sttMeasuredRef.current
      ) {
        sttMeasuredRef.current = true;
        setSttLatencyMs(Math.round(arrived - releasedAtRef.current));
      } else if ((interimText || finalText) && !releasedAtRef.current) {
        // Arrived before release was stamped; remember it so onend can resolve.
        finalArrivedAtRef.current = arrived;
      }
      if (interimText) {
        setInterim(interimText);
        onInterimTranscript?.(interimText);
      }
      if (finalText) {
        setInterim("");
        onFinalTranscript?.(finalText.trim());
      }
    };

    recog.onerror = (event) => {
      if (event.error !== "aborted") setError(event.error);
      setListening(false);
    };

    recog.onend = () => {
      setListening(false);
      setInterim("");
      // If the first transcript arrived before mic-release was stamped, the
      // onresult handler couldn't compute latency. Resolve it here now that
      // releasedAtRef is set. Clamp at 0: text that arrived while the mic was
      // still open is effectively zero post-release latency.
      if (
        releasedAtRef.current &&
        finalArrivedAtRef.current &&
        !sttMeasuredRef.current
      ) {
        sttMeasuredRef.current = true;
        setSttLatencyMs(
          Math.max(0, Math.round(finalArrivedAtRef.current - releasedAtRef.current))
        );
        finalArrivedAtRef.current = 0;
      }
    };

    recogRef.current = recog;
  }, [onFinalTranscript, onInterimTranscript]);

  const startRecorderFallback = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 48000,
          // Echo cancel keeps avatar TTS output from leaking into mic on the
          // next turn (critical when not using a headset).
          echoCancellation: true,
          noiseSuppression: true,
          // AGC was making accuracy worse over a session: the browser would
          // ramp gain on silence between words, then clip on the next syllable.
          // Whisper handles raw level fine on its own.
          autoGainControl: false,
        },
      });
      // Higher bitrate + opus codec gives Whisper a much cleaner signal,
      // which dramatically reduces cross-language hallucinations on accents.
      let recorder;
      try {
        recorder = new MediaRecorder(stream, {
          mimeType: "audio/webm;codecs=opus",
          audioBitsPerSecond: 128000,
        });
      } catch {
        recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      }
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        setListening(false);
        try {
          const blob = new Blob(chunksRef.current, { type: "audio/webm" });
          // Skip silence/click-through: <0.3s of audio is almost certainly
          // empty and triggers Whisper's "Thank you." hallucination.
          if (blob.size < 6000) {
            setSttLatencyMs(Math.round(performance.now() - releasedAtRef.current));
            return;
          }
          const form = new FormData();
          form.append("audio", blob, "speech.webm");
          const res = await fetch(`${backendUrl()}/transcribe`, {
            method: "POST",
            body: form,
          });
          if (!res.ok) throw new Error(`Transcription HTTP ${res.status}`);
          const data = await res.json();
          // Whisper is batch: this is the round-trip from mic-release to text.
          setSttLatencyMs(Math.round(performance.now() - releasedAtRef.current));
          // Backend returns {text:"", rejected:"hallucination"} for known
          // YouTube boilerplate; treat that as silence too.
          const cleaned = (data.text || "").trim();
          if (cleaned && !data.rejected) onFinalTranscript?.(cleaned);
        } catch (err) {
          setError(err.message);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setListening(true);
    } catch (err) {
      setError(err.message);
      setListening(false);
    }
  }, [onFinalTranscript]);

  // Deepgram Nova-3 — streams 16 kHz mono PCM to the backend proxy, gets
  // partial + final transcript events back. Lowest latency, best accent
  // handling, no Whisper "Thank you." hallucinations.
  const startDeepgramStream = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
      });
      dgStreamRef.current = stream;

      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      dgCtxRef.current = ctx;
      const srcSampleRate = ctx.sampleRate;
      const targetSampleRate = 16000;
      const downsampleRatio = srcSampleRate / targetSampleRate;

      // Open backend WS first so we don't drop early audio samples.
      const ws = new WebSocket(websocketUrl(undefined, "/v1/stt/stream"));
      ws.binaryType = "arraybuffer";
      dgWsRef.current = ws;
      dgInterimRef.current = "";

      ws.onmessage = (ev) => {
        let evt;
        try { evt = JSON.parse(ev.data); } catch { return; }
        if (evt.type === "stt.partial") {
          dgInterimRef.current = evt.text || "";
          // Show accumulated finals + current partial so the UI feels continuous.
          const live = (dgAccumRef.current + " " + (evt.text || "")).trim();
          setInterim(live);
          onInterimTranscript?.(live);
        } else if (evt.type === "stt.final") {
          // Append, but do NOT commit yet — wait for the user to release mic.
          const segment = (evt.text || "").trim();
          if (segment) {
            dgAccumRef.current = (dgAccumRef.current + " " + segment).trim();
          }
          dgInterimRef.current = "";
          setInterim(dgAccumRef.current);
        } else if (evt.type === "stt.error") {
          setError(evt.message || "Deepgram error");
        }
      };
      ws.onerror = () => setError("Deepgram WS error");
      ws.onclose = () => { setListening(false); };

      // Wait for WS open before forwarding audio.
      await new Promise((resolve, reject) => {
        ws.addEventListener("open", resolve, { once: true });
        ws.addEventListener("error", () => reject(new Error("WS open failed")), { once: true });
      });

      const source = ctx.createMediaStreamSource(stream);
      // ScriptProcessor is deprecated but ubiquitous; AudioWorklet would
      // require shipping a separate worklet module which is overkill here.
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      dgProcessorRef.current = processor;
      processor.onaudioprocess = (e) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        const input = e.inputBuffer.getChannelData(0);
        // Linear-interpolated downsample from ctx.sampleRate to 16 kHz, then
        // float32 → int16 LE. Deepgram accepts encoding=linear16, sample_rate=16000.
        const outLen = Math.floor(input.length / downsampleRatio);
        const out = new Int16Array(outLen);
        for (let i = 0; i < outLen; i++) {
          const idx = i * downsampleRatio;
          const i0 = Math.floor(idx);
          const i1 = Math.min(i0 + 1, input.length - 1);
          const frac = idx - i0;
          const sample = input[i0] * (1 - frac) + input[i1] * frac;
          const clamped = Math.max(-1, Math.min(1, sample));
          out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
        }
        ws.send(out.buffer);
      };
      source.connect(processor);
      // Some browsers (Safari) won't fire onaudioprocess unless the processor
      // is connected to destination. We route through a muted gain node to
      // keep the user from hearing themselves.
      const muteGain = ctx.createGain();
      muteGain.gain.value = 0;
      processor.connect(muteGain);
      muteGain.connect(ctx.destination);

      setListening(true);
    } catch (err) {
      setError(err.message);
      setListening(false);
    }
  }, [onFinalTranscript, onInterimTranscript]);

  const stopDeepgramStream = useCallback(() => {
    // Tell Deepgram to flush any in-flight transcript before closing.
    try { dgWsRef.current?.send(JSON.stringify({ type: "stop" })); } catch {}
    try { dgProcessorRef.current?.disconnect(); } catch {}
    try { dgStreamRef.current?.getTracks().forEach((t) => t.stop()); } catch {}
    try { dgCtxRef.current?.close(); } catch {}

    // Wait a beat for the post-stop final to arrive, then commit accumulated
    // text as one transcript and tear the WS down.
    const flushAfter = 700;
    setTimeout(() => {
      try { dgWsRef.current?.close(); } catch {}
      const accumulated = (dgAccumRef.current + " " + (dgInterimRef.current || "")).trim();
      dgAccumRef.current = "";
      dgInterimRef.current = "";
      setInterim("");
      if (accumulated) {
        // Mic-release → final transcript landed in the accumulator. This
        // excludes the user's speaking time (which ran from press to release).
        setSttLatencyMs(Math.round(performance.now() - releasedAtRef.current));
        onFinalTranscript?.(accumulated);
      }
    }, flushAfter);

    dgProcessorRef.current = null;
    dgStreamRef.current = null;
    dgCtxRef.current = null;
    setListening(false);
  }, [onFinalTranscript]);

  // Whisper is forced when the user explicitly opts in OR when neither Web
  // Speech nor Deepgram is in use.
  const useDeepgram = engine === "deepgram";
  const useWhisper = !useDeepgram && (engine === "whisper" || !recogRef.current);

  const startListening = useCallback(() => {
    if (listening) return;
    setError(null);
    setSttLatencyMs(null);
    startedAtRef.current = performance.now();
    releasedAtRef.current = 0; // re-stamped on stopListening
    finalArrivedAtRef.current = 0;
    sttMeasuredRef.current = false;
    if (useDeepgram) {
      startDeepgramStream();
      return;
    }
    if (useWhisper) {
      startRecorderFallback();
      return;
    }
    recogRef.current.start();
    setListening(true);
  }, [listening, startRecorderFallback, startDeepgramStream, useDeepgram, useWhisper]);

  const stopListening = useCallback(() => {
    if (!listening) return;
    // Stamp mic-release. STT latency is measured from this point, not from
    // mic-press, because including speaking time in "STT" is misleading —
    // the user perceives latency as "I let go, how long until response?".
    releasedAtRef.current = performance.now();
    if (useDeepgram) {
      stopDeepgramStream();
      return;
    }
    if (useWhisper) {
      if (mediaRecorderRef.current?.state === "recording") {
        mediaRecorderRef.current.stop();
      }
      return;
    }
    recogRef.current?.stop();
  }, [listening, stopDeepgramStream, useDeepgram, useWhisper]);

  const resetSttLatency = useCallback(() => setSttLatencyMs(null), []);

  return {
    listening,
    interim,
    error,
    supported,
    sttLatencyMs,
    startListening,
    stopListening,
    resetSttLatency,
  };
}
