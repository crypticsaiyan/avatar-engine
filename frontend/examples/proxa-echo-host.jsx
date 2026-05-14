import { ProxaAvatar } from "@proxa/avatar";

const cardiologyPersona = {
  id: "dr_chen",
  name: "Dr. Lisa Chen",
  role: "Cardiologist",
  specialty: "Interventional Cardiology",
  mood: "Skeptical and pressed for time",
  avatarUrl: "/avatars/dr_chen.glb",
  systemPrompt:
    "You are Dr. Lisa Chen, a skeptical interventional cardiologist. Stay in character, ask for trial evidence, and push back on vague claims.",
};

export function ProxaEchoConversationPanel() {
  return (
    <section style={{ width: "100%", height: 640 }}>
      <ProxaAvatar
        persona={cardiologyPersona}
        apiBase="https://avatar-api.proxa.example"
        provider={{ name: "anthropic", model: "claude-sonnet-4-20250514" }}
        voice={{ voice: "af_heart", speed: 1 }}
        options={{ max_history_turns: 20, prewarm: true, debug_metrics: true }}
        enableBargeIn
        debugHud
        onTurn={(turn) => console.log("turn", turn)}
        onMetric={(metric) => console.log("latency", metric.firstMouthMovement)}
        onError={(message) => console.error("avatar error", message)}
      />
    </section>
  );
}
