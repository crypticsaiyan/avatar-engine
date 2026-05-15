/**
 * Property 1: Bug Condition — Persona Expression Is Visible Across Statuses
 *
 * Validates: Requirements 2.1, 2.2, 2.3, 2.5
 *
 * This test encodes the EXPECTED (correct) behaviour. On UNFIXED code it MUST
 * FAIL — the failure proves the bug exists. After the fix lands, this same
 * test MUST PASS — confirming the fix is correct.
 *
 * Scoped PBT: The bug is deterministic, so we enumerate the four shipped
 * persona ids and the four statuses rather than generating arbitrary strings.
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { expressionFor, AVATAR_STYLES, ARKIT_VISEME_MAP, ARKIT_VISEME_SHAPES, normaliseExpression, RECOGNISED_EXPRESSIONS } from "../AvatarScene.jsx";

// The four shipped persona ids (excluding "default")
const PERSONA_IDS = ["dr_chen", "dr_williams", "dr_patel", "dr_morrison"];
const STATUSES = ["idle", "listening", "thinking", "speaking"];

// Recognised expression keys that should be the ONLY outputs for known personas
const RECOGNISED_NON_NEUTRAL = new Set(["skeptical", "thinking", "engaged", "positive"]);

// Normalisation mapping for declared expressions that aren't directly recognised
// (mirrors the design's EXPRESSION_ALIASES + FALLBACK_EXPRESSION)
const EXPRESSION_ALIASES = { busy: "thinking" };
const FALLBACK_EXPRESSION = "engaged";
const RECOGNISED_EXPRESSIONS = new Set(["skeptical", "thinking", "engaged", "positive", "neutral"]);

function expectedRestingExpression(personaId) {
  const declared = AVATAR_STYLES[personaId]?.expression;
  if (RECOGNISED_EXPRESSIONS.has(declared) && declared !== "neutral") return declared;
  if (declared && EXPRESSION_ALIASES[declared]) return EXPRESSION_ALIASES[declared];
  return FALLBACK_EXPRESSION;
}

describe("Property 1: Bug Condition — Persona Expression Is Visible Across Statuses", () => {
  it("expressionFor never returns 'neutral' or an unrecognised key for a known persona", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...PERSONA_IDS),
        fc.constantFrom(...STATUSES),
        (personaId, status) => {
          const expr = expressionFor(status, { id: personaId });

          // Clause 2.1, 2.3: must be one of the four non-neutral recognised expressions
          expect(RECOGNISED_NON_NEUTRAL.has(expr)).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("idle and speaking resolve to the persona's resting expression after normalisation", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...PERSONA_IDS),
        fc.constantFrom("idle", "speaking"),
        (personaId, status) => {
          const expr = expressionFor(status, { id: personaId });
          const expected = expectedRestingExpression(personaId);

          // Clause 2.1 / 2.2: idle and speaking both use the persona's resting expression
          expect(expr).toBe(expected);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("listening always resolves to 'engaged' (clause 3.4)", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...PERSONA_IDS),
        (personaId) => {
          const expr = expressionFor("listening", { id: personaId });
          expect(expr).toBe("engaged");
        }
      ),
      { numRuns: 20 }
    );
  });

  it("thinking always resolves to 'thinking' (clause 3.5)", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...PERSONA_IDS),
        (personaId) => {
          const expr = expressionFor("thinking", { id: personaId });
          expect(expr).toBe("thinking");
        }
      ),
      { numRuns: 20 }
    );
  });
});


/**
 * Property 2: Preservation — Non-Expression Behaviour Is Unchanged
 *
 * Validates: Requirements 3.1, 3.4, 3.5, 3.6, 3.7
 *
 * These tests MUST PASS on the UNFIXED code. They lock in the baseline
 * behaviour that the fix must NOT change. DO NOT modify these tests to
 * make Property 1 pass.
 */

describe("Property 2: Preservation — Non-Expression Behaviour Is Unchanged", () => {
  /**
   * Property 2.A — Status overrides are persona-independent (clauses 3.4, 3.5)
   *
   * For all persona ids in AVATAR_STYLES plus arbitrary string|undefined|null ids,
   * assert expressionFor("listening", { id }) === "engaged"
   * and expressionFor("thinking", { id }) === "thinking"
   *
   * **Validates: Requirements 3.4, 3.5**
   */
  it("2.A: status overrides are persona-independent — listening → engaged, thinking → thinking", () => {
    const knownIds = Object.keys(AVATAR_STYLES);
    const arbitraryPersonaId = fc.oneof(
      fc.constantFrom(...knownIds),
      fc.string(),
      fc.constant(undefined),
      fc.constant(null)
    );

    fc.assert(
      fc.property(arbitraryPersonaId, (id) => {
        expect(expressionFor("listening", { id })).toBe("engaged");
        expect(expressionFor("thinking", { id })).toBe("thinking");
      }),
      { numRuns: 200 }
    );
  });

  /**
   * Property 2.B — Unknown persona falls back to default style (clause 3.7)
   *
   * For arbitrary persona ids NOT in AVATAR_STYLES, assert
   * expressionFor("idle", { id }) === "neutral"
   *
   * **Validates: Requirements 3.7**
   */
  it("2.B: unknown persona falls back to default style — idle → neutral", () => {
    const knownIds = new Set(Object.keys(AVATAR_STYLES));

    fc.assert(
      fc.property(
        fc.string().filter((s) => !knownIds.has(s)),
        (id) => {
          expect(expressionFor("idle", { id })).toBe("neutral");
        }
      ),
      { numRuns: 200 }
    );
  });

  /**
   * Property 2.C — AVATAR_STYLES table shape is preserved (clauses 3.6, 3.7)
   *
   * Every entry exposes skin, hair, coat, pants, shirt, shoes, glasses,
   * hairScale, expression — no key may be deleted by the fix.
   *
   * **Validates: Requirements 3.6, 3.7**
   */
  it("2.C: AVATAR_STYLES table shape is preserved — all required keys present", () => {
    const REQUIRED_KEYS = ["skin", "hair", "coat", "pants", "shirt", "shoes", "glasses", "hairScale", "expression"];

    fc.assert(
      fc.property(
        fc.constantFrom(...Object.keys(AVATAR_STYLES)),
        (styleKey) => {
          const entry = AVATAR_STYLES[styleKey];
          for (const key of REQUIRED_KEYS) {
            expect(entry).toHaveProperty(key);
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property 2.D — ARKIT_VISEME_MAP is byte-identical (clause 3.1)
   *
   * Snapshot the current ARKIT_VISEME_MAP object as a literal; after the fix
   * the export must deepEqual the snapshot.
   *
   * **Validates: Requirements 3.1**
   */
  it("2.D: ARKIT_VISEME_MAP is byte-identical to baseline snapshot", () => {
    const BASELINE_ARKIT_VISEME_MAP = {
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

    expect(ARKIT_VISEME_MAP).toEqual(BASELINE_ARKIT_VISEME_MAP);
  });

  /**
   * Property 2.E — ARKIT_VISEME_SHAPES membership is preserved (clause 3.1)
   *
   * Snapshot the current array sorted, then assert post-fix
   * [...ARKIT_VISEME_SHAPES].sort() equals the snapshot.
   *
   * **Validates: Requirements 3.1**
   */
  it("2.E: ARKIT_VISEME_SHAPES membership is preserved", () => {
    const BASELINE_ARKIT_VISEME_SHAPES_SORTED = [
      "cheekPuff",
      "cheekSquintLeft",
      "cheekSquintRight",
      "jawOpen",
      "mouthClose",
      "mouthDimpleLeft",
      "mouthDimpleRight",
      "mouthFunnel",
      "mouthLowerDownLeft",
      "mouthLowerDownRight",
      "mouthPressLeft",
      "mouthPressRight",
      "mouthPucker",
      "mouthRollLower",
      "mouthRollUpper",
      "mouthShrugLower",
      "mouthShrugUpper",
      "mouthSmileLeft",
      "mouthSmileRight",
      "mouthStretchLeft",
      "mouthStretchRight",
      "mouthUpperUpLeft",
      "mouthUpperUpRight",
      "tongueOut",
    ].sort();

    expect([...ARKIT_VISEME_SHAPES].sort()).toEqual(BASELINE_ARKIT_VISEME_SHAPES_SORTED);
  });
});


/**
 * Unit Tests for normaliseExpression, expressionFor, and AVATAR_STYLES table shape
 *
 * Validates: Requirements 2.1, 2.2, 2.3, 3.4, 3.5
 *
 * These are explicit example-based tests enumerated in design § Testing Strategy → Unit Tests.
 */

describe("Unit Tests: normaliseExpression", () => {
  it("returns 'skeptical' unchanged", () => {
    expect(normaliseExpression("skeptical")).toBe("skeptical");
  });

  it("returns 'thinking' unchanged", () => {
    expect(normaliseExpression("thinking")).toBe("thinking");
  });

  it("returns 'engaged' unchanged", () => {
    expect(normaliseExpression("engaged")).toBe("engaged");
  });

  it("returns 'positive' unchanged", () => {
    expect(normaliseExpression("positive")).toBe("positive");
  });

  it("returns 'neutral' unchanged", () => {
    expect(normaliseExpression("neutral")).toBe("neutral");
  });

  it("returns 'thinking' for 'busy' (alias)", () => {
    expect(normaliseExpression("busy")).toBe("thinking");
  });

  it("returns 'engaged' (fallback) for 'angry'", () => {
    expect(normaliseExpression("angry")).toBe("engaged");
  });

  it("returns 'engaged' (fallback) for empty string", () => {
    expect(normaliseExpression("")).toBe("engaged");
  });

  it("returns 'engaged' (fallback) for null", () => {
    expect(normaliseExpression(null)).toBe("engaged");
  });

  it("returns 'engaged' (fallback) for undefined", () => {
    expect(normaliseExpression(undefined)).toBe("engaged");
  });

  it("returns 'engaged' (fallback) for 42", () => {
    expect(normaliseExpression(42)).toBe("engaged");
  });

  it("returns 'engaged' (fallback) for an object", () => {
    expect(normaliseExpression({})).toBe("engaged");
  });
});

describe("Unit Tests: expressionFor", () => {
  const ALL_PERSONA_IDS = ["dr_chen", "dr_williams", "dr_patel", "dr_morrison"];

  describe("status overrides — listening → engaged, thinking → thinking", () => {
    for (const personaId of ALL_PERSONA_IDS) {
      it(`expressionFor("listening", { id: "${personaId}" }) === "engaged"`, () => {
        expect(expressionFor("listening", { id: personaId })).toBe("engaged");
      });

      it(`expressionFor("thinking", { id: "${personaId}" }) === "thinking"`, () => {
        expect(expressionFor("thinking", { id: personaId })).toBe("thinking");
      });
    }

    it('expressionFor("listening", null) === "engaged"', () => {
      expect(expressionFor("listening", null)).toBe("engaged");
    });

    it('expressionFor("thinking", null) === "thinking"', () => {
      expect(expressionFor("thinking", null)).toBe("thinking");
    });
  });

  describe("idle resolves to persona resting expression", () => {
    it('expressionFor("idle", { id: "dr_chen" }) === "skeptical"', () => {
      expect(expressionFor("idle", { id: "dr_chen" })).toBe("skeptical");
    });

    it('expressionFor("idle", { id: "dr_williams" }) === "positive"', () => {
      expect(expressionFor("idle", { id: "dr_williams" })).toBe("positive");
    });

    it('expressionFor("idle", { id: "dr_patel" }) === "engaged"', () => {
      expect(expressionFor("idle", { id: "dr_patel" })).toBe("engaged");
    });

    it('expressionFor("idle", { id: "dr_morrison" }) === "thinking"', () => {
      expect(expressionFor("idle", { id: "dr_morrison" })).toBe("thinking");
    });
  });

  describe("idle/speaking parity — speaking resolves same as idle for each persona", () => {
    for (const personaId of ALL_PERSONA_IDS) {
      it(`expressionFor("speaking", { id: "${personaId}" }) === expressionFor("idle", { id: "${personaId}" })`, () => {
        const idleExpr = expressionFor("idle", { id: personaId });
        const speakingExpr = expressionFor("speaking", { id: personaId });
        expect(speakingExpr).toBe(idleExpr);
      });
    }
  });

  describe("default style fallback for unknown persona", () => {
    it('expressionFor("idle", { id: "unknown" }) === "neutral"', () => {
      expect(expressionFor("idle", { id: "unknown" })).toBe("neutral");
    });

    it('expressionFor("idle", null) === "neutral"', () => {
      expect(expressionFor("idle", null)).toBe("neutral");
    });
  });
});

describe("Unit Tests: AVATAR_STYLES table — regression guard", () => {
  it("every entry's expression value is in RECOGNISED_EXPRESSIONS", () => {
    for (const [key, entry] of Object.entries(AVATAR_STYLES)) {
      expect(
        RECOGNISED_EXPRESSIONS.has(entry.expression),
        `AVATAR_STYLES.${key}.expression = "${entry.expression}" is not in RECOGNISED_EXPRESSIONS`
      ).toBe(true);
    }
  });
});
