import { jsxs as U, jsx as m } from "react/jsx-runtime";
import { Suspense as Be, useState as V, useEffect as oe, Component as ze, useRef as b, useCallback as N } from "react";
import { Canvas as Fe, useFrame as ve, useThree as Ge } from "@react-three/fiber";
import { Environment as Te, OrbitControls as Ne, useGLTF as He } from "@react-three/drei";
import { Plane as qe, Vector3 as We, MeshStandardMaterial as pe, Color as ge } from "three";
const Se = [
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
], we = {
  dr_chen: {
    // East Asian female — light warm skin, black hair
    skin: "#f0c8a0",
    hair: "#0d0d0d",
    coat: "#8b1a1a",
    // deep crimson blazer
    pants: "#2a0e0e",
    // near-black red-brown trousers
    shirt: "#ff6b35",
    // accent orange blouse
    shoes: "#111111",
    glasses: !0,
    hairScale: [1.05, 0.5, 0.86],
    expression: "skeptical"
  },
  dr_morrison: {
    // Older white male — ruddy fair skin, greying brown hair
    skin: "#e8c4a0",
    hair: "#7a6555",
    coat: "#1a2744",
    // deep navy blazer
    pants: "#2e1e0e",
    // dark espresso trousers
    shirt: "#f5ede0",
    // warm ivory shirt
    shoes: "#1a0a00",
    glasses: !1,
    hairScale: [0.92, 0.42, 0.82],
    expression: "thinking"
    // clause 1.3 / 2.3 — must be a recognised expression
  },
  dr_patel: {
    // South Asian male — warm brown skin, dark hair
    skin: "#c8845a",
    hair: "#130f0e",
    coat: "#1e4d2e",
    // deep forest green blazer
    pants: "#0e2818",
    // very dark green trousers
    shirt: "#f5e0b0",
    // warm gold-cream shirt
    shoes: "#0a0a0a",
    glasses: !0,
    hairScale: [0.88, 0.48, 0.78],
    expression: "engaged"
  },
  dr_williams: {
    // White female — warm medium skin, auburn hair
    skin: "#e0b090",
    hair: "#7a3010",
    coat: "#6b2080",
    // vivid purple blazer — distinct from others
    pants: "#1a0828",
    // deep plum trousers
    shirt: "#fce8d8",
    // peach-cream undershirt — echoes accent
    shoes: "#1a1a1a",
    glasses: !1,
    hairScale: [1.08, 0.52, 0.9],
    expression: "positive"
  },
  default: {
    skin: "#d8a47f",
    hair: "#222833",
    coat: "#2f5d72",
    pants: "#1f2937",
    shirt: "#dce8ef",
    shoes: "#1a1a1a",
    glasses: !1,
    hairScale: [1.03, 0.55, 0.86],
    expression: "neutral"
  }
};
function $e(e) {
  const [t, n] = V(null);
  return oe(() => {
    if (!e) {
      n(null);
      return;
    }
    let c = !1;
    async function r() {
      try {
        const u = await fetch(e, { method: "HEAD" });
        c || n(u.ok ? e : null);
      } catch {
        c || n(null);
      }
    }
    return r(), () => {
      c = !0;
    };
  }, [e]), t;
}
const Ve = /* @__PURE__ */ new Set(["skeptical", "thinking", "engaged", "positive", "neutral"]), Ae = { busy: "thinking" }, Je = "engaged";
function Ke(e) {
  return Ve.has(e) ? e : e && Ae[e] ? Ae[e] : Je;
}
function Me(e) {
  const t = e == null ? void 0 : e.id;
  return t && Object.hasOwn(we, t) ? we[t] : we.default;
}
function _e(e, t) {
  return e === "listening" ? "engaged" : e === "thinking" ? "thinking" : Ke(Me(t).expression);
}
function Oe(e, t) {
  for (const n of e) {
    const c = (t - n.audioStartedAt) / 1e3;
    if (!(c < 0) && !(c > n.durationMs / 1e3 + 0.1))
      return n;
  }
  return null;
}
function De(e, t) {
  return t ? (t.subIdx ?? 0) === 0 ? t : e.find(
    (n) => n.turnId === t.turnId && n.chunkIdx === t.chunkIdx && (n.subIdx ?? 0) === 0
  ) || t : null;
}
function Xe(e) {
  var s;
  const t = e == null ? void 0 : e.current;
  if (!Array.isArray(t) || t.length === 0) return null;
  const n = performance.now(), c = Oe(t, n);
  if (!c) return null;
  const r = De(t, c);
  if (!r || !((s = r.visemes) != null && s.length)) return null;
  const u = (n - r.audioStartedAt) / 1e3;
  for (const M of r.visemes)
    if (u >= M.t_start && u < M.t_end) return M.viseme;
  return null;
}
const Ye = {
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
function Pe(e) {
  var s;
  const t = e == null ? void 0 : e.current;
  if (!Array.isArray(t) || t.length === 0) return null;
  const n = performance.now(), c = Oe(t, n);
  if (!c) return null;
  const r = De(t, c);
  if (!r || !((s = r.visemes) != null && s.length)) return null;
  const u = (n - r.audioStartedAt) / 1e3;
  for (const M of r.visemes)
    if (u >= M.t_start && u < M.t_end) return Ye[M.viseme] ?? 0.4;
  return null;
}
function Ee(e) {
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
const ke = {
  sil: {},
  aa: { jawOpen: 0.85, cheekPuff: 0.08 },
  E: {
    jawOpen: 0.35,
    mouthSmileLeft: 0.4,
    mouthSmileRight: 0.4,
    cheekSquintLeft: 0.3,
    cheekSquintRight: 0.3,
    mouthDimpleLeft: 0.2,
    mouthDimpleRight: 0.2
  },
  I: {
    jawOpen: 0.18,
    mouthStretchLeft: 0.45,
    mouthStretchRight: 0.45,
    cheekSquintLeft: 0.15,
    cheekSquintRight: 0.15
  },
  O: { jawOpen: 0.45, mouthFunnel: 0.65, mouthPucker: 0.25, cheekPuff: 0.18 },
  U: { jawOpen: 0.22, mouthPucker: 0.75, cheekPuff: 0.12 },
  PP: {
    mouthClose: 0.85,
    mouthRollLower: 0.25,
    mouthRollUpper: 0.25,
    mouthShrugLower: 0.15,
    mouthPressLeft: 0.45,
    mouthPressRight: 0.45
  },
  FF: {
    mouthLowerDownLeft: 0.45,
    mouthLowerDownRight: 0.45,
    mouthUpperUpLeft: 0.15,
    mouthUpperUpRight: 0.15
  },
  TH: { jawOpen: 0.18, tongueOut: 0.4 },
  DD: { jawOpen: 0.25, mouthShrugUpper: 0.2, mouthShrugLower: 0.1 },
  kk: { jawOpen: 0.28, mouthShrugUpper: 0.1 },
  CH: { jawOpen: 0.22, mouthFunnel: 0.5, mouthPucker: 0.15 },
  SS: {
    jawOpen: 0.12,
    mouthStretchLeft: 0.3,
    mouthStretchRight: 0.3,
    mouthDimpleLeft: 0.1,
    mouthDimpleRight: 0.1
  },
  nn: { jawOpen: 0.18, mouthShrugUpper: 0.18 },
  RR: { jawOpen: 0.25, mouthFunnel: 0.35, mouthPucker: 0.1 }
}, xe = Array.from(
  new Set(Object.values(ke).flatMap((e) => Object.keys(e)))
), Qe = [
  "jawOpen",
  "mouthClose",
  "mouthSmileLeft",
  "mouthSmileRight",
  "mouthFrownLeft",
  "mouthFrownRight",
  "mouthDimpleLeft",
  "mouthDimpleRight",
  "cheekSquintLeft",
  "cheekSquintRight",
  "browDownLeft",
  "browDownRight",
  "browInnerUp",
  "browOuterUpLeft",
  "browOuterUpRight",
  "eyeBlinkLeft",
  "eyeBlinkRight"
], Le = /* @__PURE__ */ new Set();
function Ze(e, t) {
  if (Le.has(t)) return;
  const n = /* @__PURE__ */ new Set();
  if (e.traverse((u) => {
    if (!(!u.isMesh || !u.morphTargetDictionary))
      for (const s of Object.keys(u.morphTargetDictionary)) n.add(s);
  }), !(n.has("jawOpen") || n.has("mouthClose") || n.has("eyeBlinkLeft"))) return;
  const r = Qe.filter((u) => !n.has(u));
  Le.add(t), r.length && console.warn(
    `[AvatarScene] ${t} is missing expression blendshapes: ${r.join(", ")}. The renderer will skip writes to these shapes; persona expressions may appear partial or flat.`
  );
}
function et(e, t, n, c, r) {
  const u = (e.name || "").toLowerCase();
  if (!/^jaw$/.test(u) && !/mouth corner|eyelid|eyebrow|eyeball/.test(u)) return;
  const s = Ee(e), M = Math.max(0, Math.min(1, t || 0)), a = c === "skeptical", S = c === "engaged" || c === "positive", k = /\.l(_|$)|left/.test(u);
  if (u === "jaw") {
    e.rotation.x = s.rx + M * 0.32;
    return;
  }
  if (u.includes("mouth corner")) {
    const f = k ? -1 : 1;
    e.position.x = s.px + f * M * 5e-3 + (S ? f * 4e-3 : 0), e.position.y = s.py + (S ? 6e-3 : a ? -4e-3 : 0);
    return;
  }
  if (u.includes("eyelid")) {
    e.scale.y = Math.max(0.12, s.sy * (1 - n * 0.85));
    return;
  }
  if (u.includes("eyebrow")) {
    e.position.y = s.py + (a ? -0.01 : S ? 8e-3 : 0), e.rotation.z = s.rz + (a ? k ? -0.09 : 0.09 : 0);
    return;
  }
  if (u.includes("eyeball")) {
    e.rotation.y = s.ry + Math.sin(r * 0.65) * 0.025;
    return;
  }
}
function tt(e, t, n, c, r) {
  const u = e.name || "";
  if (!/^(Hips|Spine|Spine1|Spine2|Neck|Head|LeftShoulder|RightShoulder|LeftEye|RightEye)$/.test(u)) return;
  const s = Ee(e), M = t === "speaking", a = t === "listening", S = t === "thinking", k = c === "skeptical", f = c === "engaged" || c === "positive", i = Math.sin(r * 1.2), g = Math.sin(r * 0.45), w = Math.sin(r * 0.7) * 0.5 + Math.sin(r * 1.9) * 0.3;
  switch (u) {
    case "Hips":
      e.position.y = s.py + i * 4e-3, e.rotation.y = s.ry + g * 0.02;
      break;
    case "Spine":
    case "Spine1":
      e.rotation.x = s.rx + i * 0.012 + (a ? -0.04 : k ? 0.02 : 0);
      break;
    case "Spine2":
      e.rotation.x = s.rx + i * 8e-3, e.rotation.y = s.ry + g * 0.012;
      break;
    case "Neck":
      e.rotation.x = s.rx + (a ? -0.06 : S ? 0.04 : 0) + (M ? n * 0.05 : 0), e.rotation.y = s.ry + w * (a ? 0.04 : 0.018), e.rotation.z = s.rz + (S ? 0.08 : k ? -0.03 : 0);
      break;
    case "Head":
      e.rotation.x = s.rx + (M ? n * 0.06 - 0.02 : 0) + (S ? 0.05 : 0), e.rotation.y = s.ry + w * (a ? 0.06 : 0.025) + (f ? 0.02 : 0), e.rotation.z = s.rz + (S ? 0.04 : k ? -0.02 : 0);
      break;
    case "LeftShoulder":
      e.rotation.z = s.rz + i * 6e-3;
      break;
    case "RightShoulder":
      e.rotation.z = s.rz - i * 6e-3;
      break;
    case "LeftEye":
    case "RightEye":
      e.rotation.y = s.ry + Math.sin(r * 0.55) * 0.06 + Math.sin(r * 2.3) * 0.015, e.rotation.x = s.rx + Math.sin(r * 0.37) * 0.025;
      break;
  }
}
const fe = new qe(new We(0, 1, 0), -0.98);
function rt({ url: e, amplitude: t, status: n, persona: c, visemeScheduleRef: r }) {
  const { scene: u } = He(e), { gl: s } = Ge(), M = b({ next: 3, active: !1, t0: 0 });
  return oe(() => {
    s.localClippingEnabled = !0;
    const a = Me(c), S = new pe({
      color: new ge(a.coat),
      roughness: 0.7,
      metalness: 0.05,
      clippingPlanes: [fe]
    }), k = new pe({
      color: new ge(a.pants || "#1f2937"),
      roughness: 0.75,
      metalness: 0,
      clippingPlanes: [fe]
    }), f = new pe({
      color: new ge(a.shirt || "#dce8ef"),
      roughness: 0.8,
      metalness: 0,
      clippingPlanes: [fe]
    }), i = new pe({
      color: new ge(a.shoes || "#1a1a1a"),
      roughness: 0.6,
      metalness: 0.1,
      clippingPlanes: [fe]
    }), g = {
      Streamoji_Outfit_Top: S,
      Streamoji_Outfit_Bottom: k,
      Streamoji_Outfit_Footwear: i,
      Streamoji_Hands: f
    };
    return u.traverse((w) => {
      if (!w.isMesh) return;
      const h = g[w.name];
      if (h) {
        w.userData._origMat = w.material, w.material = h;
        return;
      }
      const O = Array.isArray(w.material) ? w.material : [w.material];
      for (const o of O)
        o && (o.clippingPlanes = [fe]);
    }), Ze(u, e), () => {
      S.dispose(), k.dispose(), f.dispose(), i.dispose(), u.traverse((w) => {
        if (!w.isMesh) return;
        if (w.userData._origMat) {
          w.material = w.userData._origMat, delete w.userData._origMat;
          return;
        }
        const h = Array.isArray(w.material) ? w.material : [w.material];
        for (const O of h)
          O && (O.clippingPlanes = []);
      });
    };
  }, [u, s, c, e]), ve(({ clock: a }, S) => {
    const k = a.getElapsedTime(), f = M.current;
    let i = 0;
    if (!f.active && k > f.next && (f.active = !0, f.t0 = k), f.active) {
      const x = k - f.t0;
      x < 0.08 ? i = x / 0.08 : x < 0.18 ? i = 1 - (x - 0.08) / 0.1 : (f.active = !1, f.next = k + 3 + Math.random() * 2);
    }
    const g = n === "speaking" ? Xe(r) : null, w = g ? `viseme_${g}` : null, h = n === "speaking" ? Pe(r) ?? t : 0, O = Math.min(1, S * 18), o = _e(n, c), I = g && ke[g] ? ke[g] : null;
    u.traverse((x) => {
      if (tt(x, n, h, o, k), et(x, h, i, o, k), !x.isMesh || !x.morphTargetDictionary) return;
      const l = x.morphTargetDictionary, p = x.morphTargetInfluences;
      if (l.jawOpen !== void 0 || l.mouthClose !== void 0 || l.eyeBlinkLeft !== void 0) {
        const A = n === "speaking" && (I || t > 0.02), H = o === "skeptical", J = o === "thinking", q = o === "engaged" || o === "positive", Z = {
          browDownLeft: H ? 0.45 : 0,
          browDownRight: H ? 0.45 : 0,
          browInnerUp: J ? 0.3 : 0,
          browOuterUpLeft: q ? 0.25 : 0,
          browOuterUpRight: q ? 0.25 : 0,
          mouthFrownLeft: H ? 0.35 : 0,
          // raised from 0.20 (clause 2.5)
          mouthFrownRight: H ? 0.35 : 0,
          // raised from 0.20 (clause 2.5)
          mouthSmileLeft: q ? 0.28 : 0,
          mouthSmileRight: q ? 0.28 : 0,
          mouthDimpleLeft: q ? 0.25 : 0,
          mouthDimpleRight: q ? 0.25 : 0,
          cheekSquintLeft: q ? 0.3 : 0,
          cheekSquintRight: q ? 0.3 : 0
        };
        for (const B of xe) {
          const P = l[B];
          if (P === void 0) continue;
          let E = 0;
          A && (I && I[B] !== void 0 ? E = I[B] : B === "jawOpen" && (E = t * 0.7));
          const ee = Z[B] !== void 0 ? Math.max(E, Z[B]) : E;
          p[P] = p[P] + (ee - p[P]) * O;
        }
        for (const [B, P] of Object.entries(Z)) {
          if (xe.includes(B)) continue;
          const E = l[B];
          E !== void 0 && (p[E] = p[E] + (P - p[E]) * O);
        }
        l.eyeBlinkLeft !== void 0 && (p[l.eyeBlinkLeft] = i), l.eyeBlinkRight !== void 0 && (p[l.eyeBlinkRight] = i);
        return;
      }
      if (w)
        for (const A of Se) {
          if (l[A] === void 0) continue;
          const H = A === w ? 1 : 0;
          p[l[A]] = p[l[A]] + (H - p[l[A]]) * O;
        }
      else if (n === "speaking" && t > 0) {
        for (const A of Se)
          l[A] === void 0 || A === "viseme_aa" || A === "viseme_O" || (p[l[A]] = p[l[A]] + (0 - p[l[A]]) * O);
        l.viseme_aa !== void 0 && (p[l.viseme_aa] = t), l.viseme_O !== void 0 && (p[l.viseme_O] = t * 0.6);
      } else
        for (const A of Se)
          l[A] !== void 0 && (p[l[A]] = p[l[A]] + (0 - p[l[A]]) * O);
      l.eyeBlink_L !== void 0 && (p[l.eyeBlink_L] = i), l.eyeBlink_R !== void 0 && (p[l.eyeBlink_R] = i), l.browDown_L !== void 0 && (p[l.browDown_L] = o === "skeptical" ? 0.35 : 0), l.browDown_R !== void 0 && (p[l.browDown_R] = o === "skeptical" ? 0.35 : 0), l.mouthSmile_L !== void 0 && (p[l.mouthSmile_L] = o === "engaged" ? 0.18 : 0), l.mouthSmile_R !== void 0 && (p[l.mouthSmile_R] = o === "engaged" ? 0.18 : 0);
    });
  }), /* @__PURE__ */ m("primitive", { object: u });
}
function be({ amplitude: e, persona: t, status: n, visemeScheduleRef: c }) {
  const r = b(), u = b(), s = b(), M = b(), a = b(), S = b(), k = b(), f = b({ next: 2.5, active: !1, t0: 0 }), i = Me(t), g = _e(n, t);
  return ve(({ clock: w }) => {
    const h = w.getElapsedTime(), O = f.current, o = n === "speaking", I = n === "listening", x = n === "thinking";
    let l = 1;
    if (!O.active && h > O.next && (O.active = !0, O.t0 = h), O.active) {
      const D = h - O.t0;
      D < 0.07 ? l = 1 - D / 0.07 : D < 0.17 ? l = (D - 0.07) / 0.1 : (O.active = !1, O.next = h + 2.4 + Math.random() * 2.2);
    }
    r.current && (r.current.position.y = Math.sin(h * 0.8) * 0.02, r.current.rotation.y = Math.sin(h * (I ? 0.9 : 0.35)) * (I ? 0.08 : 0.04), r.current.rotation.z = x ? Math.sin(h * 1.4) * 0.02 : 0), u.current && (u.current.rotation.x = g === "skeptical" ? -0.03 : 0, u.current.rotation.y = I ? Math.sin(h * 1.6) * 0.025 : Math.sin(h * 0.55) * 0.012, u.current.rotation.z = g === "skeptical" ? -0.045 : g === "engaged" || g === "positive" ? 0.025 : 0);
    const p = Math.sin(h * 0.7) * 0.018 + Math.sin(h * 2.1) * 6e-3;
    if (s.current && (s.current.position.x = -0.12 + p, s.current.scale.y = (x ? 0.75 : 1) * l), M.current && (M.current.position.x = 0.12 + p, M.current.scale.y = (x ? 0.75 : 1) * l), a.current && S.current) {
      const D = g === "skeptical", A = g === "engaged" || g === "positive";
      a.current.rotation.z = D ? -0.26 : A ? 0.12 : -0.06, S.current.rotation.z = D ? 0.26 : A ? -0.12 : 0.06, a.current.position.y = D ? 1.48 : A ? 1.51 : 1.49, S.current.position.y = D ? 1.48 : A ? 1.51 : 1.49;
    }
    if (k.current) {
      const D = o ? Pe(c) : null, A = o ? D !== null ? D : e : 0, H = k.current.userData.open ?? 0, J = H + (A - H) * 0.35;
      k.current.userData.open = J, k.current.scale.x = (g === "engaged" || g === "positive") && !o ? 1.25 : 0.9, k.current.scale.y = 0.28 + J * 2.3, k.current.position.y = 1.23 - J * 0.035;
    }
  }), /* @__PURE__ */ U("group", { ref: r, position: [0, -0.15, 0], children: [
    /* @__PURE__ */ U("mesh", { position: [0, 0.62, 0], children: [
      /* @__PURE__ */ m("capsuleGeometry", { args: [0.34, 0.72, 12, 24] }),
      /* @__PURE__ */ m("meshStandardMaterial", { color: i.coat, roughness: 0.48, metalness: 0.04 })
    ] }),
    /* @__PURE__ */ U("mesh", { position: [0, 0.78, 0.16], scale: [0.7, 0.9, 0.2], children: [
      /* @__PURE__ */ m("sphereGeometry", { args: [0.22, 24, 12] }),
      /* @__PURE__ */ m("meshStandardMaterial", { color: i.shirt, roughness: 0.5 })
    ] }),
    /* @__PURE__ */ U("group", { ref: u, children: [
      /* @__PURE__ */ U("mesh", { position: [0, 1.32, 0], children: [
        /* @__PURE__ */ m("sphereGeometry", { args: [0.33, 48, 32] }),
        /* @__PURE__ */ m("meshStandardMaterial", { color: i.skin, roughness: 0.6 })
      ] }),
      /* @__PURE__ */ U("mesh", { position: [0, 1.63, -0.015], scale: i.hairScale, children: [
        /* @__PURE__ */ m("sphereGeometry", { args: [0.34, 48, 24] }),
        /* @__PURE__ */ m("meshStandardMaterial", { color: i.hair, roughness: 0.72 })
      ] }),
      /* @__PURE__ */ U("mesh", { position: [0, 1.09, 0], children: [
        /* @__PURE__ */ m("cylinderGeometry", { args: [0.16, 0.2, 0.22, 32] }),
        /* @__PURE__ */ m("meshStandardMaterial", { color: i.skin, roughness: 0.62 })
      ] }),
      /* @__PURE__ */ U("mesh", { ref: s, position: [-0.12, 1.38, 0.28], children: [
        /* @__PURE__ */ m("sphereGeometry", { args: [0.035, 18, 12] }),
        /* @__PURE__ */ m("meshStandardMaterial", { color: "#141820" })
      ] }),
      /* @__PURE__ */ U("mesh", { ref: M, position: [0.12, 1.38, 0.28], children: [
        /* @__PURE__ */ m("sphereGeometry", { args: [0.035, 18, 12] }),
        /* @__PURE__ */ m("meshStandardMaterial", { color: "#141820" })
      ] }),
      /* @__PURE__ */ U("mesh", { ref: a, position: [-0.12, 1.49, 0.3], scale: [1.4, 0.18, 0.16], children: [
        /* @__PURE__ */ m("boxGeometry", { args: [0.1, 0.035, 0.025] }),
        /* @__PURE__ */ m("meshStandardMaterial", { color: i.hair, roughness: 0.65 })
      ] }),
      /* @__PURE__ */ U("mesh", { ref: S, position: [0.12, 1.49, 0.3], scale: [1.4, 0.18, 0.16], children: [
        /* @__PURE__ */ m("boxGeometry", { args: [0.1, 0.035, 0.025] }),
        /* @__PURE__ */ m("meshStandardMaterial", { color: i.hair, roughness: 0.65 })
      ] }),
      i.glasses && /* @__PURE__ */ U("group", { position: [0, 1.38, 0.305], children: [
        /* @__PURE__ */ U("mesh", { position: [-0.12, 0, 0], scale: [1.2, 0.78, 0.08], children: [
          /* @__PURE__ */ m("torusGeometry", { args: [0.055, 6e-3, 8, 24] }),
          /* @__PURE__ */ m("meshStandardMaterial", { color: "#27313d", roughness: 0.35 })
        ] }),
        /* @__PURE__ */ U("mesh", { position: [0.12, 0, 0], scale: [1.2, 0.78, 0.08], children: [
          /* @__PURE__ */ m("torusGeometry", { args: [0.055, 6e-3, 8, 24] }),
          /* @__PURE__ */ m("meshStandardMaterial", { color: "#27313d", roughness: 0.35 })
        ] }),
        /* @__PURE__ */ U("mesh", { position: [0, 0, 0], scale: [1, 0.2, 0.2], children: [
          /* @__PURE__ */ m("boxGeometry", { args: [0.12, 0.01, 0.01] }),
          /* @__PURE__ */ m("meshStandardMaterial", { color: "#27313d", roughness: 0.35 })
        ] })
      ] }),
      /* @__PURE__ */ U("mesh", { ref: k, position: [0, 1.23, 0.29], scale: [0.9, 0.28, 0.45], children: [
        /* @__PURE__ */ m("sphereGeometry", { args: [0.07, 24, 12] }),
        /* @__PURE__ */ m("meshStandardMaterial", { color: "#2a1220", roughness: 0.45 })
      ] })
    ] }),
    /* @__PURE__ */ U("mesh", { position: [-0.43, 0.66, 0], rotation: [0, 0, -0.32], children: [
      /* @__PURE__ */ m("capsuleGeometry", { args: [0.085, 0.62, 8, 18] }),
      /* @__PURE__ */ m("meshStandardMaterial", { color: i.skin, roughness: 0.58 })
    ] }),
    /* @__PURE__ */ U("mesh", { position: [0.43, 0.66, 0], rotation: [0, 0, 0.32], children: [
      /* @__PURE__ */ m("capsuleGeometry", { args: [0.085, 0.62, 8, 18] }),
      /* @__PURE__ */ m("meshStandardMaterial", { color: i.skin, roughness: 0.58 })
    ] }),
    /* @__PURE__ */ U("mesh", { position: [-0.14, -0.1, 0], children: [
      /* @__PURE__ */ m("capsuleGeometry", { args: [0.105, 0.62, 8, 18] }),
      /* @__PURE__ */ m("meshStandardMaterial", { color: "#1e2836", roughness: 0.54 })
    ] }),
    /* @__PURE__ */ U("mesh", { position: [0.14, -0.1, 0], children: [
      /* @__PURE__ */ m("capsuleGeometry", { args: [0.105, 0.62, 8, 18] }),
      /* @__PURE__ */ m("meshStandardMaterial", { color: "#1e2836", roughness: 0.54 })
    ] }),
    /* @__PURE__ */ U("mesh", { position: [0, -0.45, 0], rotation: [-Math.PI / 2, 0, 0], children: [
      /* @__PURE__ */ m("circleGeometry", { args: [0.72, 64] }),
      /* @__PURE__ */ m("meshStandardMaterial", { color: "#11141c", transparent: !0, opacity: 0.32 })
    ] })
  ] });
}
function nt({ developerControls: e }) {
  return ve(({ camera: t }) => {
    e || (t.position.set(0, 1.5, 2.2), t.lookAt(0, 1.4, 0));
  }), null;
}
class st extends ze {
  constructor(t) {
    super(t), this.state = { failed: !1 };
  }
  static getDerivedStateFromError() {
    return { failed: !0 };
  }
  componentDidCatch(t) {
    console.error("[AvatarScene] GLB load/render failed — falling back to procedural.", t);
  }
  render() {
    return this.state.failed ? /* @__PURE__ */ m(
      be,
      {
        amplitude: this.props.amplitude,
        persona: this.props.persona,
        status: this.props.status,
        visemeScheduleRef: this.props.visemeScheduleRef
      }
    ) : this.props.children;
  }
}
function it({
  avatarUrl: e = null,
  amplitude: t = 0,
  persona: n = null,
  status: c = "idle",
  visemeScheduleRef: r = null,
  developerControls: u = !1
}) {
  const s = $e(e);
  return /* @__PURE__ */ U(
    Fe,
    {
      camera: { position: [0, 1.5, 2.2], fov: 28 },
      style: { width: "100%", height: "100%" },
      children: [
        /* @__PURE__ */ m(nt, { developerControls: u }),
        /* @__PURE__ */ m("ambientLight", { intensity: 0.6 }),
        /* @__PURE__ */ m("directionalLight", { position: [2, 4, 2], intensity: 1.2 }),
        /* @__PURE__ */ m(Te, { preset: "studio" }),
        s ? /* @__PURE__ */ m(
          st,
          {
            amplitude: t,
            persona: n,
            status: c,
            visemeScheduleRef: r,
            children: /* @__PURE__ */ m(Be, { fallback: /* @__PURE__ */ m(be, { amplitude: t, persona: n, status: c, visemeScheduleRef: r }), children: /* @__PURE__ */ m(
              rt,
              {
                url: s,
                amplitude: t,
                status: c,
                persona: n,
                visemeScheduleRef: r
              }
            ) })
          },
          s
        ) : /* @__PURE__ */ m(be, { amplitude: t, persona: n, status: c, visemeScheduleRef: r }),
        u && /* @__PURE__ */ m(
          Ne,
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
function Re(e) {
  return e ? e.replace(/\/$/, "") : typeof import.meta < "u" ? "http://localhost:8000".replace(/\/$/, "") : "http://localhost:8000";
}
function Ce(e, t) {
  const n = Re(e), c = new URL(t, `${n}/`);
  return c.protocol = c.protocol === "https:" ? "wss:" : "ws:", c.toString();
}
function ot(e, t = "audio/wav") {
  const n = atob(e), c = new Uint8Array(n.length);
  for (let r = 0; r < n.length; r++) c[r] = n.charCodeAt(r);
  return new Blob([c], { type: t });
}
function ye() {
  return {
    sttMs: null,
    // mic-release → final transcript
    llmFirstTokenMs: null,
    // text.send → first LLM delta
    ttsMs: null,
    // pure TTS provider time on the first chunk
    ttsFirstAudioMs: null,
    // text.send → first audio chunk emitted by server (legacy)
    audioMs: null,
    // text.send → first audio chunk arrived in browser
    firstMouthP50Ms: null,
    // session p50 of `firstMouthMovement`
    firstMouthP95Ms: null
    // session p95 of `firstMouthMovement`
  };
}
function at({
  persona: e,
  personaId: t,
  apiBase: n,
  provider: c,
  voice: r,
  options: u,
  onTurn: s,
  onMetric: M,
  onStateChange: a,
  onError: S
} = {}) {
  const [k, f] = V(null), [i, g] = V(!1), [w, h] = V([]), [O, o] = V(!1), [I, x] = V(null), [l, p] = V(""), D = b(""), [A, H] = V("idle"), [J, q] = V(0), [Z, B] = V(ye), P = b(null), E = b([]), ee = b(null), Q = b(null), ae = b(null), z = b(null), L = b(0), R = b(/* @__PURE__ */ new Set()), $ = b(0), F = b([]), _ = N((y) => {
    H(y), a == null || a(y);
  }, [a]), j = N(() => {
    if (!Q.current) {
      const y = window.AudioContext || window.webkitAudioContext;
      Q.current = new y();
      const v = Q.current.createAnalyser();
      v.fftSize = 512, v.smoothingTimeConstant = 0.4, v.connect(Q.current.destination), ae.current = v, z.current = new Uint8Array(v.fftSize);
    }
    return Q.current.state === "suspended" && Q.current.resume().catch(() => {
    }), Q.current;
  }, []), te = N(() => {
    if ($.current) return;
    const y = z.current, v = () => {
      const K = ae.current;
      if (!K || R.current.size === 0) {
        $.current = 0, q(0);
        return;
      }
      K.getByteTimeDomainData(y);
      let T = 0;
      for (let G = 0; G < y.length; G++) {
        const d = (y[G] - 128) / 128;
        T += d * d;
      }
      const re = Math.sqrt(T / y.length);
      q(Math.min(1, re * 4)), $.current = requestAnimationFrame(v);
    };
    $.current = requestAnimationFrame(v);
  }, []), ne = N(async (y) => {
    var v;
    try {
      const K = j();
      if (!K) return;
      const re = await ot(y.audio_b64, y.mime || "audio/wav").arrayBuffer(), G = await K.decodeAudioData(re);
      if (G.duration < 0.01) return;
      const d = K.createBufferSource();
      d.buffer = G, d.connect(ae.current);
      const ue = K.currentTime, C = Math.max(ue + 0.02, L.current);
      d.start(C), L.current = C + G.duration, R.current.add(d);
      const X = Math.max(0, (C - ue) * 1e3), me = performance.now() + X;
      Array.isArray(E.current) || (E.current = []), E.current.push({
        turnId: y.turnId,
        chunkIdx: y.chunkIdx,
        subIdx: y.subIdx ?? 0,
        visemes: (v = y.visemes) != null && v.length ? y.visemes : [],
        audioStartedAt: me,
        durationMs: G.duration * 1e3
      });
      const Ue = performance.now(), je = setTimeout(() => {
        _("speaking"), B((le) => {
          if (le.audioMs) return le;
          const de = y.ttsFirstAudioMs || 0, Ie = Math.round(performance.now() - Ue);
          return { ...le, audioMs: de + Ie };
        }), te();
      }, X);
      F.current.push(je), d.onended = () => {
        if (R.current.delete(d), Array.isArray(E.current)) {
          const le = performance.now();
          E.current = E.current.filter(
            (de) => le < de.audioStartedAt + de.durationMs + 200
          );
        }
        R.current.size === 0 && (q(0), ee.current ? _("thinking") : (E.current = [], L.current = 0, _("idle")));
      };
    } catch (K) {
      console.error("[realtime] audio decode/schedule failed:", K);
    }
  }, [j, _, te]), ce = N(() => {
    try {
      j();
    } catch (y) {
      console.warn("[realtime] primeAudio:", y);
    }
  }, [j]), se = N(() => {
    var y;
    for (const v of R.current)
      try {
        v.onended = null, v.stop();
      } catch {
      }
    R.current.clear();
    for (const v of F.current) clearTimeout(v);
    F.current = [], L.current = 0, (y = P.current) == null || y.send(JSON.stringify({ type: "turn.cancel" })), E.current = [], q(0), _("listening");
  }, [_]);
  oe(() => {
    if (!e && !t) return;
    let y = !1, v = null;
    async function K() {
      x(null), g(!1), f(null), B(ye()), o(!1), p(""), _("idle");
      const T = await fetch(`${Re(n)}/v1/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          persona_id: t || (e == null ? void 0 : e.id),
          persona: e,
          provider: c,
          voice: r,
          options: u
        })
      });
      if (!T.ok) throw new Error(`Session create failed: HTTP ${T.status}`);
      const re = await T.json();
      y || (f(re), v = new WebSocket(Ce(n, re.websocket_url)), P.current = v, v.onopen = () => {
        y || g(!0);
      }, v.onclose = (G) => {
        y || (g(!1), G.code !== 1e3 && G.code !== 4404 && setTimeout(() => {
          y || K();
        }, 1500));
      }, v.onerror = () => {
        const G = "Realtime websocket failed";
        x(G), S == null || S(G);
      }, v.onmessage = (G) => {
        var ue;
        const d = JSON.parse(G.data);
        if (d.type === "ping") {
          v.send(JSON.stringify({ type: "pong" }));
          return;
        }
        if (d.type === "session.ready")
          f(d);
        else if (d.type === "transcript.final")
          ee.current = d.turnId, o(!0), p(""), B(ye()), h((C) => [...C, { role: "user", content: d.text }]), s == null || s({ role: "user", content: d.text });
        else if (d.type === "llm.delta")
          p((C) => {
            const X = C + d.text;
            return D.current = X, X;
          }), B((C) => C.llmFirstTokenMs ? C : { ...C, llmFirstTokenMs: d.llmFirstTokenMs || null });
        else if (d.type !== "viseme.batch") if (d.type === "tts.audio.chunk")
          B((C) => ({
            ...C,
            ttsMs: C.ttsMs ?? d.ttsGenerationMs ?? d.generationMs ?? null,
            ttsFirstAudioMs: C.ttsFirstAudioMs ?? d.ttsFirstAudioMs ?? null
          })), ne(d);
        else if (d.type === "tts.audio.schedule") {
          const C = E.current;
          if (Array.isArray(C) && Array.isArray(d.visemes)) {
            const X = C.find(
              (me) => me.turnId === d.turnId && me.chunkIdx === d.chunkIdx
            );
            X && (X.visemes = d.visemes, typeof d.duration_ms == "number" && (X.durationMs = d.duration_ms));
          }
        } else if (d.type === "tts.audio.error")
          console.warn("[realtime] tts chunk error:", d.message);
        else if (d.type === "avatar.state") {
          if (d.state === "speaking" || R.current.size > 0) return;
          _(d.state || "idle");
        } else if (d.type === "turn.complete")
          h((C) => [...C, { role: "assistant", content: d.text }]), s == null || s({ role: "assistant", content: d.text }), D.current = "", p(""), o(!1), ee.current = null, R.current.size === 0 && (E.current = [], q(0), L.current = 0, _("idle"));
        else if (d.type === "turn.cancelled") {
          const C = (ue = D.current) == null ? void 0 : ue.trim();
          C && h((X) => [...X, { role: "assistant", content: C + " ·· [stopped]" }]), D.current = "", p(""), o(!1), ee.current = null;
        } else if (d.type === "metrics") {
          const C = d.firstMouthMovement || {};
          B((X) => ({
            ...X,
            firstMouthP50Ms: C.p50Ms,
            firstMouthP95Ms: C.p95Ms
          })), M == null || M(d);
        } else d.type === "error" && (x(d.message), o(!1), S == null || S(d.message));
      });
    }
    return K().catch((T) => {
      y || (x(T.message), S == null || S(T.message));
    }), () => {
      y = !0, v && v.close(), P.current === v && (P.current = null);
      for (const T of R.current)
        try {
          T.onended = null, T.stop();
        } catch {
        }
      R.current.clear();
      for (const T of F.current) clearTimeout(T);
      F.current = [], L.current = 0;
    };
  }, [n, ne, S, M, a, s, u, e, t, c, _, r]);
  const W = N((y) => {
    const v = y == null ? void 0 : y.trim();
    !v || !P.current || P.current.readyState !== WebSocket.OPEN || (o(!0), _("thinking"), P.current.send(JSON.stringify({ type: "text.send", text: v })));
  }, [_]), Y = N((y) => {
    !y || !P.current || P.current.readyState !== WebSocket.OPEN || P.current.send(JSON.stringify({ type: "input_audio.append", audio_b64: y }));
  }, []), he = N(() => {
    !P.current || P.current.readyState !== WebSocket.OPEN || P.current.send(JSON.stringify({ type: "input_audio.commit" }));
  }, []), ie = N(() => {
    h([]), D.current = "", p(""), B(ye());
  }, []);
  return {
    sessionInfo: k,
    connected: i,
    history: w,
    loading: O,
    error: I,
    streamingReply: l,
    avatarStatus: A,
    amplitude: J,
    latency: Z,
    visemeScheduleRef: E,
    sendMessage: W,
    sendAudioChunk: Y,
    commitAudio: he,
    abortPlayback: se,
    clearHistory: ie,
    primeAudio: ce
  };
}
function ct({ onFinalTranscript: e, onInterimTranscript: t, engine: n = "webspeech" } = {}) {
  const [c, r] = V(!1), [u, s] = V(""), [M, a] = V(null), [S, k] = V(!0), [f, i] = V(null), g = b(null), w = b(null), h = b([]), O = b(0), o = b(0), I = b(0), x = b(!1), l = b(null), p = b(null), D = b(null), A = b(null), H = b(""), J = b("");
  oe(() => {
    const z = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!z) {
      k(!1);
      return;
    }
    const L = new z();
    L.continuous = !1, L.interimResults = !0;
    const R = typeof navigator < "u" && navigator.language || "en-US";
    L.lang = R.startsWith("en") ? R : "en-US", L.maxAlternatives = 3, L.onresult = ($) => {
      let F = "", _ = "";
      for (const te of $.results)
        te.isFinal ? _ += te[0].transcript : F += te[0].transcript;
      const j = performance.now();
      (F || _) && o.current && !x.current ? (x.current = !0, i(Math.round(j - o.current))) : (F || _) && !o.current && (I.current = j), F && (s(F), t == null || t(F)), _ && (s(""), e == null || e(_.trim()));
    }, L.onerror = ($) => {
      $.error !== "aborted" && a($.error), r(!1);
    }, L.onend = () => {
      r(!1), s(""), o.current && I.current && !x.current && (x.current = !0, i(
        Math.max(0, Math.round(I.current - o.current))
      ), I.current = 0);
    }, g.current = L;
  }, [e, t]);
  const q = N(async () => {
    try {
      const z = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 48e3,
          // Echo cancel keeps avatar TTS output from leaking into mic on the
          // next turn (critical when not using a headset).
          echoCancellation: !0,
          noiseSuppression: !0,
          // AGC was making accuracy worse over a session: the browser would
          // ramp gain on silence between words, then clip on the next syllable.
          // Whisper handles raw level fine on its own.
          autoGainControl: !1
        }
      });
      let L;
      try {
        L = new MediaRecorder(z, {
          mimeType: "audio/webm;codecs=opus",
          audioBitsPerSecond: 128e3
        });
      } catch {
        L = new MediaRecorder(z, { mimeType: "audio/webm" });
      }
      h.current = [], L.ondataavailable = (R) => {
        R.data.size > 0 && h.current.push(R.data);
      }, L.onstop = async () => {
        z.getTracks().forEach((R) => R.stop()), r(!1);
        try {
          const R = new Blob(h.current, { type: "audio/webm" });
          if (R.size < 6e3) {
            i(Math.round(performance.now() - o.current));
            return;
          }
          const $ = new FormData();
          $.append("audio", R, "speech.webm");
          const F = await fetch(`${Re()}/transcribe`, {
            method: "POST",
            body: $
          });
          if (!F.ok) throw new Error(`Transcription HTTP ${F.status}`);
          const _ = await F.json();
          i(Math.round(performance.now() - o.current));
          const j = (_.text || "").trim();
          j && !_.rejected && (e == null || e(j));
        } catch (R) {
          a(R.message);
        }
      }, w.current = L, L.start(), r(!0);
    } catch (z) {
      a(z.message), r(!1);
    }
  }, [e]), Z = N(async () => {
    try {
      const z = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: !0,
          noiseSuppression: !0,
          autoGainControl: !1
        }
      });
      p.current = z;
      const L = window.AudioContext || window.webkitAudioContext, R = new L();
      D.current = R;
      const _ = R.sampleRate / 16e3, j = new WebSocket(Ce(void 0, "/v1/stt/stream"));
      j.binaryType = "arraybuffer", l.current = j, H.current = "", j.onmessage = (se) => {
        let W;
        try {
          W = JSON.parse(se.data);
        } catch {
          return;
        }
        if (W.type === "stt.partial") {
          H.current = W.text || "";
          const Y = (J.current + " " + (W.text || "")).trim();
          s(Y), t == null || t(Y);
        } else if (W.type === "stt.final") {
          const Y = (W.text || "").trim();
          Y && (J.current = (J.current + " " + Y).trim()), H.current = "", s(J.current);
        } else W.type === "stt.error" && a(W.message || "Deepgram error");
      }, j.onerror = () => a("Deepgram WS error"), j.onclose = () => {
        r(!1);
      }, await new Promise((se, W) => {
        j.addEventListener("open", se, { once: !0 }), j.addEventListener("error", () => W(new Error("WS open failed")), { once: !0 });
      });
      const te = R.createMediaStreamSource(z), ne = R.createScriptProcessor(4096, 1, 1);
      A.current = ne, ne.onaudioprocess = (se) => {
        if (j.readyState !== WebSocket.OPEN) return;
        const W = se.inputBuffer.getChannelData(0), Y = Math.floor(W.length / _), he = new Int16Array(Y);
        for (let ie = 0; ie < Y; ie++) {
          const y = ie * _, v = Math.floor(y), K = Math.min(v + 1, W.length - 1), T = y - v, re = W[v] * (1 - T) + W[K] * T, G = Math.max(-1, Math.min(1, re));
          he[ie] = G < 0 ? G * 32768 : G * 32767;
        }
        j.send(he.buffer);
      }, te.connect(ne);
      const ce = R.createGain();
      ce.gain.value = 0, ne.connect(ce), ce.connect(R.destination), r(!0);
    } catch (z) {
      a(z.message), r(!1);
    }
  }, [e, t]), B = N(() => {
    var L, R, $, F;
    try {
      (L = l.current) == null || L.send(JSON.stringify({ type: "stop" }));
    } catch {
    }
    try {
      (R = A.current) == null || R.disconnect();
    } catch {
    }
    try {
      ($ = p.current) == null || $.getTracks().forEach((_) => _.stop());
    } catch {
    }
    try {
      (F = D.current) == null || F.close();
    } catch {
    }
    setTimeout(() => {
      var j;
      try {
        (j = l.current) == null || j.close();
      } catch {
      }
      const _ = (J.current + " " + (H.current || "")).trim();
      J.current = "", H.current = "", s(""), _ && (i(Math.round(performance.now() - o.current)), e == null || e(_));
    }, 700), A.current = null, p.current = null, D.current = null, r(!1);
  }, [e]), P = n === "deepgram", E = !P && (n === "whisper" || !g.current), ee = N(() => {
    if (!c) {
      if (a(null), i(null), O.current = performance.now(), o.current = 0, I.current = 0, x.current = !1, P) {
        Z();
        return;
      }
      if (E) {
        q();
        return;
      }
      g.current.start(), r(!0);
    }
  }, [c, q, Z, P, E]), Q = N(() => {
    var z, L;
    if (c) {
      if (o.current = performance.now(), P) {
        B();
        return;
      }
      if (E) {
        ((z = w.current) == null ? void 0 : z.state) === "recording" && w.current.stop();
        return;
      }
      (L = g.current) == null || L.stop();
    }
  }, [c, B, P, E]), ae = N(() => i(null), []);
  return {
    listening: c,
    interim: u,
    error: M,
    supported: S,
    sttLatencyMs: f,
    startListening: ee,
    stopListening: Q,
    resetSttLatency: ae
  };
}
function ut({
  active: e,
  onBargeIn: t,
  threshold: n = 0.06,
  holdMs: c = 140
}) {
  const r = b(t);
  r.current = t;
  const u = b({
    ctx: null,
    stream: null,
    analyser: null,
    data: null,
    raf: null,
    aboveSince: 0,
    fired: !1
  });
  oe(() => {
    if (!e) return;
    let s = !1;
    async function M() {
      try {
        const a = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: !0, noiseSuppression: !0, autoGainControl: !0 }
        });
        if (s) {
          a.getTracks().forEach((h) => h.stop());
          return;
        }
        const S = window.AudioContext || window.webkitAudioContext, k = new S(), f = k.createMediaStreamSource(a), i = k.createAnalyser();
        i.fftSize = 512, i.smoothingTimeConstant = 0.4, f.connect(i);
        const g = u.current;
        g.ctx = k, g.stream = a, g.analyser = i, g.data = new Uint8Array(i.frequencyBinCount), g.aboveSince = 0, g.fired = !1;
        const w = () => {
          var p;
          const h = u.current;
          if (!h.analyser || h.fired) return;
          h.analyser.getByteFrequencyData(h.data);
          const O = 2, o = Math.min(h.data.length, 64);
          let I = 0;
          for (let D = O; D < o; D++) I += h.data[D] ** 2;
          const x = Math.sqrt(I / (o - O)) / 255, l = performance.now();
          if (x > n) {
            if (h.aboveSince || (h.aboveSince = l), l - h.aboveSince >= c) {
              h.fired = !0, h.aboveSince = 0;
              try {
                (p = r.current) == null || p.call(r);
              } catch {
              }
              return;
            }
          } else
            h.aboveSince = 0;
          h.raf = requestAnimationFrame(w);
        };
        g.raf = requestAnimationFrame(w);
      } catch {
      }
    }
    return M(), () => {
      s = !0;
      const a = u.current;
      if (a.raf && cancelAnimationFrame(a.raf), a.raf = null, a.analyser = null, a.data = null, a.aboveSince = 0, a.fired = !1, a.ctx) {
        try {
          a.ctx.close();
        } catch {
        }
        a.ctx = null;
      }
      a.stream && (a.stream.getTracks().forEach((S) => S.stop()), a.stream = null);
    };
  }, [e, n, c]);
}
function lt({
  persona: e,
  personaId: t,
  apiBase: n,
  provider: c,
  voice: r,
  options: u,
  enableBargeIn: s = !0,
  onTurn: M,
  onMetric: a,
  onStateChange: S,
  onError: k
} = {}) {
  const f = at({
    persona: e,
    personaId: t,
    apiBase: n,
    provider: c,
    voice: r,
    options: u,
    onTurn: M,
    onMetric: a,
    onStateChange: S,
    onError: k
  }), i = ct({
    onFinalTranscript: (h) => {
      (e || t) && f.sendMessage(h);
    }
  }), g = N(() => {
    f.abortPlayback(), i.startListening();
  }, [f.abortPlayback, i.startListening]);
  ut({
    active: s && f.avatarStatus === "speaking" && !i.listening,
    onBargeIn: g
  });
  const w = N(() => {
    var h;
    (h = f.primeAudio) == null || h.call(f), i.startListening();
  }, [f.primeAudio, i.startListening]);
  return {
    history: f.history,
    sessionInfo: f.sessionInfo,
    connected: f.connected,
    streamingReply: f.streamingReply,
    loading: f.loading,
    error: f.error || i.error,
    latency: { ...f.latency, sttMs: i.sttLatencyMs },
    avatarStatus: i.listening ? "listening" : f.avatarStatus,
    amplitude: f.amplitude,
    visemeScheduleRef: f.visemeScheduleRef,
    listening: i.listening,
    interim: i.interim,
    voiceSupported: i.supported,
    sendMessage: (h) => (e || t) && f.sendMessage(h),
    sendAudioChunk: f.sendAudioChunk,
    commitAudio: f.commitAudio,
    startListening: w,
    stopListening: i.stopListening,
    primeAudio: f.primeAudio,
    abortPlayback: f.abortPlayback,
    clearHistory: f.clearHistory
  };
}
function gt({
  persona: e,
  personaId: t,
  apiBase: n,
  provider: c,
  voice: r,
  options: u,
  transport: s = "websocket",
  enableBargeIn: M = !0,
  onTurn: a,
  onMetric: S,
  onStateChange: k,
  onError: f,
  showControls: i = !0,
  avatarQuality: g = "high",
  debugHud: w = !1,
  className: h,
  style: O
}) {
  var I, x, l;
  const o = lt({
    persona: e,
    personaId: t,
    apiBase: n,
    provider: c,
    voice: r,
    options: u,
    enableBargeIn: M,
    onTurn: a,
    onMetric: S,
    onStateChange: k,
    onError: f
  });
  return oe(() => {
    var p;
    (p = o.primeAudio) == null || p.call(o);
  }, [o.primeAudio]), /* @__PURE__ */ U("div", { className: h, style: { width: "100%", height: "100%", position: "relative", ...O }, children: [
    /* @__PURE__ */ m(
      it,
      {
        avatarUrl: (e == null ? void 0 : e.avatarUrl) ?? ((x = (I = o.sessionInfo) == null ? void 0 : I.persona) == null ? void 0 : x.avatarUrl) ?? null,
        amplitude: o.amplitude,
        persona: e ?? ((l = o.sessionInfo) == null ? void 0 : l.persona),
        status: o.avatarStatus,
        visemeScheduleRef: o.visemeScheduleRef,
        quality: g
      }
    ),
    w && /* @__PURE__ */ U("div", { style: { position: "absolute", right: 16, top: 16, padding: "8px 10px", borderRadius: 8, background: "rgba(10,12,18,.78)", color: "#fff", font: "12px system-ui" }, children: [
      s,
      " · ",
      o.connected ? "connected" : "offline",
      " · P95 ",
      o.latency.firstMouthP95Ms ?? "--",
      "ms"
    ] }),
    i && /* @__PURE__ */ m("div", { style: { position: "absolute", left: 16, bottom: 16, display: "flex", gap: 8 }, children: /* @__PURE__ */ m(
      "button",
      {
        onMouseDown: o.startListening,
        onMouseUp: o.stopListening,
        onTouchStart: o.startListening,
        onTouchEnd: o.stopListening,
        disabled: !e || o.loading,
        style: {
          padding: "10px 14px",
          borderRadius: 999,
          border: "none",
          background: o.listening ? "#e23939" : "#3f7cc1",
          color: "#fff",
          fontWeight: 600,
          cursor: "pointer"
        },
        children: o.listening ? "🎙 Listening…" : "Hold to Speak"
      }
    ) })
  ] });
}
export {
  gt as AvatarEngine,
  it as AvatarScene,
  lt as useAvatarSession
};
//# sourceMappingURL=index.js.map
