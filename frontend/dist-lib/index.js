import { jsxs as x, jsx as r } from "react/jsx-runtime";
import { Suspense as me, useState as U, useEffect as J, Component as he, useRef as A, useCallback as z } from "react";
import { Canvas as pe, useFrame as X } from "@react-three/fiber";
import { Environment as ge, OrbitControls as ye, useGLTF as ve } from "@react-three/drei";
const K = [
  "viseme_aa",
  "viseme_E",
  "viseme_I",
  "viseme_O",
  "viseme_U",
  "viseme_PP",
  "viseme_FF",
  "viseme_TH",
  "viseme_DD",
  "viseme_kk",
  "viseme_CH",
  "viseme_SS",
  "viseme_nn",
  "viseme_RR",
  "viseme_sil"
], ne = {
  dr_chen: {
    skin: "#d8a47f",
    hair: "#171a20",
    coat: "#2f5d72",
    shirt: "#dce8ef",
    glasses: !0,
    hairScale: [1.05, 0.5, 0.86],
    expression: "skeptical"
  },
  dr_morrison: {
    skin: "#e3b88e",
    hair: "#6e5a48",
    coat: "#4d6570",
    shirt: "#d8e3df",
    glasses: !1,
    hairScale: [0.92, 0.42, 0.82],
    expression: "busy"
  },
  dr_patel: {
    skin: "#b87957",
    hair: "#1d1716",
    coat: "#34516c",
    shirt: "#e5ded2",
    glasses: !0,
    hairScale: [0.88, 0.48, 0.78],
    expression: "engaged"
  },
  default: {
    skin: "#d8a47f",
    hair: "#222833",
    coat: "#2f5d72",
    shirt: "#dce8ef",
    glasses: !1,
    hairScale: [1.03, 0.55, 0.86],
    expression: "neutral"
  }
};
function Se(e) {
  const [t, n] = U(null);
  return J(() => {
    if (!e) {
      n(null);
      return;
    }
    let i = !1;
    async function a() {
      try {
        const o = await fetch(e, { method: "GET", cache: "force-cache" }), f = o.headers.get("content-type") || "", y = f.includes("model/gltf-binary") || f.includes("application/octet-stream");
        i || n(o.ok && y ? e : null);
      } catch {
        i || n(null);
      }
    }
    return a(), () => {
      i = !0;
    };
  }, [e]), t;
}
function se(e) {
  return ne[e == null ? void 0 : e.id] || ne.default;
}
function re(e, t) {
  return e === "listening" ? "engaged" : e === "thinking" ? "thinking" : e === "positive" ? "positive" : e === "speaking" ? se(t).expression : "neutral";
}
function be(e) {
  const t = e == null ? void 0 : e.current;
  if (!t || !t.visemes || t.visemes.length === 0) return null;
  const n = (performance.now() - t.audioStartedAt) / 1e3;
  if (n < 0) return null;
  for (let i = 0; i < t.visemes.length; i++) {
    const a = t.visemes[i];
    if (n >= a.t_start && n < a.t_end)
      return `viseme_${a.viseme}`;
  }
  return null;
}
const Me = {
  aa: 1,
  E: 0.65,
  I: 0.45,
  O: 0.9,
  U: 0.55,
  PP: 0.05,
  FF: 0.18,
  TH: 0.3,
  DD: 0.35,
  kk: 0.3,
  CH: 0.25,
  SS: 0.2,
  nn: 0.35,
  RR: 0.4,
  sil: 0.05
};
function ie(e) {
  const t = e == null ? void 0 : e.current;
  if (!t || !t.visemes || t.visemes.length === 0) return null;
  const n = (performance.now() - t.audioStartedAt) / 1e3;
  if (n < 0) return null;
  for (let i = 0; i < t.visemes.length; i++) {
    const a = t.visemes[i];
    if (n >= a.t_start && n < a.t_end)
      return Me[a.viseme] ?? 0.4;
  }
  return null;
}
function ke(e) {
  return e.userData.restTransform || (e.userData.restTransform = {
    px: e.position.x,
    py: e.position.y,
    pz: e.position.z,
    rx: e.rotation.x,
    ry: e.rotation.y,
    rz: e.rotation.z,
    sx: e.scale.x,
    sy: e.scale.y,
    sz: e.scale.z
  }), e.userData.restTransform;
}
function we(e, t, n, i, a) {
  const o = (e.name || "").toLowerCase();
  if (!/(jaw|lip|mouth|eyelid|eyebrow|eyeball|head neck|root head)/.test(o)) return;
  const f = ke(e), y = Math.max(0, Math.min(1, t || 0)), d = i === "skeptical", p = i === "engaged" || i === "positive";
  if (o.includes("jaw"))
    e.rotation.x = f.rx + y * 0.28, e.position.y = f.py - y * 6e-3;
  else if (o.includes("lip lower"))
    e.position.y = f.py - y * 0.018, e.position.z = f.pz + y * 8e-3;
  else if (o.includes("lip upper"))
    e.position.y = f.py + y * 8e-3;
  else if (o.includes("lip corner") || o.includes("mouth corner")) {
    const v = o.includes("left") ? -1 : 1;
    e.position.x = f.px + v * y * 6e-3 + (p ? v * 4e-3 : 0), e.position.y = f.py + (p ? 6e-3 : d ? -4e-3 : 0);
  } else o.includes("eyelid") ? e.scale.y = Math.max(0.12, f.sy * (1 - n * 0.85)) : o.includes("eyebrow") ? (e.position.y = f.py + (d ? -0.012 : p ? 0.01 : 0), e.rotation.z = f.rz + (d ? o.includes("left") ? -0.09 : 0.09 : 0)) : o.includes("eyeball") ? e.rotation.y = f.ry + Math.sin(a * 0.65) * 0.025 : (o.includes("root head") || o.includes("head neck")) && (e.rotation.y = f.ry + Math.sin(a * 0.45) * 0.015);
}
function xe({ url: e, amplitude: t, status: n, persona: i, visemeScheduleRef: a }) {
  const { scene: o } = ve(e), f = A({ next: 3, active: !1, t0: 0 });
  return X(({ clock: y }, d) => {
    const p = y.getElapsedTime(), v = f.current;
    let h = 0;
    if (!v.active && p > v.next && (v.active = !0, v.t0 = p), v.active) {
      const w = p - v.t0;
      w < 0.08 ? h = w / 0.08 : w < 0.18 ? h = 1 - (w - 0.08) / 0.1 : (v.active = !1, v.next = p + 3 + Math.random() * 2);
    }
    const l = n === "listening", S = n === "thinking";
    o.position.y = Math.sin(p * 0.8) * 0.015, o.rotation.y = Math.sin(p * (l ? 0.9 : 0.35)) * (l ? 0.07 : 0.035), o.rotation.z = S ? Math.sin(p * 1.2) * 0.015 : 0;
    const L = n === "speaking" ? be(a) : null, m = n === "speaking" ? ie(a) ?? t : 0, _ = Math.min(1, d * 18), g = re(n, i);
    o.traverse((w) => {
      if (we(w, m, h, g, p), !w.isMesh || !w.morphTargetDictionary) return;
      const s = w.morphTargetDictionary, c = w.morphTargetInfluences;
      if (L)
        for (const u of K) {
          if (s[u] === void 0) continue;
          const k = u === L ? 1 : 0;
          c[s[u]] = c[s[u]] + (k - c[s[u]]) * _;
        }
      else if (n === "speaking" && t > 0) {
        for (const u of K)
          s[u] === void 0 || u === "viseme_aa" || u === "viseme_O" || (c[s[u]] = c[s[u]] + (0 - c[s[u]]) * _);
        s.viseme_aa !== void 0 && (c[s.viseme_aa] = t), s.viseme_O !== void 0 && (c[s.viseme_O] = t * 0.6);
      } else
        for (const u of K)
          s[u] !== void 0 && (c[s[u]] = c[s[u]] + (0 - c[s[u]]) * _);
      s.eyeBlink_L !== void 0 && (c[s.eyeBlink_L] = h), s.eyeBlink_R !== void 0 && (c[s.eyeBlink_R] = h), s.browDown_L !== void 0 && (c[s.browDown_L] = g === "skeptical" ? 0.35 : 0), s.browDown_R !== void 0 && (c[s.browDown_R] = g === "skeptical" ? 0.35 : 0), s.mouthSmile_L !== void 0 && (c[s.mouthSmile_L] = g === "engaged" ? 0.18 : 0), s.mouthSmile_R !== void 0 && (c[s.mouthSmile_R] = g === "engaged" ? 0.18 : 0);
    });
  }), /* @__PURE__ */ r("primitive", { object: o });
}
function Q({ amplitude: e, persona: t, status: n, visemeScheduleRef: i }) {
  const a = A(), o = A(), f = A(), y = A(), d = A(), p = A(), v = A(), h = A({ next: 2.5, active: !1, t0: 0 }), l = se(t), S = re(n, t);
  return X(({ clock: L }) => {
    const m = L.getElapsedTime(), _ = h.current, g = n === "speaking", w = n === "listening", s = n === "thinking";
    let c = 1;
    if (!_.active && m > _.next && (_.active = !0, _.t0 = m), _.active) {
      const k = m - _.t0;
      k < 0.07 ? c = 1 - k / 0.07 : k < 0.17 ? c = (k - 0.07) / 0.1 : (_.active = !1, _.next = m + 2.4 + Math.random() * 2.2);
    }
    a.current && (a.current.position.y = Math.sin(m * 0.8) * 0.02, a.current.rotation.y = Math.sin(m * (w ? 0.9 : 0.35)) * (w ? 0.08 : 0.04), a.current.rotation.z = s ? Math.sin(m * 1.4) * 0.02 : 0), o.current && (o.current.rotation.x = S === "skeptical" ? -0.03 : 0, o.current.rotation.y = w ? Math.sin(m * 1.6) * 0.025 : Math.sin(m * 0.55) * 0.012, o.current.rotation.z = S === "skeptical" ? -0.045 : S === "engaged" || S === "positive" ? 0.025 : 0);
    const u = Math.sin(m * 0.7) * 0.018 + Math.sin(m * 2.1) * 6e-3;
    if (f.current && (f.current.position.x = -0.12 + u, f.current.scale.y = (s ? 0.75 : 1) * c), y.current && (y.current.position.x = 0.12 + u, y.current.scale.y = (s ? 0.75 : 1) * c), d.current && p.current) {
      const k = S === "skeptical", P = S === "engaged" || S === "positive";
      d.current.rotation.z = k ? -0.26 : P ? 0.12 : -0.06, p.current.rotation.z = k ? 0.26 : P ? -0.12 : 0.06, d.current.position.y = k ? 1.48 : P ? 1.51 : 1.49, p.current.position.y = k ? 1.48 : P ? 1.51 : 1.49;
    }
    if (v.current) {
      const k = g ? ie(i) : null, P = g ? k !== null ? k : e : 0, E = v.current.userData.open ?? 0, C = E + (P - E) * 0.35;
      v.current.userData.open = C, v.current.scale.x = (S === "engaged" || S === "positive") && !g ? 1.25 : 0.9, v.current.scale.y = 0.28 + C * 2.3, v.current.position.y = 1.23 - C * 0.035;
    }
  }), /* @__PURE__ */ x("group", { ref: a, position: [0, -0.15, 0], children: [
    /* @__PURE__ */ x("mesh", { position: [0, 0.62, 0], children: [
      /* @__PURE__ */ r("capsuleGeometry", { args: [0.34, 0.72, 12, 24] }),
      /* @__PURE__ */ r("meshStandardMaterial", { color: l.coat, roughness: 0.48, metalness: 0.04 })
    ] }),
    /* @__PURE__ */ x("mesh", { position: [0, 0.78, 0.16], scale: [0.7, 0.9, 0.2], children: [
      /* @__PURE__ */ r("sphereGeometry", { args: [0.22, 24, 12] }),
      /* @__PURE__ */ r("meshStandardMaterial", { color: l.shirt, roughness: 0.5 })
    ] }),
    /* @__PURE__ */ x("group", { ref: o, children: [
      /* @__PURE__ */ x("mesh", { position: [0, 1.32, 0], children: [
        /* @__PURE__ */ r("sphereGeometry", { args: [0.33, 48, 32] }),
        /* @__PURE__ */ r("meshStandardMaterial", { color: l.skin, roughness: 0.6 })
      ] }),
      /* @__PURE__ */ x("mesh", { position: [0, 1.63, -0.015], scale: l.hairScale, children: [
        /* @__PURE__ */ r("sphereGeometry", { args: [0.34, 48, 24] }),
        /* @__PURE__ */ r("meshStandardMaterial", { color: l.hair, roughness: 0.72 })
      ] }),
      /* @__PURE__ */ x("mesh", { position: [0, 1.09, 0], children: [
        /* @__PURE__ */ r("cylinderGeometry", { args: [0.16, 0.2, 0.22, 32] }),
        /* @__PURE__ */ r("meshStandardMaterial", { color: l.skin, roughness: 0.62 })
      ] }),
      /* @__PURE__ */ x("mesh", { ref: f, position: [-0.12, 1.38, 0.28], children: [
        /* @__PURE__ */ r("sphereGeometry", { args: [0.035, 18, 12] }),
        /* @__PURE__ */ r("meshStandardMaterial", { color: "#141820" })
      ] }),
      /* @__PURE__ */ x("mesh", { ref: y, position: [0.12, 1.38, 0.28], children: [
        /* @__PURE__ */ r("sphereGeometry", { args: [0.035, 18, 12] }),
        /* @__PURE__ */ r("meshStandardMaterial", { color: "#141820" })
      ] }),
      /* @__PURE__ */ x("mesh", { ref: d, position: [-0.12, 1.49, 0.3], scale: [1.4, 0.18, 0.16], children: [
        /* @__PURE__ */ r("boxGeometry", { args: [0.1, 0.035, 0.025] }),
        /* @__PURE__ */ r("meshStandardMaterial", { color: l.hair, roughness: 0.65 })
      ] }),
      /* @__PURE__ */ x("mesh", { ref: p, position: [0.12, 1.49, 0.3], scale: [1.4, 0.18, 0.16], children: [
        /* @__PURE__ */ r("boxGeometry", { args: [0.1, 0.035, 0.025] }),
        /* @__PURE__ */ r("meshStandardMaterial", { color: l.hair, roughness: 0.65 })
      ] }),
      l.glasses && /* @__PURE__ */ x("group", { position: [0, 1.38, 0.305], children: [
        /* @__PURE__ */ x("mesh", { position: [-0.12, 0, 0], scale: [1.2, 0.78, 0.08], children: [
          /* @__PURE__ */ r("torusGeometry", { args: [0.055, 6e-3, 8, 24] }),
          /* @__PURE__ */ r("meshStandardMaterial", { color: "#27313d", roughness: 0.35 })
        ] }),
        /* @__PURE__ */ x("mesh", { position: [0.12, 0, 0], scale: [1.2, 0.78, 0.08], children: [
          /* @__PURE__ */ r("torusGeometry", { args: [0.055, 6e-3, 8, 24] }),
          /* @__PURE__ */ r("meshStandardMaterial", { color: "#27313d", roughness: 0.35 })
        ] }),
        /* @__PURE__ */ x("mesh", { position: [0, 0, 0], scale: [1, 0.2, 0.2], children: [
          /* @__PURE__ */ r("boxGeometry", { args: [0.12, 0.01, 0.01] }),
          /* @__PURE__ */ r("meshStandardMaterial", { color: "#27313d", roughness: 0.35 })
        ] })
      ] }),
      /* @__PURE__ */ x("mesh", { ref: v, position: [0, 1.23, 0.29], scale: [0.9, 0.28, 0.45], children: [
        /* @__PURE__ */ r("sphereGeometry", { args: [0.07, 24, 12] }),
        /* @__PURE__ */ r("meshStandardMaterial", { color: "#2a1220", roughness: 0.45 })
      ] })
    ] }),
    /* @__PURE__ */ x("mesh", { position: [-0.43, 0.66, 0], rotation: [0, 0, -0.32], children: [
      /* @__PURE__ */ r("capsuleGeometry", { args: [0.085, 0.62, 8, 18] }),
      /* @__PURE__ */ r("meshStandardMaterial", { color: l.skin, roughness: 0.58 })
    ] }),
    /* @__PURE__ */ x("mesh", { position: [0.43, 0.66, 0], rotation: [0, 0, 0.32], children: [
      /* @__PURE__ */ r("capsuleGeometry", { args: [0.085, 0.62, 8, 18] }),
      /* @__PURE__ */ r("meshStandardMaterial", { color: l.skin, roughness: 0.58 })
    ] }),
    /* @__PURE__ */ x("mesh", { position: [-0.14, -0.1, 0], children: [
      /* @__PURE__ */ r("capsuleGeometry", { args: [0.105, 0.62, 8, 18] }),
      /* @__PURE__ */ r("meshStandardMaterial", { color: "#1e2836", roughness: 0.54 })
    ] }),
    /* @__PURE__ */ x("mesh", { position: [0.14, -0.1, 0], children: [
      /* @__PURE__ */ r("capsuleGeometry", { args: [0.105, 0.62, 8, 18] }),
      /* @__PURE__ */ r("meshStandardMaterial", { color: "#1e2836", roughness: 0.54 })
    ] }),
    /* @__PURE__ */ x("mesh", { position: [0, -0.45, 0], rotation: [-Math.PI / 2, 0, 0], children: [
      /* @__PURE__ */ r("circleGeometry", { args: [0.72, 64] }),
      /* @__PURE__ */ r("meshStandardMaterial", { color: "#11141c", transparent: !0, opacity: 0.32 })
    ] })
  ] });
}
function Re({ developerControls: e }) {
  return X(({ camera: t }) => {
    e || (t.position.set(0, 1.32, 1.9), t.lookAt(0, 1.24, 0));
  }), null;
}
class _e extends he {
  constructor(t) {
    super(t), this.state = { failed: !1 };
  }
  static getDerivedStateFromError() {
    return { failed: !0 };
  }
  componentDidCatch(t) {
    console.warn("Avatar model failed to load; using built-in fallback.", t);
  }
  render() {
    return this.state.failed ? /* @__PURE__ */ r(
      Q,
      {
        amplitude: this.props.amplitude,
        persona: this.props.persona,
        status: this.props.status,
        visemeScheduleRef: this.props.visemeScheduleRef
      }
    ) : this.props.children;
  }
}
function Ae({
  avatarUrl: e = null,
  amplitude: t = 0,
  persona: n = null,
  status: i = "idle",
  visemeScheduleRef: a = null,
  developerControls: o = !1
}) {
  const f = Se(e);
  return /* @__PURE__ */ x(
    pe,
    {
      camera: { position: [0, 1.32, 1.9], fov: 32 },
      style: { width: "100%", height: "100%" },
      children: [
        /* @__PURE__ */ r(Re, { developerControls: o }),
        /* @__PURE__ */ r("ambientLight", { intensity: 0.6 }),
        /* @__PURE__ */ r("directionalLight", { position: [2, 4, 2], intensity: 1.2 }),
        /* @__PURE__ */ r(ge, { preset: "studio" }),
        f ? /* @__PURE__ */ r(_e, { amplitude: t, persona: n, status: i, visemeScheduleRef: a, children: /* @__PURE__ */ r(me, { fallback: /* @__PURE__ */ r(Q, { amplitude: t, persona: n, status: i, visemeScheduleRef: a }), children: /* @__PURE__ */ r(
          xe,
          {
            url: f,
            amplitude: t,
            status: i,
            persona: n,
            visemeScheduleRef: a
          }
        ) }) }) : /* @__PURE__ */ r(Q, { amplitude: t, persona: n, status: i, visemeScheduleRef: a }),
        o && /* @__PURE__ */ r(
          ye,
          {
            enablePan: !1,
            minDistance: 0.8,
            maxDistance: 4,
            target: [0, 1.5, 0]
          }
        )
      ]
    }
  );
}
function Z(e) {
  return e ? e.replace(/\/$/, "") : typeof import.meta < "u" ? "http://localhost:8001".replace(/\/$/, "") : "http://localhost:8000";
}
function Le(e, t) {
  const n = Z(e), i = new URL(t, `${n}/`);
  return i.protocol = i.protocol === "https:" ? "wss:" : "ws:", i.toString();
}
function Pe(e, t = "audio/wav") {
  const n = atob(e), i = new Uint8Array(n.length);
  for (let a = 0; a < n.length; a++) i[a] = n.charCodeAt(a);
  return new Blob([i], { type: t });
}
function V() {
  return {
    sttMs: null,
    llmFirstTokenMs: null,
    ttsFirstAudioMs: null,
    audioStartMs: null,
    firstMouthP50Ms: null,
    firstMouthP95Ms: null
  };
}
function Oe({
  persona: e,
  personaId: t,
  apiBase: n,
  provider: i,
  voice: a,
  options: o,
  onTurn: f,
  onMetric: y,
  onStateChange: d,
  onError: p
} = {}) {
  const [v, h] = U(null), [l, S] = U(!1), [L, m] = U([]), [_, g] = U(!1), [w, s] = U(null), [c, u] = U(""), [k, P] = U("idle"), [E, C] = U(0), [oe, B] = U(V), G = A(null), j = A([]), N = A(!1), H = A(null), I = A(null), ee = A(/* @__PURE__ */ new Map()), W = A(null), F = z((b) => {
    P(b), d == null || d(b);
  }, [d]), Y = z(() => {
    if (j.current.length === 0) {
      N.current = !1, H.current = null, I.current = null, C(0), F("idle");
      return;
    }
    N.current = !0;
    const b = j.current.shift(), R = new Audio(b.url);
    H.current = R;
    let T = !1;
    const D = () => {
      T || (T = !0, URL.revokeObjectURL(b.url), C(0), Y());
    };
    R.onplay = () => {
      F("speaking"), C(0.5), I.current = {
        visemes: b.visemes || [],
        audioStartedAt: performance.now(),
        durationMs: b.durationMs || 0
      }, b.firstAudioMs && B((q) => ({ ...q, audioStartMs: b.firstAudioMs }));
    }, R.onended = D, R.onerror = D, R.play().catch(D);
  }, [F]), te = z((b) => {
    const R = Pe(b.audio_b64, b.mime || "audio/wav"), T = URL.createObjectURL(R), D = ee.current.get(b.turnId) || {};
    j.current.push({
      url: T,
      visemes: D.visemes || [],
      durationMs: b.duration_ms || D.duration_ms || 0,
      firstAudioMs: b.firstMouthMovementMs || null
    }), N.current || Y();
  }, [Y]), ae = z(() => {
    var R;
    const b = H.current;
    if (b)
      try {
        b.pause();
      } catch {
      }
    (R = G.current) == null || R.send(JSON.stringify({ type: "turn.cancel" })), j.current.forEach((T) => URL.revokeObjectURL(T.url)), j.current = [], N.current = !1, H.current = null, I.current = null, C(0), F("listening");
  }, [F]);
  J(() => {
    if (!e && !t) return;
    let b = !1, R = null;
    async function T() {
      s(null), S(!1), h(null), B(V());
      const D = await fetch(`${Z(n)}/v1/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          persona_id: t || (e == null ? void 0 : e.id),
          persona: e,
          provider: i,
          voice: a,
          options: o
        })
      });
      if (!D.ok) throw new Error(`Session create failed: HTTP ${D.status}`);
      const q = await D.json();
      b || (h(q), R = new WebSocket(Le(n, q.websocket_url)), G.current = R, R.onopen = () => {
        b || S(!0);
      }, R.onclose = () => {
        b || S(!1);
      }, R.onerror = () => {
        const $ = "Realtime websocket failed";
        s($), p == null || p($);
      }, R.onmessage = ($) => {
        const M = JSON.parse($.data);
        if (M.type === "session.ready")
          h(M);
        else if (M.type === "transcript.final")
          W.current = M.turnId, g(!0), u(""), B(V()), m((O) => [...O, { role: "user", content: M.text }]), f == null || f({ role: "user", content: M.text });
        else if (M.type === "llm.delta")
          u((O) => O + M.text), B((O) => O.llmFirstTokenMs ? O : { ...O, llmFirstTokenMs: M.llmFirstTokenMs || null });
        else if (M.type === "viseme.batch")
          ee.current.set(M.turnId, M);
        else if (M.type === "tts.audio.chunk")
          B((O) => ({
            ...O,
            ttsFirstAudioMs: O.ttsFirstAudioMs || M.ttsFirstAudioMs || M.generationMs || null,
            audioStartMs: O.audioStartMs || M.firstMouthMovementMs || null
          })), te(M);
        else if (M.type === "avatar.state")
          F(M.state || "idle");
        else if (M.type === "turn.complete")
          m((O) => [...O, { role: "assistant", content: M.text }]), f == null || f({ role: "assistant", content: M.text }), u(""), g(!1), W.current = null;
        else if (M.type === "turn.cancelled")
          u(""), g(!1), W.current = null;
        else if (M.type === "metrics") {
          const O = M.firstMouthMovement || {};
          B((de) => ({
            ...de,
            firstMouthP50Ms: O.p50Ms,
            firstMouthP95Ms: O.p95Ms
          })), y == null || y(M);
        } else M.type === "error" && (s(M.message), g(!1), p == null || p(M.message));
      });
    }
    return T().catch((D) => {
      b || (s(D.message), p == null || p(D.message));
    }), () => {
      b = !0, R && R.close(), G.current === R && (G.current = null), j.current.forEach((D) => URL.revokeObjectURL(D.url)), j.current = [];
    };
  }, [n, te, p, y, d, f, o, e, t, i, F, a]);
  const ce = z((b) => {
    const R = b == null ? void 0 : b.trim();
    !R || !G.current || G.current.readyState !== WebSocket.OPEN || (g(!0), F("thinking"), G.current.send(JSON.stringify({ type: "text.send", text: R })));
  }, [F]), le = z((b) => {
    !b || !G.current || G.current.readyState !== WebSocket.OPEN || G.current.send(JSON.stringify({ type: "input_audio.append", audio_b64: b }));
  }, []), ue = z(() => {
    !G.current || G.current.readyState !== WebSocket.OPEN || G.current.send(JSON.stringify({ type: "input_audio.commit" }));
  }, []), fe = z(() => {
    m([]), u(""), B(V());
  }, []);
  return {
    sessionInfo: v,
    connected: l,
    history: L,
    loading: _,
    error: w,
    streamingReply: c,
    avatarStatus: k,
    amplitude: E,
    latency: oe,
    visemeScheduleRef: I,
    sendMessage: ce,
    sendAudioChunk: le,
    commitAudio: ue,
    abortPlayback: ae,
    clearHistory: fe
  };
}
function De({ onFinalTranscript: e, onInterimTranscript: t } = {}) {
  const [n, i] = U(!1), [a, o] = U(""), [f, y] = U(null), [d, p] = U(!0), [v, h] = U(null), l = A(null), S = A(null), L = A([]), m = A(0);
  J(() => {
    const s = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!s) {
      p(!1);
      return;
    }
    const c = new s();
    c.continuous = !1, c.interimResults = !0, c.lang = "en-US", c.maxAlternatives = 1, c.onresult = (u) => {
      let k = "", P = "";
      for (const E of u.results)
        E.isFinal ? P += E[0].transcript : k += E[0].transcript;
      k && (o(k), t == null || t(k)), P && (m.current && h(Math.round(performance.now() - m.current)), o(""), e == null || e(P.trim()));
    }, c.onerror = (u) => {
      u.error !== "aborted" && y(u.error), i(!1);
    }, c.onend = () => {
      i(!1), o("");
    }, l.current = c;
  }, [e, t]);
  const _ = z(async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: !0 }), c = new MediaRecorder(s, { mimeType: "audio/webm" });
      L.current = [], c.ondataavailable = (u) => {
        u.data.size > 0 && L.current.push(u.data);
      }, c.onstop = async () => {
        s.getTracks().forEach((u) => u.stop()), i(!1);
        try {
          const u = new Blob(L.current, { type: "audio/webm" }), k = new FormData();
          k.append("audio", u, "speech.webm");
          const P = await fetch(`${Z()}/transcribe`, {
            method: "POST",
            body: k
          });
          if (!P.ok) throw new Error(`Transcription HTTP ${P.status}`);
          const E = await P.json();
          h(Math.round(performance.now() - m.current)), E.text && (e == null || e(E.text.trim()));
        } catch (u) {
          y(u.message);
        }
      }, S.current = c, c.start(), i(!0);
    } catch (s) {
      y(s.message), i(!1);
    }
  }, [e]), g = z(() => {
    if (!n) {
      if (y(null), h(null), m.current = performance.now(), !l.current) {
        _();
        return;
      }
      l.current.start(), i(!0);
    }
  }, [n, _]), w = z(() => {
    var s;
    if (n) {
      if (!l.current && ((s = S.current) == null ? void 0 : s.state) === "recording") {
        S.current.stop();
        return;
      }
      l.current && l.current.stop();
    }
  }, [n]);
  return {
    listening: n,
    interim: a,
    error: f,
    supported: d,
    sttLatencyMs: v,
    startListening: g,
    stopListening: w
  };
}
function Ue({
  active: e,
  onBargeIn: t,
  threshold: n = 0.06,
  holdMs: i = 140
}) {
  const a = A(t);
  a.current = t;
  const o = A({
    ctx: null,
    stream: null,
    analyser: null,
    data: null,
    raf: null,
    aboveSince: 0,
    fired: !1
  });
  J(() => {
    if (!e) return;
    let f = !1;
    async function y() {
      try {
        const d = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: !0, noiseSuppression: !0, autoGainControl: !0 }
        });
        if (f) {
          d.getTracks().forEach((m) => m.stop());
          return;
        }
        const p = window.AudioContext || window.webkitAudioContext, v = new p(), h = v.createMediaStreamSource(d), l = v.createAnalyser();
        l.fftSize = 512, l.smoothingTimeConstant = 0.4, h.connect(l);
        const S = o.current;
        S.ctx = v, S.stream = d, S.analyser = l, S.data = new Uint8Array(l.frequencyBinCount), S.aboveSince = 0, S.fired = !1;
        const L = () => {
          var u;
          const m = o.current;
          if (!m.analyser || m.fired) return;
          m.analyser.getByteFrequencyData(m.data);
          const _ = 2, g = Math.min(m.data.length, 64);
          let w = 0;
          for (let k = _; k < g; k++) w += m.data[k] ** 2;
          const s = Math.sqrt(w / (g - _)) / 255, c = performance.now();
          if (s > n) {
            if (m.aboveSince || (m.aboveSince = c), c - m.aboveSince >= i) {
              m.fired = !0, m.aboveSince = 0;
              try {
                (u = a.current) == null || u.call(a);
              } catch {
              }
              return;
            }
          } else
            m.aboveSince = 0;
          m.raf = requestAnimationFrame(L);
        };
        S.raf = requestAnimationFrame(L);
      } catch {
      }
    }
    return y(), () => {
      f = !0;
      const d = o.current;
      if (d.raf && cancelAnimationFrame(d.raf), d.raf = null, d.analyser = null, d.data = null, d.aboveSince = 0, d.fired = !1, d.ctx) {
        try {
          d.ctx.close();
        } catch {
        }
        d.ctx = null;
      }
      d.stream && (d.stream.getTracks().forEach((p) => p.stop()), d.stream = null);
    };
  }, [e, n, i]);
}
function Ge({
  persona: e,
  personaId: t,
  apiBase: n,
  provider: i,
  voice: a,
  options: o,
  enableBargeIn: f = !0,
  onTurn: y,
  onMetric: d,
  onStateChange: p,
  onError: v
} = {}) {
  const h = Oe({
    persona: e,
    personaId: t,
    apiBase: n,
    provider: i,
    voice: a,
    options: o,
    onTurn: y,
    onMetric: d,
    onStateChange: p,
    onError: v
  }), l = De({
    onFinalTranscript: (L) => {
      (e || t) && h.sendMessage(L);
    }
  }), S = z(() => {
    h.abortPlayback(), l.startListening();
  }, [h.abortPlayback, l.startListening]);
  return Ue({
    active: f && h.avatarStatus === "speaking" && !l.listening,
    onBargeIn: S
  }), {
    history: h.history,
    sessionInfo: h.sessionInfo,
    connected: h.connected,
    streamingReply: h.streamingReply,
    loading: h.loading,
    error: h.error || l.error,
    latency: { ...h.latency, sttMs: l.sttLatencyMs },
    avatarStatus: l.listening ? "listening" : h.avatarStatus,
    amplitude: h.amplitude,
    visemeScheduleRef: h.visemeScheduleRef,
    listening: l.listening,
    interim: l.interim,
    voiceSupported: l.supported,
    sendMessage: (L) => (e || t) && h.sendMessage(L),
    sendAudioChunk: h.sendAudioChunk,
    commitAudio: h.commitAudio,
    startListening: l.startListening,
    stopListening: l.stopListening,
    abortPlayback: h.abortPlayback,
    clearHistory: h.clearHistory
  };
}
function Te({
  persona: e,
  personaId: t,
  apiBase: n,
  provider: i,
  voice: a,
  options: o,
  transport: f = "websocket",
  enableBargeIn: y = !0,
  onTurn: d,
  onMetric: p,
  onStateChange: v,
  onError: h,
  showControls: l = !0,
  avatarQuality: S = "high",
  debugHud: L = !1,
  className: m,
  style: _
}) {
  var w, s, c;
  const g = Ge({
    persona: e,
    personaId: t,
    apiBase: n,
    provider: i,
    voice: a,
    options: o,
    enableBargeIn: y,
    onTurn: d,
    onMetric: p,
    onStateChange: v,
    onError: h
  });
  return /* @__PURE__ */ x("div", { className: m, style: { width: "100%", height: "100%", position: "relative", ..._ }, children: [
    /* @__PURE__ */ r(
      Ae,
      {
        avatarUrl: (e == null ? void 0 : e.avatarUrl) ?? ((s = (w = g.sessionInfo) == null ? void 0 : w.persona) == null ? void 0 : s.avatarUrl) ?? null,
        amplitude: g.amplitude,
        persona: e ?? ((c = g.sessionInfo) == null ? void 0 : c.persona),
        status: g.avatarStatus,
        visemeScheduleRef: g.visemeScheduleRef,
        quality: S
      }
    ),
    L && /* @__PURE__ */ x("div", { style: { position: "absolute", right: 16, top: 16, padding: "8px 10px", borderRadius: 8, background: "rgba(10,12,18,.78)", color: "#fff", font: "12px system-ui" }, children: [
      f,
      " · ",
      g.connected ? "connected" : "offline",
      " · P95 ",
      g.latency.firstMouthP95Ms ?? "--",
      "ms"
    ] }),
    l && /* @__PURE__ */ r("div", { style: { position: "absolute", left: 16, bottom: 16, display: "flex", gap: 8 }, children: /* @__PURE__ */ r(
      "button",
      {
        onMouseDown: g.startListening,
        onMouseUp: g.stopListening,
        onTouchStart: g.startListening,
        onTouchEnd: g.stopListening,
        disabled: !e || g.loading,
        style: {
          padding: "10px 14px",
          borderRadius: 999,
          border: "none",
          background: g.listening ? "#e23939" : "#3f7cc1",
          color: "#fff",
          fontWeight: 600,
          cursor: "pointer"
        },
        children: g.listening ? "🎙 Listening…" : "Hold to Speak"
      }
    ) })
  ] });
}
export {
  Ae as AvatarScene,
  Te as ProxaAvatar,
  Ge as useProxaSession
};
//# sourceMappingURL=index.js.map
