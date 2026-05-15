/**
 * Minimal host-app integration example for Proxa Echo.
 *
 * Drop this into any React 18 app. The only prereqs are:
 *   - `@proxa/avatar` installed (built via `npm run build:lib` from frontend/)
 *   - peer deps: react, react-dom, three, @react-three/fiber, @react-three/drei
 *
 * What it shows:
 *   1. Persona selection from a static list (host app owns persona state).
 *   2. Drop-in <ProxaAvatar /> with mic, lip sync, barge-in, and HUD enabled.
 *   3. `onTurn` and `onMetric` callbacks wired to host-side analytics.
 *
 * For a custom UI, swap <ProxaAvatar /> for `useProxaSession()` + <AvatarScene />.
 * See docs/INTEGRATION_GUIDE.md §2.
 */

import { useState } from "react";
import { ProxaAvatar } from "@proxa/avatar";

const PERSONAS = [
  {
    id: "dr_chen",
    name: "Dr. Lisa Chen",
    role: "Interventional Cardiologist",
    voiceId: "62ae83ad-4f6a-430b-af41-a9bede9286ca",
    avatarUrl: "/avatars/dr_chen.glb",
    systemPrompt:
      "You are Dr. Lisa Chen, a skeptical interventional cardiologist. " +
      "Demand peer-reviewed evidence and cite trials by name. Respond in 2-4 short sentences.",
  },
  {
    id: "dr_morrison",
    name: "Dr. James Morrison",
    role: "Primary Care Physician",
    voiceId: "0ad65e7f-006c-47cf-bd31-52279d487913",
    avatarUrl: "/avatars/dr_morrison.glb",
    systemPrompt:
      "You are Dr. James Morrison, a busy GP seeing 30+ patients a day. Care about practical " +
      "prescribing: simple dosing, pill burden, coverage. Respond in 2-4 short sentences.",
  },
  {
    id: "dr_patel",
    name: "Dr. Raj Patel",
    role: "Medical Oncologist",
    voiceId: "4877b818-c7fe-4c89-b1cf-eadf8e23da72",
    avatarUrl: "/avatars/dr_patel.glb",
    systemPrompt:
      "You are Dr. Raj Patel, a medical oncologist. Be intellectually curious about mechanism " +
      "of action, resistance patterns, and patient selection. Respond in 2-4 short sentences.",
  },
  {
    id: "dr_williams",
    name: "Dr. Sarah Williams",
    role: "Orthopedic Surgeon",
    voiceId: "e07c00bc-4134-4eae-9ea4-1a55fb45746b",
    avatarUrl: "/avatars/dr_williams.glb",
    systemPrompt:
      "You are Dr. Sarah Williams, an orthopedic surgeon. Care about outcome data, surgical fit, " +
      "and recovery time. Respond in 2-4 short sentences.",
  },
];

export default function ProxaEchoHost({
  apiBase = process.env.NEXT_PUBLIC_PROXA_API || "http://localhost:8000",
}) {
  const [personaId, setPersonaId] = useState(PERSONAS[0].id);
  const [transcript, setTranscript] = useState([]);
  const [latency, setLatency] = useState(null);
  const persona = PERSONAS.find((p) => p.id === personaId);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "260px 1fr", gap: 24, padding: 24 }}>
      <aside>
        <h2>HCP Persona</h2>
        <ul style={{ listStyle: "none", padding: 0 }}>
          {PERSONAS.map((p) => (
            <li key={p.id}>
              <button
                onClick={() => setPersonaId(p.id)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: 12,
                  marginBottom: 8,
                  background: p.id === personaId ? "#2f5d72" : "#1e2836",
                  color: "white",
                  border: "none",
                  borderRadius: 8,
                  cursor: "pointer",
                }}
              >
                <strong>{p.name}</strong>
                <div style={{ fontSize: 12, opacity: 0.8 }}>{p.role}</div>
              </button>
            </li>
          ))}
        </ul>
        {latency && (
          <div style={{ marginTop: 24, fontSize: 12, fontFamily: "monospace" }}>
            <div>p50 first-mouth: {latency.p50Ms ?? "—"} ms</div>
            <div>p95 first-mouth: {latency.p95Ms ?? "—"} ms</div>
            <div>target: 300 ms</div>
          </div>
        )}
      </aside>

      <main style={{ display: "grid", gridTemplateRows: "1fr 200px", gap: 16 }}>
        <div style={{ background: "#0b0f17", borderRadius: 12, overflow: "hidden", height: 600 }}>
          <ProxaAvatar
            // Re-key on persona change so mic / WS re-init cleanly.
            key={persona.id}
            persona={persona}
            apiBase={apiBase}
            enableBargeIn
            debugHud
            onTurn={(turn) => {
              setTranscript((prev) => [...prev, turn]);
              // analytics.track("proxa.turn", turn);
            }}
            onMetric={(m) => {
              if (m.firstMouthMovement) setLatency(m.firstMouthMovement);
              // analytics.track("proxa.metric", m);
            }}
            onError={(message) => {
              console.error("[Proxa Echo host]", message);
            }}
          />
        </div>

        <div
          style={{
            background: "#11141c",
            color: "#dce8ef",
            borderRadius: 12,
            padding: 16,
            overflow: "auto",
            fontFamily: "monospace",
            fontSize: 13,
          }}
        >
          {transcript.length === 0 ? (
            <em style={{ opacity: 0.6 }}>Hold the mic and speak. Transcript appears here.</em>
          ) : (
            transcript.map((t, i) => (
              <div key={i} style={{ marginBottom: 8 }}>
                <strong style={{ color: t.role === "user" ? "#7fd1ff" : "#ffd17f" }}>
                  {t.role === "user" ? "REP" : persona.name.toUpperCase()}:
                </strong>{" "}
                {t.content}
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
