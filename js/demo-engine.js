/* demo-engine.js — deterministic demonstration backend for the looped-model playground.
 *
 * WHAT THIS IS
 * A hand-specified recurrence over four candidate tokens. It is not a trained
 * language model and it does not implement a Transformer. It exists so the
 * interaction and the visualisations can be validated before any real model is
 * attached to them. Every number shown in the interface comes from here.
 *
 * THE RECURRENCE
 *   z_0      = the readout state before any loop
 *   z_{l+1}  = M z_l
 *   p_l      = softmax(z_l / T_readout)
 * M is a small linear map. Three presets use different M so that the same kilo
 * of extra computation produces three qualitatively different outcomes:
 *
 *   refine      M scales coordinates unevenly, all diagonal -> the distribution
 *               only sharpens. The leading candidate never changes.
 *   revise      M additionally rotates a two-dimensional subspace -> one rival
 *               rises past another and then collapses. Leading candidate holds.
 *   reconsider  M rotates the leading candidate against a rival -> the leading
 *               candidate actually changes.
 *
 * Those are the three behaviours the interface has to be able to show. They are
 * chosen, not discovered; see models/README.md for what replaces this file.
 *
 * BACKEND INTERFACE (V0.2+)
 * Anything that implements
 *
 *   compute({ preset, params }) -> Promise<Run> | Run
 *
 * can replace this engine without touching the visualisation layer. See
 * installBackend() / resolveBackend() at the bottom of this file.
 */

export const CANDIDATES = [
  { id: "A", label: "A" },
  { id: "B", label: "B" },
  { id: "C", label: "C" },
  { id: "D", label: "D" }
];

/* ——— presets ————————————————————————————————————————————————
 * z0 and the diagonal gains are in logit units. `theta` is the rotation angle
 * in radians per loop; `pair` names the two indices that rotate against each
 * other. Numbers are fixed, not fitted to anything real.
 */
export const PRESETS = {
  refine: {
    id: "refine",
    name: "Committed",
    z0: [1.95, 1.42, 1.05, 0.58],
    gains: [1.205, 1.2, 1.195, 1.19],
    theta: 0,
    pair: null,
    blurb:
      "The initial state already separates the candidates. Loops amplify that separation and nothing else."
  },
  revise: {
    id: "revise",
    name: "Open",
    z0: [1.95, 1.45, 1.0, 0.58],
    gains: [1.14, 1.02, 1.02, 1.16],
    theta: (10 * Math.PI) / 180,
    pair: [1, 2],
    blurb:
      "Two rivals trade places mid-way and one is revoked. The leader never moves."
  },
  reconsider: {
    id: "reconsider",
    name: "Revisable",
    z0: [2.1, 1.3, 1.05, 0.52],
    gains: [1.04, 1.1, 1.04, 1.08],
    theta: (9 * Math.PI) / 180,
    pair: [0, 2],
    blurb: "The initial leader is rotated into a rival and loses. Rank order reverses."
  }
};

export const DEFAULT_PARAMS = {
  preset: "revise",
  complexity: 0.5,
  context: 0.6,
  distractor: 0.15,
  loops: 4,
  initial: "settled",
  readout: 1
};

export const LIMITS = {
  loops: { min: 1, max: 6 },
  readout: { min: 0.5, max: 2 },
  temperature: { min: 0.5, max: 2 }
};

const INIT_FACTOR = { unsettled: 0.62, settled: 1, committed: 1.42 };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/* ——— math primitives (exported: the UI needs two of them too) ——— */

export function softmax(z, temperature = 1) {
  const t = temperature > 0 ? temperature : 1e-6;
  let max = -Infinity;
  for (const v of z) if (v / t > max) max = v / t;
  const ex = z.map((v) => Math.exp(v / t - max));
  let sum = 0;
  for (const v of ex) sum += v;
  return ex.map((v) => v / sum);
}

export function totalVariation(p, q) {
  let s = 0;
  for (let i = 0; i < p.length; i += 1) s += Math.abs(p[i] - q[i]);
  return s / 2;
}

export function klDivergence(p, q) {
  let s = 0;
  for (let i = 0; i < p.length; i += 1) {
    if (p[i] > 0 && q[i] > 0) s += p[i] * Math.log(p[i] / q[i]);
  }
  return s;
}

/* Best temperature: the single T under which the reference distribution
 * squeezes closest to the target. Rank order is preserved for every T > 0, so
 * the residual after fitting is the part temperature cannot reach.
 */
export function bestTemperature(referenceLogits, target, { lo = 0.05, hi = 40, steps = 220 } = {}) {
  let best = { temperature: 1, kl: Infinity, tv: 1, probs: null };
  const evalAt = (T) => {
    const probs = softmax(referenceLogits, T);
    const kl = klDivergence(target, probs);
    return { temperature: T, kl, tv: totalVariation(target, probs), probs };
  };

  let prevT = lo;
  let prev = evalAt(lo);
  if (prev.kl < best.kl) best = prev;

  for (let i = 1; i <= steps; i += 1) {
    /* log spacing: temperature fits care about the small-T region */
    const T = lo * Math.pow(hi / lo, i / steps);
    const cur = evalAt(T);
    if (cur.kl < best.kl) best = cur;
    if (prev.kl < cur.kl) {
      /* bisect between prevT and T for a smoother readout value */
      let a = prevT;
      let b = T;
      let fa = prev.kl;
      for (let k = 0; k < 24; k += 1) {
        const m = (a + b) / 2;
        const fm = evalAt(m);
        if (fm.kl < best.kl) best = fm;
        if (fm.kl < fa) {
          b = m;
        } else {
          a = m;
          fa = fm.kl;
        }
      }
    }
    prevT = T;
    prev = cur;
  }
  return best;
}

/* ——— parameter mapping ——————————————————————————————————————
 * Each control has to move the distribution in a way that can be explained in
 * one sentence, and all of them have to leave the recurrence well behaved
 * (no blow-up, no NaN) across their full range. Defaults are chosen so every
 * factor below evaluates to exactly 1, which keeps the preset numbers above
 * reproducible.
 */
function buildSystem(params) {
  const preset = PRESETS[params.preset] || PRESETS.revise;
  const complexity = clamp(params.complexity, 0, 1);
  const context = clamp(params.context, 0, 1);
  const distractor = clamp(params.distractor, 0, 1);
  const init = INIT_FACTOR[params.initial] != null ? INIT_FACTOR[params.initial] : 1;

  /* How far apart the initial candidates already are.
   * Harder task -> closer candidates; more context -> more separated;
   * a committed initial state -> much more separated. */
  const contrast = clamp(
    (1 + 0.4 * (0.5 - complexity) + 0.3 * (context - 0.6)) * init,
    0.3,
    2.2
  );
  const mean = preset.z0.reduce((a, b) => a + b, 0) / preset.z0.length;
  const z0 = preset.z0.map((v) => mean + (v - mean) * contrast);

  /* Distractor feeds one consistent rival, so its effect is visible rather
   * than a generic blur. Measured against the 0.15 baseline, so the default
   * control position leaves the preset untouched. */
  z0[1] += 0.85 * (distractor - 0.15);

  /* Complexity also damps how far one loop moves the state: a harder task
   * takes more loops to decide anything. */
  const gainScale = 1 - 0.5 * (complexity - 0.5);
  const gains = preset.gains.map((g) => 1 + (g - 1) * gainScale);

  /* Context information damps the off-diagonal (revising) part of the map;
   * a distractor amplifies it. */
  const theta =
    preset.theta *
    clamp(1 - 0.55 * (context - 0.6), 0.3, 1.6) *
    clamp(1 + 0.5 * (distractor - 0.15), 0.7, 1.6);

  const n = z0.length;
  const M = Array.from({ length: n }, () => new Array(n).fill(0));

  if (preset.pair && Math.abs(theta) > 1e-6) {
    const [i, j] = preset.pair;
    const scale = Math.sqrt(gains[i] * gains[j]);
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    M[i][i] = scale * cos;
    M[i][j] = -scale * sin;
    M[j][i] = scale * sin;
    M[j][j] = scale * cos;
    for (let k = 0; k < n; k += 1) {
      if (k !== i && k !== j) M[k][k] = gains[k];
    }
  } else {
    for (let k = 0; k < n; k += 1) M[k][k] = gains[k];
  }

  return { z0, M, loops: clamp(Math.round(params.loops), LIMITS.loops.min, LIMITS.loops.max) };
}

function step(M, z) {
  const out = new Array(z.length);
  for (let i = 0; i < M.length; i += 1) {
    let s = 0;
    for (let j = 0; j < z.length; j += 1) s += M[i][j] * z[j];
    out[i] = s;
  }
  return out;
}

/* Principal coordinates of the state trajectory, for anything that wants to
 * draw the state rather than the probabilities. Fixed basis so the picture does
 * not jump as parameters move. */
function project(z) {
  const [a, b, c, d] = z;
  return { x: a - c, y: b - d };
}

/* ——— the run —————————————————————————————————————————————————
 * Returns everything the visualisation layer is allowed to know:
 *   candidates   ids and labels
 *   logits[l]    readout state at loop l, l = 0..loops (0 = before any loop)
 *   probabilities[l]  softmax(logits[l] / readout temperature)
 *   hidden[l]    projected state, for a state-space view
 *   final        index, id, probability
 *   source       "synthetic" until a real backend is installed
 */
export function runDemo(params) {
  const p = { ...DEFAULT_PARAMS, ...params };
  const { z0, M, loops } = buildSystem(p);
  const readout = clamp(p.readout, LIMITS.readout.min, LIMITS.readout.max);

  const logits = [z0.slice()];
  const hidden = [project(z0)];
  let z = z0.slice();
  for (let l = 0; l < loops; l += 1) {
    z = step(M, z);
    logits.push(z.slice());
    hidden.push(project(z));
  }

  const probabilities = logits.map((row) => softmax(row, readout));
  const finalRow = probabilities[probabilities.length - 1];
  let top = 0;
  for (let i = 1; i < finalRow.length; i += 1) if (finalRow[i] > finalRow[top]) top = i;

  return {
    source: "synthetic",
    preset: p.preset,
    loops,
    params: { ...p, readout },
    candidates: CANDIDATES.map((c, i) => ({ ...c, index: i })),
    logits,
    probabilities,
    hidden,
    final: { index: top, id: CANDIDATES[top].id, probability: finalRow[top] }
  };
}

/* ——— pluggable backend ————————————————————————————————————————
 * A trained Mini LoopLM can be registered at runtime:
 *
 *   import { installBackend } from "./demo-engine.js";
 *   installBackend(async ({ params }) => ({
 *     source: "model",
 *     loops: params.loops,
 *     candidates: [...],
 *     logits: [[...], ...],
 *     probabilities: [[...], ...],
 *     hidden: [[{x, y}], ...],
 *     final: { index, id, probability }
 *   }));
 *
 * The shape above is the contract. Nothing in visualizations.js or
 * playground.js needs to change — only the notice text, which is chosen from
 * `source`. models/README.md describes the same contract for a served model.
 */
let installed = null;

export function installBackend(fn) {
  installed = typeof fn === "function" ? fn : null;
  return installed != null;
}

export function resolveBackend() {
  if (installed) return installed;
  const global = typeof window !== "undefined" ? window.LOOPLM_BACKEND : null;
  if (typeof global === "function") return global;
  return null;
}

export async function computeRun(params) {
  const p = { ...DEFAULT_PARAMS, ...params };
  const backend = resolveBackend();
  if (backend) {
    try {
      const res = await backend({ params: { ...p } });
      if (res && Array.isArray(res.logits) && res.logits.length > 0) {
        return {
          source: res.source || "model",
          preset: p.preset,
          loops: res.loops != null ? res.loops : p.loops,
          params: { ...p },
          candidates: (res.candidates || CANDIDATES).map((c, i) => ({ ...c, index: i })),
          logits: res.logits,
          probabilities: res.probabilities,
          hidden: res.hidden || [],
          final: res.final
        };
      }
    } catch (err) {
      /* A failing backend must not take the page down. Fall back, and say so
       * in the console rather than pretending the numbers are real. */
      if (typeof console !== "undefined") {
        console.warn("[loop-lm] backend failed, using synthetic demo backend", err);
      }
    }
  }
  return runDemo(p);
}
