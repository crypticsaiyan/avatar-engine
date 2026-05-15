import type { CSSProperties } from "react";

export type PersonaConfig = {
  id: string;
  name: string;
  role?: string;
  specialty?: string;
  personality?: string;
  mood?: string;
  avatarUrl?: string | null;
  systemPrompt?: string;
  [key: string]: unknown;
};

export type ProviderConfig = {
  name?: "anthropic" | "openai" | "groq" | "openrouter" | string;
  model?: string;
};

export type VoiceConfig = {
  voice?: string;
  speed?: number;
};

export type SessionOptions = {
  max_history_turns?: number;
  prewarm?: boolean;
  debug_metrics?: boolean;
};

export type Turn = {
  role: "user" | "assistant";
  content: string;
};

export type MetricEvent = {
  type: "metrics";
  sessionId: string;
  turnCount: number;
  historyLength: number;
  firstMouthMovement?: {
    p50Ms?: number | null;
    p95Ms?: number | null;
    targetMs: number;
  };
  [key: string]: unknown;
};

export type ProxaAvatarProps = {
  persona?: PersonaConfig;
  personaId?: string;
  apiBase?: string;
  provider?: ProviderConfig;
  voice?: VoiceConfig;
  options?: SessionOptions;
  transport?: "websocket";
  enableBargeIn?: boolean;
  onTurn?: (turn: Turn) => void;
  onMetric?: (event: MetricEvent) => void;
  onStateChange?: (state: string) => void;
  onError?: (message: string) => void;
  showControls?: boolean;
  avatarQuality?: "low" | "medium" | "high";
  debugHud?: boolean;
  className?: string;
  style?: CSSProperties;
};

export type Latency = {
  /** Mic-release → final transcript arrived. Excludes user speaking time. */
  sttMs: number | null;
  /** text.send → first LLM token streamed back. */
  llmFirstTokenMs: number | null;
  /** Pure TTS provider time on the first chunk (Cartesia call → bytes). */
  ttsMs: number | null;
  /** text.send → first audio chunk emitted by the server (server-side measurement). */
  ttsFirstAudioMs: number | null;
  /** text.send → first audible audio in the browser. Hackathon <300ms target. */
  audioMs: number | null;
  /** Session p50 of `audioMs` across all turns in this session. */
  firstMouthP50Ms: number | null;
  /** Session p95 of `audioMs` across all turns in this session. */
  firstMouthP95Ms: number | null;
};

export type ProxaSession = {
  sessionInfo: unknown;
  connected: boolean;
  history: Turn[];
  streamingReply: string;
  loading: boolean;
  error: string | null;
  latency: Latency;
  avatarStatus: string;
  amplitude: number;
  visemeScheduleRef: { current: unknown };
  listening: boolean;
  interim: string;
  voiceSupported: boolean;
  sendMessage: (text: string) => void;
  sendAudioChunk: (audioBase64: string) => void;
  commitAudio: () => void;
  startListening: () => void;
  stopListening: () => void;
  abortPlayback: () => void;
  clearHistory: () => void;
};

export function ProxaAvatar(props: ProxaAvatarProps): JSX.Element;
export function useProxaSession(props?: ProxaAvatarProps): ProxaSession;
export function AvatarScene(props: {
  avatarUrl?: string | null;
  amplitude?: number;
  persona?: PersonaConfig | null;
  status?: string;
  visemeScheduleRef?: { current: unknown } | null;
  developerControls?: boolean;
}): JSX.Element;
