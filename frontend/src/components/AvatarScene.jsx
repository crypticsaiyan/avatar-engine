import { useEffect, useRef, useState, Suspense, Component } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Environment, useGLTF } from "@react-three/drei";
import { Plane, Vector3, MeshStandardMaterial, Color } from "three";

const VISEMES = [
  "viseme_aa", "viseme_E", "viseme_I", "viseme_O", "viseme_U",
  "viseme_PP", "viseme_FF", "viseme_TH", "viseme_DD",
  "viseme_kk", "viseme_CH", "viseme_SS", "viseme_nn",
  "viseme_RR", "viseme_sil",
];

export const AVATAR_STYLES = {
  dr_chen: {
    // East Asian female — light warm skin, black hair
    skin: "#f0c8a0",
    hair: "#0d0d0d",
    coat: "#8b1a1a",   // deep crimson blazer
    pants: "#2a0e0e",  // near-black red-brown trousers
    shirt: "#ff6b35",  // accent orange blouse
    shoes: "#111111",
    glasses: true,
    hairScale: [1.05, 0.5, 0.86],
    expression: "skeptical",
  },
  dr_morrison: {
    // Older white male — ruddy fair skin, greying brown hair
    skin: "#e8c4a0",
    hair: "#7a6555",
    coat: "#1a2744",   // deep navy blazer
    pants: "#2e1e0e",  // dark espresso trousers
    shirt: "#f5ede0",  // warm ivory shirt
    shoes: "#1a0a00",
    glasses: false,
    hairScale: [0.92, 0.42, 0.82],
    expression: "thinking", // clause 1.3 / 2.3 — must be a recognised expression
  },
  dr_patel: {
    // South Asian male — warm brown skin, dark hair
    skin: "#c8845a",
    hair: "#130f0e",
    coat: "#1e4d2e",   // deep forest green blazer
    pants: "#0e2818",  // very dark green trousers
    shirt: "#f5e0b0",  // warm gold-cream shirt
    shoes: "#0a0a0a",
    glasses: true,
    hairScale: [0.88, 0.48, 0.78],
    expression: "engaged",
  },
  dr_williams: {
    // White female — warm medium skin, auburn hair
    skin: "#e0b090",
    hair: "#7a3010",
    coat: "#6b2080",   // vivid purple blazer — distinct from others
    pants: "#1a0828",  // deep plum trousers
    shirt: "#fce8d8",  // peach-cream undershirt — echoes accent
    shoes: "#1a1a1a",
    glasses: false,
    hairScale: [1.08, 0.52, 0.9],
    expression: "positive",
  },
  default: {
    skin: "#d8a47f",
    hair: "#222833",
    coat: "#2f5d72",
    pants: "#1f2937",
    shirt: "#dce8ef",
    shoes: "#1a1a1a",
    glasses: false,
    hairScale: [1.03, 0.55, 0.86],
    expression: "neutral",
  },
};

function useRenderableAvatarUrl(avatarUrl) {
  const [renderableUrl, setRenderableUrl] = useState(null);

  useEffect(() => {
    if (!avatarUrl) {
      setRenderableUrl(null);
      return;
    }
    let cancelled = false;
    async function validate() {
      try {
        const res = await fetch(avatarUrl, { method: "HEAD" });
        if (!cancelled) setRenderableUrl(res.ok ? avatarUrl : null);
      } catch {
        if (!cancelled) setRenderableUrl(null);
      }
    }
    validate();
    return () => { cancelled = true; };
  }, [avatarUrl]);

  return renderableUrl;
}

export const RECOGNISED_EXPRESSIONS = new Set(["skeptical", "thinking", "engaged", "positive", "neutral"]);
const EXPRESSION_ALIASES = { busy: "thinking" };
const FALLBACK_EXPRESSION = "engaged";

export function normaliseExpression(value) {
  if (RECOGNISED_EXPRESSIONS.has(value)) return value;
  if (value && EXPRESSION_ALIASES[value]) return EXPRESSION_ALIASES[value];
  return FALLBACK_EXPRESSION;
}

function pickStyle(persona) {
  const id = persona?.id;
  return (id && Object.hasOwn(AVATAR_STYLES, id)) ? AVATAR_STYLES[id] : AVATAR_STYLES.default;
}

export function expressionFor(status, persona) {
  // status overrides take precedence (clauses 3.4, 3.5)
  if (status === "listening") return "engaged";
  if (status === "thinking")  return "thinking";
  // idle AND speaking both resolve to the persona's resting expression
  // (clauses 2.1, 2.2, 2.5)
  return normaliseExpression(pickStyle(persona).expression);
}

// Both lookup helpers accept an array ref:
//   [{ turnId, chunkIdx, subIdx, visemes, audioStartedAt, durationMs }, ...]
//
// One TTS clause may produce multiple entries when streaming sub-chunks, all
// sharing (turnId, chunkIdx). Visemes (clip-relative seconds) live on the
// first sub-chunk after the matching `tts.audio.schedule` event arrives.
//
// The render loop:
//   1. finds the *currently playing* sub-chunk via [audioStartedAt, +dur]
//   2. looks up the clause anchor (subIdx === 0 for that turnId+chunkIdx)
//   3. computes elapsed seconds from the clause anchor and picks the active
//      viseme frame from anchor.visemes (which is in clause-relative time).

function _findActive(entries, now) {
  for (const s of entries) {
    const elapsed = (now - s.audioStartedAt) / 1000;
    if (elapsed < 0) continue;
    if (elapsed > s.durationMs / 1000 + 0.1) continue;
    return s;
  }
  return null;
}

function _findAnchor(entries, active) {
  if (!active) return null;
  if ((active.subIdx ?? 0) === 0) return active;
  return entries.find(
    (s) => s.turnId === active.turnId && s.chunkIdx === active.chunkIdx && (s.subIdx ?? 0) === 0,
  ) || active;
}

function activeVisemeKeyFromSchedule(scheduleRef) {
  const entries = scheduleRef?.current;
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const now = performance.now();
  const active = _findActive(entries, now);
  if (!active) return null;
  const anchor = _findAnchor(entries, active);
  if (!anchor || !anchor.visemes?.length) return null;
  const elapsedSec = (now - anchor.audioStartedAt) / 1000;
  for (const f of anchor.visemes) {
    if (elapsedSec >= f.t_start && elapsedSec < f.t_end) return f.viseme;
  }
  return null;
}

// Per-viseme mouth openness for the procedural avatar (no morph targets).
const VISEME_OPENNESS = {
  aa: 1.0, E: 0.65, I: 0.45, O: 0.9, U: 0.55,
  PP: 0.05, FF: 0.18, TH: 0.3, DD: 0.35, kk: 0.3,
  CH: 0.25, SS: 0.2, nn: 0.35, RR: 0.4, sil: 0.05,
};

function visemeOpennessFromSchedule(scheduleRef) {
  const entries = scheduleRef?.current;
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const now = performance.now();
  const active = _findActive(entries, now);
  if (!active) return null;
  const anchor = _findAnchor(entries, active);
  if (!anchor || !anchor.visemes?.length) return null;
  const elapsedSec = (now - anchor.audioStartedAt) / 1000;
  for (const f of anchor.visemes) {
    if (elapsedSec >= f.t_start && elapsedSec < f.t_end) return VISEME_OPENNESS[f.viseme] ?? 0.4;
  }
  return null;
}

function rememberRest(node) {
  if (!node.userData.restTransform) {
    node.userData.restTransform = {
      px: node.position.x,
      py: node.position.y,
      pz: node.position.z,
      rx: node.rotation.x,
      ry: node.rotation.y,
      rz: node.rotation.z,
      sx: node.scale.x,
      sy: node.scale.y,
      sz: node.scale.z,
    };
  }
  return node.userData.restTransform;
}

// ARKit 52 blendshape names (Streamoji, Apple ARKit, most mocap exporters).
// Maps a phoneme viseme to a weighted combination of ARKit blendshapes.
export const ARKIT_VISEME_MAP = {
  sil: {},
  aa:  { jawOpen: 0.85, cheekPuff: 0.08 },
  E:   { jawOpen: 0.35, mouthSmileLeft: 0.4, mouthSmileRight: 0.4,
         cheekSquintLeft: 0.3, cheekSquintRight: 0.3,
         mouthDimpleLeft: 0.2, mouthDimpleRight: 0.2 },
  I:   { jawOpen: 0.18, mouthStretchLeft: 0.45, mouthStretchRight: 0.45,
         cheekSquintLeft: 0.15, cheekSquintRight: 0.15 },
  O:   { jawOpen: 0.45, mouthFunnel: 0.65, mouthPucker: 0.25, cheekPuff: 0.18 },
  U:   { jawOpen: 0.22, mouthPucker: 0.75, cheekPuff: 0.12 },
  PP:  { mouthClose: 0.85, mouthRollLower: 0.25, mouthRollUpper: 0.25,
         mouthShrugLower: 0.15, mouthPressLeft: 0.45, mouthPressRight: 0.45 },
  FF:  { mouthLowerDownLeft: 0.45, mouthLowerDownRight: 0.45,
         mouthUpperUpLeft: 0.15, mouthUpperUpRight: 0.15 },
  TH:  { jawOpen: 0.18, tongueOut: 0.4 },
  DD:  { jawOpen: 0.25, mouthShrugUpper: 0.2, mouthShrugLower: 0.1 },
  kk:  { jawOpen: 0.28, mouthShrugUpper: 0.1 },
  CH:  { jawOpen: 0.22, mouthFunnel: 0.5, mouthPucker: 0.15 },
  SS:  { jawOpen: 0.12, mouthStretchLeft: 0.3, mouthStretchRight: 0.3,
         mouthDimpleLeft: 0.1, mouthDimpleRight: 0.1 },
  nn:  { jawOpen: 0.18, mouthShrugUpper: 0.18 },
  RR:  { jawOpen: 0.25, mouthFunnel: 0.35, mouthPucker: 0.1 },
};

// Union of all ARKit blendshapes that ever appear in the viseme map (used to relax inactive shapes).
export const ARKIT_VISEME_SHAPES = Array.from(
  new Set(Object.values(ARKIT_VISEME_MAP).flatMap((m) => Object.keys(m))),
);

const RENDERER_DRIVEN_EXPRESSION_SHAPES = [
  "jawOpen", "mouthClose",
  "mouthSmileLeft", "mouthSmileRight",
  "mouthFrownLeft", "mouthFrownRight",
  "mouthDimpleLeft", "mouthDimpleRight",
  "cheekSquintLeft", "cheekSquintRight",
  "browDownLeft", "browDownRight",
  "browInnerUp", "browOuterUpLeft", "browOuterUpRight",
  "eyeBlinkLeft", "eyeBlinkRight",
];

const _rigCoverageWarnedUrls = new Set();

function auditRigCoverage(scene, url) {
  if (_rigCoverageWarnedUrls.has(url)) return;
  const present = new Set();
  scene.traverse((node) => {
    if (!node.isMesh || !node.morphTargetDictionary) return;
    for (const k of Object.keys(node.morphTargetDictionary)) present.add(k);
  });
  // Only warn for ARKit-capable rigs; legacy RPM rigs are expected to be missing these.
  const isARKit = present.has("jawOpen") || present.has("mouthClose") || present.has("eyeBlinkLeft");
  if (!isARKit) return;
  const missing = RENDERER_DRIVEN_EXPRESSION_SHAPES.filter((s) => !present.has(s));
  _rigCoverageWarnedUrls.add(url);
  if (missing.length) {
    console.warn(
      `[AvatarScene] ${url} is missing expression blendshapes: ${missing.join(", ")}. ` +
      `The renderer will skip writes to these shapes; persona expressions may appear partial or flat.`,
    );
  }
}

function driveBoneFace(node, openness, blinkVal, expr, t) {
  // Face-bone fallback for rigs without morph targets (legacy RPM bones).
  // Streamoji is morph-driven so this is a no-op on those nodes.
  const name = (node.name || "").toLowerCase();
  if (!/^jaw$/.test(name) && !/mouth corner|eyelid|eyebrow|eyeball/.test(name)) return;

  const rest = rememberRest(node);
  const speech = Math.max(0, Math.min(1, openness || 0));
  const skeptical = expr === "skeptical";
  const engaged = expr === "engaged" || expr === "positive";
  const isLeft = /\.l(_|$)|left/.test(name);

  if (name === "jaw") { node.rotation.x = rest.rx + speech * 0.32; return; }
  if (name.includes("mouth corner")) {
    const side = isLeft ? -1 : 1;
    node.position.x = rest.px + side * speech * 0.005 + (engaged ? side * 0.004 : 0);
    node.position.y = rest.py + (engaged ? 0.006 : skeptical ? -0.004 : 0);
    return;
  }
  if (name.includes("eyelid")) { node.scale.y = Math.max(0.12, rest.sy * (1 - blinkVal * 0.85)); return; }
  if (name.includes("eyebrow")) {
    node.position.y = rest.py + (skeptical ? -0.01 : engaged ? 0.008 : 0);
    node.rotation.z = rest.rz + (skeptical ? (isLeft ? -0.09 : 0.09) : 0);
    return;
  }
  if (name.includes("eyeball")) { node.rotation.y = rest.ry + Math.sin(t * 0.65) * 0.025; return; }
}

// Procedural body motion for Mixamo-style humanoid bones (Streamoji).
// Drives breathing, idle sway, head turn, gaze. Status-aware:
//   speaking  → subtle head bob on syllables + slight engagement lean
//   listening → head tilt forward, faster small head turns toward speaker
//   thinking  → head tilt sideways, slow micro-movements
//   idle      → breathing + slow sway
function driveBoneBody(node, status, speech, expr, t) {
  const raw = node.name || "";
  if (!/^(Hips|Spine|Spine1|Spine2|Neck|Head|LeftShoulder|RightShoulder|LeftEye|RightEye)$/.test(raw)) return;
  const rest = rememberRest(node);
  const speaking = status === "speaking";
  const listening = status === "listening";
  const thinking = status === "thinking";
  const skeptical = expr === "skeptical";
  const engaged = expr === "engaged" || expr === "positive";

  const breath = Math.sin(t * 1.2);          // ~0.5Hz chest rise
  const sway = Math.sin(t * 0.45);           // slow whole-body sway
  const microHead = Math.sin(t * 0.7) * 0.5 + Math.sin(t * 1.9) * 0.3; // noisy head idle

  switch (raw) {
    case "Hips":
      node.position.y = rest.py + breath * 0.004;
      node.rotation.y = rest.ry + sway * 0.02;
      break;
    case "Spine":
    case "Spine1":
      node.rotation.x = rest.rx + breath * 0.012 + (listening ? -0.04 : skeptical ? 0.02 : 0);
      break;
    case "Spine2":
      node.rotation.x = rest.rx + breath * 0.008;
      node.rotation.y = rest.ry + sway * 0.012;
      break;
    case "Neck":
      node.rotation.x = rest.rx + (listening ? -0.06 : thinking ? 0.04 : 0) + (speaking ? speech * 0.05 : 0);
      node.rotation.y = rest.ry + microHead * (listening ? 0.04 : 0.018);
      node.rotation.z = rest.rz + (thinking ? 0.08 : skeptical ? -0.03 : 0);
      break;
    case "Head":
      // Speech nod: head dips slightly on every mouth-open peak — gives lip sync extra life.
      node.rotation.x = rest.rx + (speaking ? speech * 0.06 - 0.02 : 0) + (thinking ? 0.05 : 0);
      node.rotation.y = rest.ry + microHead * (listening ? 0.06 : 0.025) + (engaged ? 0.02 : 0);
      node.rotation.z = rest.rz + (thinking ? 0.04 : skeptical ? -0.02 : 0);
      break;
    case "LeftShoulder":
      node.rotation.z = rest.rz + breath * 0.006;
      break;
    case "RightShoulder":
      node.rotation.z = rest.rz - breath * 0.006;
      break;
    case "LeftEye":
    case "RightEye":
      // Saccadic gaze: jumps every ~2s with smooth glide between targets.
      node.rotation.y = rest.ry + Math.sin(t * 0.55) * 0.06 + Math.sin(t * 2.3) * 0.015;
      node.rotation.x = rest.rx + Math.sin(t * 0.37) * 0.025;
      break;
  }
}

// Clip everything below hip level so the full-body GLB appears as half-body (bust/torso up).
// Streamoji avatars: feet y≈0, hips y≈0.98, chest y≈1.35, head y≈1.6.
const HALF_BODY_PLANE = new Plane(new Vector3(0, 1, 0), -0.98);

function AvatarModel({ url, amplitude, status, persona, visemeScheduleRef }) {
  const { scene } = useGLTF(url);
  const { gl } = useThree();
  const blinkRef = useRef({ next: 3, active: false, t0: 0 });

  useEffect(() => {
    gl.localClippingEnabled = true;
    const style = pickStyle(persona);
    // Replace watermarked clothing textures with clean solid-color materials.
    // Streamoji_Body / Head / Hair / Teeth / Eyes are watermark-free — keep as-is.
    const coatMat = new MeshStandardMaterial({
      color: new Color(style.coat),
      roughness: 0.7, metalness: 0.05,
      clippingPlanes: [HALF_BODY_PLANE],
    });
    const pantsMat = new MeshStandardMaterial({
      color: new Color(style.pants || "#1f2937"),
      roughness: 0.75, metalness: 0.0,
      clippingPlanes: [HALF_BODY_PLANE],
    });
    const shirtMat = new MeshStandardMaterial({
      color: new Color(style.shirt || "#dce8ef"),
      roughness: 0.8, metalness: 0.0,
      clippingPlanes: [HALF_BODY_PLANE],
    });
    const shoesMat = new MeshStandardMaterial({
      color: new Color(style.shoes || "#1a1a1a"),
      roughness: 0.6, metalness: 0.1,
      clippingPlanes: [HALF_BODY_PLANE],
    });
    const OUTFIT_MAT = {
      Streamoji_Outfit_Top: coatMat,
      Streamoji_Outfit_Bottom: pantsMat,
      Streamoji_Outfit_Footwear: shoesMat,
      Streamoji_Hands: shirtMat,
    };
    scene.traverse((node) => {
      if (!node.isMesh) return;
      const replacement = OUTFIT_MAT[node.name];
      if (replacement) {
        node.userData._origMat = node.material;
        node.material = replacement;
        return;
      }
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of mats) {
        if (mat) mat.clippingPlanes = [HALF_BODY_PLANE];
      }
    });
    auditRigCoverage(scene, url);
    return () => {
      coatMat.dispose();
      pantsMat.dispose();
      shirtMat.dispose();
      shoesMat.dispose();
      scene.traverse((node) => {
        if (!node.isMesh) return;
        if (node.userData._origMat) {
          node.material = node.userData._origMat;
          delete node.userData._origMat;
          return;
        }
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (const mat of mats) { if (mat) mat.clippingPlanes = []; }
      });
    };
  }, [scene, gl, persona, url]);

  useFrame(({ clock }, dt) => {
    const t = clock.getElapsedTime();
    const b = blinkRef.current;

    let blinkVal = 0;
    if (!b.active && t > b.next) { b.active = true; b.t0 = t; }
    if (b.active) {
      const td = t - b.t0;
      if (td < 0.08)       blinkVal = td / 0.08;
      else if (td < 0.18)  blinkVal = 1 - (td - 0.08) / 0.10;
      else { b.active = false; b.next = t + 3 + Math.random() * 2; }
    }

    const visemeFrame = status === "speaking" ? activeVisemeKeyFromSchedule(visemeScheduleRef) : null;
    const activeViseme = visemeFrame ? `viseme_${visemeFrame}` : null;
    const boneOpenness = status === "speaking"
      ? (visemeOpennessFromSchedule(visemeScheduleRef) ?? amplitude)
      : 0;
    const lerpAlpha = Math.min(1, dt * 18); // ~55ms time-constant smoothing
    const expr = expressionFor(status, persona);

    const arkitTargets = visemeFrame && ARKIT_VISEME_MAP[visemeFrame] ? ARKIT_VISEME_MAP[visemeFrame] : null;

    scene.traverse((node) => {
      driveBoneBody(node, status, boneOpenness, expr, t);
      driveBoneFace(node, boneOpenness, blinkVal, expr, t);

      if (!node.isMesh || !node.morphTargetDictionary) return;
      const d = node.morphTargetDictionary;
      const inf = node.morphTargetInfluences;

      // --- ARKit 52 blendshapes (Streamoji + most modern avatars) ---
      // Two-tier drive: phoneme schedule (preferred) → live amplitude (when no schedule).
      // We deliberately do NOT pulse a synthetic mouth without audio — that just
      // makes the avatar mouth-flap during the thinking phase before TTS arrives.
      const isARKit = d.jawOpen !== undefined || d.mouthClose !== undefined || d.eyeBlinkLeft !== undefined;
      if (isARKit) {
        // Only drive mouth when there is actual audio (schedule frame OR live amplitude).
        const hasSignal = status === "speaking" && (arkitTargets || amplitude > 0.02);

        const skeptical = expr === "skeptical";
        const thinking  = expr === "thinking";
        const smiling   = expr === "engaged" || expr === "positive";

        // Persona expression targets — applied every frame, every status (clauses 2.1, 2.2, 2.5)
        const personaTargets = {
          browDownLeft:     skeptical ? 0.45 : 0,
          browDownRight:    skeptical ? 0.45 : 0,
          browInnerUp:      thinking  ? 0.30 : 0,
          browOuterUpLeft:  smiling   ? 0.25 : 0,
          browOuterUpRight: smiling   ? 0.25 : 0,
          mouthFrownLeft:   skeptical ? 0.35 : 0,   // raised from 0.20 (clause 2.5)
          mouthFrownRight:  skeptical ? 0.35 : 0,   // raised from 0.20 (clause 2.5)
          mouthSmileLeft:   smiling   ? 0.28 : 0,
          mouthSmileRight:  smiling   ? 0.28 : 0,
          mouthDimpleLeft:  smiling   ? 0.25 : 0,
          mouthDimpleRight: smiling   ? 0.25 : 0,
          cheekSquintLeft:  smiling   ? 0.30 : 0,
          cheekSquintRight: smiling   ? 0.30 : 0,
        };

        // Drive viseme-mapped shapes first (preserves clauses 3.1 / 3.2 exactly).
        for (const shape of ARKIT_VISEME_SHAPES) {
          const idx = d[shape];
          if (idx === undefined) continue;
          let visemeTarget = 0;
          if (hasSignal) {
            if (arkitTargets && arkitTargets[shape] !== undefined) {
              visemeTarget = arkitTargets[shape];
            } else if (shape === "jawOpen") {
              visemeTarget = amplitude * 0.7;
            }
          }
          // For shapes that ALSO carry a persona expression, blend with Math.max.
          // Result: viseme wins when its target is high, persona wins when viseme
          // is silent or near-zero (clause 2.2).
          const target = personaTargets[shape] !== undefined
            ? Math.max(visemeTarget, personaTargets[shape])
            : visemeTarget;
          inf[idx] = inf[idx] + (target - inf[idx]) * lerpAlpha;
        }

        // Drive expression-only shapes (not in ARKIT_VISEME_SHAPES) every frame.
        for (const [shape, target] of Object.entries(personaTargets)) {
          if (ARKIT_VISEME_SHAPES.includes(shape)) continue; // already handled above
          const idx = d[shape];
          if (idx === undefined) continue;
          inf[idx] = inf[idx] + (target - inf[idx]) * lerpAlpha;
        }

        if (d.eyeBlinkLeft  !== undefined) inf[d.eyeBlinkLeft]  = blinkVal;
        if (d.eyeBlinkRight !== undefined) inf[d.eyeBlinkRight] = blinkVal;
        return;
      }

      // --- Legacy Oculus / RPM `viseme_*` morph targets ---
      if (activeViseme) {
        for (const v of VISEMES) {
          if (d[v] === undefined) continue;
          const target = v === activeViseme ? 1.0 : 0.0;
          inf[d[v]] = inf[d[v]] + (target - inf[d[v]]) * lerpAlpha;
        }
      } else if (status === "speaking" && amplitude > 0) {
        for (const v of VISEMES) {
          if (d[v] === undefined || v === "viseme_aa" || v === "viseme_O") continue;
          inf[d[v]] = inf[d[v]] + (0 - inf[d[v]]) * lerpAlpha;
        }
        if (d.viseme_aa !== undefined) inf[d.viseme_aa] = amplitude;
        if (d.viseme_O  !== undefined) inf[d.viseme_O]  = amplitude * 0.6;
      } else {
        for (const v of VISEMES) {
          if (d[v] === undefined) continue;
          inf[d[v]] = inf[d[v]] + (0 - inf[d[v]]) * lerpAlpha;
        }
      }

      if (d.eyeBlink_L !== undefined) inf[d.eyeBlink_L] = blinkVal;
      if (d.eyeBlink_R !== undefined) inf[d.eyeBlink_R] = blinkVal;
      if (d.browDown_L !== undefined) inf[d.browDown_L] = expr === "skeptical" ? 0.35 : 0;
      if (d.browDown_R !== undefined) inf[d.browDown_R] = expr === "skeptical" ? 0.35 : 0;
      if (d.mouthSmile_L !== undefined) inf[d.mouthSmile_L] = expr === "engaged" ? 0.18 : 0;
      if (d.mouthSmile_R !== undefined) inf[d.mouthSmile_R] = expr === "engaged" ? 0.18 : 0;
    });
  });

  return <primitive object={scene} />;
}

function ProceduralAvatar({ amplitude, persona, status, visemeScheduleRef }) {
  const rootRef = useRef();
  const headRef = useRef();
  const leftEyeRef = useRef();
  const rightEyeRef = useRef();
  const leftBrowRef = useRef();
  const rightBrowRef = useRef();
  const mouthRef = useRef();
  const blinkRef = useRef({ next: 2.5, active: false, t0: 0 });
  const style = pickStyle(persona);
  const expression = expressionFor(status, persona);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const blink = blinkRef.current;
    const speaking = status === "speaking";
    const listening = status === "listening";
    const thinking = status === "thinking";
    let blinkScale = 1;

    if (!blink.active && t > blink.next) { blink.active = true; blink.t0 = t; }
    if (blink.active) {
      const td = t - blink.t0;
      if (td < 0.07) blinkScale = 1 - td / 0.07;
      else if (td < 0.17) blinkScale = (td - 0.07) / 0.10;
      else { blink.active = false; blink.next = t + 2.4 + Math.random() * 2.2; }
    }

    if (rootRef.current) {
      rootRef.current.position.y = Math.sin(t * 0.8) * 0.02;
      rootRef.current.rotation.y = Math.sin(t * (listening ? 0.9 : 0.35)) * (listening ? 0.08 : 0.04);
      rootRef.current.rotation.z = thinking ? Math.sin(t * 1.4) * 0.02 : 0;
    }
    if (headRef.current) {
      headRef.current.rotation.x = expression === "skeptical" ? -0.03 : 0;
      headRef.current.rotation.y = listening ? Math.sin(t * 1.6) * 0.025 : Math.sin(t * 0.55) * 0.012;
      headRef.current.rotation.z = expression === "skeptical" ? -0.045 : expression === "engaged" || expression === "positive" ? 0.025 : 0;
    }
    const gaze = Math.sin(t * 0.7) * 0.018 + Math.sin(t * 2.1) * 0.006;
    if (leftEyeRef.current) {
      leftEyeRef.current.position.x = -0.12 + gaze;
      leftEyeRef.current.scale.y = (thinking ? 0.75 : 1) * blinkScale;
    }
    if (rightEyeRef.current) {
      rightEyeRef.current.position.x = 0.12 + gaze;
      rightEyeRef.current.scale.y = (thinking ? 0.75 : 1) * blinkScale;
    }
    if (leftBrowRef.current && rightBrowRef.current) {
      const skeptical = expression === "skeptical";
      const engaged = expression === "engaged" || expression === "positive";
      leftBrowRef.current.rotation.z = skeptical ? -0.26 : engaged ? 0.12 : -0.06;
      rightBrowRef.current.rotation.z = skeptical ? 0.26 : engaged ? -0.12 : 0.06;
      leftBrowRef.current.position.y = skeptical ? 1.48 : engaged ? 1.51 : 1.49;
      rightBrowRef.current.position.y = skeptical ? 1.48 : engaged ? 1.51 : 1.49;
    }
    if (mouthRef.current) {
      const visemeOpen = speaking ? visemeOpennessFromSchedule(visemeScheduleRef) : null;
      const target = speaking
        ? (visemeOpen !== null ? visemeOpen : amplitude)
        : 0;
      // smooth toward target so the mouth moves rather than snapping
      const prev = mouthRef.current.userData.open ?? 0;
      const open = prev + (target - prev) * 0.35;
      mouthRef.current.userData.open = open;
      mouthRef.current.scale.x = (expression === "engaged" || expression === "positive") && !speaking ? 1.25 : 0.9;
      mouthRef.current.scale.y = 0.28 + open * 2.3;
      mouthRef.current.position.y = 1.23 - open * 0.035;
    }
  });

  return (
    <group ref={rootRef} position={[0, -0.15, 0]}>
      <mesh position={[0, 0.62, 0]}>
        <capsuleGeometry args={[0.34, 0.72, 12, 24]} />
        <meshStandardMaterial color={style.coat} roughness={0.48} metalness={0.04} />
      </mesh>
      <mesh position={[0, 0.78, 0.16]} scale={[0.7, 0.9, 0.2]}>
        <sphereGeometry args={[0.22, 24, 12]} />
        <meshStandardMaterial color={style.shirt} roughness={0.5} />
      </mesh>

      <group ref={headRef}>
        <mesh position={[0, 1.32, 0]}>
          <sphereGeometry args={[0.33, 48, 32]} />
          <meshStandardMaterial color={style.skin} roughness={0.6} />
        </mesh>
        <mesh position={[0, 1.63, -0.015]} scale={style.hairScale}>
          <sphereGeometry args={[0.34, 48, 24]} />
          <meshStandardMaterial color={style.hair} roughness={0.72} />
        </mesh>
        <mesh position={[0, 1.09, 0]}>
          <cylinderGeometry args={[0.16, 0.2, 0.22, 32]} />
          <meshStandardMaterial color={style.skin} roughness={0.62} />
        </mesh>

        <mesh ref={leftEyeRef} position={[-0.12, 1.38, 0.28]}>
          <sphereGeometry args={[0.035, 18, 12]} />
          <meshStandardMaterial color="#141820" />
        </mesh>
        <mesh ref={rightEyeRef} position={[0.12, 1.38, 0.28]}>
          <sphereGeometry args={[0.035, 18, 12]} />
          <meshStandardMaterial color="#141820" />
        </mesh>
        <mesh ref={leftBrowRef} position={[-0.12, 1.49, 0.3]} scale={[1.4, 0.18, 0.16]}>
          <boxGeometry args={[0.1, 0.035, 0.025]} />
          <meshStandardMaterial color={style.hair} roughness={0.65} />
        </mesh>
        <mesh ref={rightBrowRef} position={[0.12, 1.49, 0.3]} scale={[1.4, 0.18, 0.16]}>
          <boxGeometry args={[0.1, 0.035, 0.025]} />
          <meshStandardMaterial color={style.hair} roughness={0.65} />
        </mesh>
        {style.glasses && (
          <group position={[0, 1.38, 0.305]}>
            <mesh position={[-0.12, 0, 0]} scale={[1.2, 0.78, 0.08]}>
              <torusGeometry args={[0.055, 0.006, 8, 24]} />
              <meshStandardMaterial color="#27313d" roughness={0.35} />
            </mesh>
            <mesh position={[0.12, 0, 0]} scale={[1.2, 0.78, 0.08]}>
              <torusGeometry args={[0.055, 0.006, 8, 24]} />
              <meshStandardMaterial color="#27313d" roughness={0.35} />
            </mesh>
            <mesh position={[0, 0, 0]} scale={[1, 0.2, 0.2]}>
              <boxGeometry args={[0.12, 0.01, 0.01]} />
              <meshStandardMaterial color="#27313d" roughness={0.35} />
            </mesh>
          </group>
        )}
        <mesh ref={mouthRef} position={[0, 1.23, 0.29]} scale={[0.9, 0.28, 0.45]}>
          <sphereGeometry args={[0.07, 24, 12]} />
          <meshStandardMaterial color="#2a1220" roughness={0.45} />
        </mesh>
      </group>

      <mesh position={[-0.43, 0.66, 0]} rotation={[0, 0, -0.32]}>
        <capsuleGeometry args={[0.085, 0.62, 8, 18]} />
        <meshStandardMaterial color={style.skin} roughness={0.58} />
      </mesh>
      <mesh position={[0.43, 0.66, 0]} rotation={[0, 0, 0.32]}>
        <capsuleGeometry args={[0.085, 0.62, 8, 18]} />
        <meshStandardMaterial color={style.skin} roughness={0.58} />
      </mesh>

      <mesh position={[-0.14, -0.1, 0]}>
        <capsuleGeometry args={[0.105, 0.62, 8, 18]} />
        <meshStandardMaterial color="#1e2836" roughness={0.54} />
      </mesh>
      <mesh position={[0.14, -0.1, 0]}>
        <capsuleGeometry args={[0.105, 0.62, 8, 18]} />
        <meshStandardMaterial color="#1e2836" roughness={0.54} />
      </mesh>

      <mesh position={[0, -0.45, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.72, 64]} />
        <meshStandardMaterial color="#11141c" transparent opacity={0.32} />
      </mesh>
    </group>
  );
}

// Half-body framing for full-body Streamoji avatars: head + torso visible, hands out of frame.
// Streamoji humanoid: feet at y≈0, hip y≈1.0, chest y≈1.35, head y≈1.6.
function CameraRig({ developerControls }) {
  useFrame(({ camera }) => {
    if (developerControls) return;
    camera.position.set(0, 1.5, 2.2);
    camera.lookAt(0, 1.4, 0);
  });
  return null;
}

// Catches useGLTF load errors and falls back to placeholder.
// Re-keyed by url so a new persona retries even after a prior failure.
class AvatarErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) {
    console.error("[AvatarScene] GLB load/render failed — falling back to procedural.", error);
  }
  render() {
    if (this.state.failed) {
      return (
        <ProceduralAvatar
          amplitude={this.props.amplitude}
          persona={this.props.persona}
          status={this.props.status}
          visemeScheduleRef={this.props.visemeScheduleRef}
        />
      );
    }
    return this.props.children;
  }
}

export function AvatarScene({
  avatarUrl = null,
  amplitude = 0,
  persona = null,
  status = "idle",
  visemeScheduleRef = null,
  developerControls = false,
}) {
  const renderableAvatarUrl = useRenderableAvatarUrl(avatarUrl);

  return (
    <Canvas
      camera={{ position: [0, 1.5, 2.2], fov: 28 }}
      style={{ width: "100%", height: "100%" }}
    >
      <CameraRig developerControls={developerControls} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[2, 4, 2]} intensity={1.2} />
      <Environment preset="studio" />

      {renderableAvatarUrl ? (
        <AvatarErrorBoundary
          key={renderableAvatarUrl}
          amplitude={amplitude}
          persona={persona}
          status={status}
          visemeScheduleRef={visemeScheduleRef}
        >
          <Suspense fallback={<ProceduralAvatar amplitude={amplitude} persona={persona} status={status} visemeScheduleRef={visemeScheduleRef} />}>
            <AvatarModel
              url={renderableAvatarUrl}
              amplitude={amplitude}
              status={status}
              persona={persona}
              visemeScheduleRef={visemeScheduleRef}
            />
          </Suspense>
        </AvatarErrorBoundary>
      ) : (
        <ProceduralAvatar amplitude={amplitude} persona={persona} status={status} visemeScheduleRef={visemeScheduleRef} />
      )}

      {developerControls && (
        <OrbitControls
          enablePan={false}
          minDistance={0.8}
          maxDistance={4}
          target={[0, 1.5, 0]}
        />
      )}
    </Canvas>
  );
}
