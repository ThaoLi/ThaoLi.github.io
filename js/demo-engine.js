/* demo-engine.js — task-conditioned recurrent computation.
 *
 * WHAT THIS IS
 * A hand-designed, fully deterministic recurrent block. It is not a trained
 * language model and it is not a simulation of one. It exists so that every
 * number the playground shows can be traced back to one line of arithmetic.
 *
 * THE TASK
 * Four candidate tokens A, B, C, D. The input is a chain of relations
 *
 *     A → B → C → D
 *
 * Starting from the first token, follow `steps` relations. Which token comes
 * next? The answer is the token reached after that many hops.
 *
 * THE RECURRENCE
 *   h_0      initial state
 *   Δ_t      = F_θ(h_t, c) − h_t        displacement proposed by the block
 *   h_{t+1}  = h_t + η_t · Δ_t          task-conditioned recurrence
 *
 * F_θ is shared: the same weights, the same equations, at every loop, and it is
 * recomputed from the *current* state each time. η_t is the update multiplier
 * for loop t (0 freezes the state, 1 reproduces the plain recurrence).
 *
 * STATE (6 components)
 *   h[0..3]  candidate scores, one per token. These are read out directly as
 *            logits, so the state *is* the prediction, pre-softmax.
 *   h[4]     relation budget u ≥ 0 — how many input relations the block still
 *            expects to spend. Seeded with the task depth, drawn down as the
 *            block propagates. It is what makes the task register at all: with
 *            no budget left, no mass moves along the edges.
 *   h[5]     consolidation c ∈ [−3, 3] — accumulates progress through that
 *            budget and raises the contrast gain, so a forming preference
 *            sharpens once the relations have been spent.
 *
 * Only h[0..3] are ever read out as predictions. h[4] and h[5] are read by the
 * block, and shown in the network panel because they are computed.
 *
 * The block contains no reference to the correct answer. It can overshoot,
 * stall, or lock onto a wrong candidate; those outcomes are reported as they
 * occur, and nothing in the rendering layer promises otherwise.
 */

/* ——— vocabulary and task ——————————————————————————————————— */

export const CANDIDATES = [
  { id: "A", index: 0 },
  { id: "B", index: 1 },
  { id: "C", index: 2 },
  { id: "D", index: 3 }
];

export const CHAIN = ["A", "B", "C", "D"];

const EDGES = [
  [0, 1],
  [1, 2],
  [2, 3]
];

export const LIMITS = {
  steps: { min: 1, max: 3, step: 1 },
  loops: { min: 1, max: 6, step: 1 },
  eta: { min: 0, max: 2, step: 0.05 },
  /* 0.30 is the smallest value at which the leading candidate still leads: with
   * four candidates a leading probability below 0.25 cannot exist, and near it
   * the ordering becomes noise. */
  confidence: { min: 0.3, max: 0.9, step: 0.01 }
};

export const DEFAULTS = {
  steps: 2,
  confidence: 0.45,
  loops: 4,
  etas: [1, 1, 1, 1, 1, 1]
};

/* Row-stochastic transition implied by the input relations: from a token, mass
 * moves to its successor. The final token has no outgoing relation, so its
 * mass stays where it is. */
export const ADJACENCY = (() => {
  const adj = [];
  for (let i = 0; i < CANDIDATES.length; i += 1) {
    const row = new Array(CANDIDATES.length).fill(0);
    const out = EDGES.filter((edge) => edge[0] === i);
    if (out.length) {
      out.forEach((edge) => {
        row[edge[1]] += 1 / out.length;
      });
    } else {
      row[i] = 1;
    }
    adj.push(row);
  }
  return adj;
})();

/* The block's fixed weights — identical at every loop, and the numbers the
 * network panel draws its connection widths from. */
export const WEIGHTS = {
  transfer: 0.85, // largest share of a candidate's score one relation may move
  relBias: 3.2, // relation gate offset: how freely mass moves when dispersion is nominal
  relSlope: 5.0, // how strongly dispersion opens the relation gate
  relMid: 0.75, // normalised entropy at which the gate sits at its midpoint
  gainBase: 0.6, // contrast gain with no consolidation
  gainBoost: 0.3, // extra contrast gain at full consolidation
  gainMix: 0.6, // how far the block moves toward the renormalised profile
  ampRate: 0.5, // consolidation per loop, per unit of progress through the task
  stateCap: 12
};

const DIM = CANDIDATES.length + 2;
const LN4 = Math.log(CANDIDATES.length);

/* ——— small numeric helpers ————————————————————————————————— */

export function softmax(logits) {
  const max = Math.max.apply(null, logits);
  const exps = logits.map((v) => Math.exp(v - max));
  const total = exps.reduce((a, b) => a + b, 0);
  return exps.map((v) => v / total);
}

export function logSoftmax(logits) {
  const max = Math.max.apply(null, logits);
  const logTotal =
    Math.log(logits.map((v) => Math.exp(v - max)).reduce((a, b) => a + b, 0)) + max;
  return logits.map((v) => v - logTotal);
}

/* Shannon entropy in nats. */
export function entropyOf(probabilities) {
  return probabilities.reduce((sum, p) => (p > 0 ? sum - p * Math.log(p) : sum), 0);
}

/* …normalised by its maximum, i.e. by the uniform distribution over K tokens. */
export function normalisedEntropy(probabilities) {
  return entropyOf(probabilities) / LN4;
}

export function totalVariation(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += Math.abs(a[i] - b[i]);
  return sum / 2;
}

export function klDivergence(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] > 0) sum += a[i] * Math.log(a[i] / Math.max(b[i], 1e-12));
  }
  return sum;
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

export function rankingOf(probabilities) {
  return probabilities
    .map((p, i) => ({ index: i, probability: p }))
    .sort((a, b) => b.probability - a.probability || a.index - b.index)
    .map((entry) => entry.index);
}

/* ——— task definition ——————————————————————————————————————— */

export function solveTask(steps) {
  const k = clamp(Math.round(steps), LIMITS.steps.min, LIMITS.steps.max);
  const startIndex = 0;
  const path = [startIndex];
  for (let i = 0; i < k; i += 1) path.push(ADJACENCY[path[path.length - 1]].indexOf(1));
  const targetIndex = path[path.length - 1];
  return {
    steps: k,
    startIndex,
    startId: CANDIDATES[startIndex].id,
    targetIndex,
    targetId: CANDIDATES[targetIndex].id,
    path: path.map((i) => CANDIDATES[i].id),
    prompt: `${CANDIDATES[startIndex].id} → ${path
      .slice(1)
      .map((i) => CANDIDATES[i].id)
      .join(" → ")}`
  };
}

/* Initial scores, calibrated so that the leading candidate carries exactly the
 * requested probability and the remaining candidates stay equal to each other.
 *
 *   z_j = log(p / (1 − p)) + logsumexp(z_other)
 *
 * This changes the state the recurrence actually starts from — it is not a
 * rescaling of the displayed output — and the other candidates keep their
 * relative preferences (all equal, here).
 */
export function initialScores(confidence, leaderIndex = 0) {
  const p = clamp(confidence, LIMITS.confidence.min, LIMITS.confidence.max);
  const rest = new Array(CANDIDATES.length).fill(0);
  const others = rest.filter((_, i) => i !== leaderIndex);
  const logSumExpOthers = Math.log(others.reduce((sum, v) => sum + Math.exp(v), 0));
  const leader = Math.log(p / (1 - p)) + logSumExpOthers;
  const scores = rest.slice();
  scores[leaderIndex] = leader;
  return scores;
}

/* The state the recurrence starts from. The relation budget is seeded with the
 * task depth, so a deeper task begins with more relations left to spend; the
 * consolidation level starts neutral. */
export function initialState(confidence, steps) {
  const scores = initialScores(confidence, 0);
  const depth = clamp(Math.round(steps || 1), LIMITS.steps.min, LIMITS.steps.max);
  return scores.slice(0, DIM).concat([depth, 0]);
}

/* ——— the shared block ——————————————————————————————————————— */

/* F_θ(h, c) — the same function, called once per loop with the current state.
 * It reads that state only: it cannot look up the answer, and it is not told
 * how many loops have already run. `depth` enters solely through the budget
 * stored in h[4] and is used only to express progress as a fraction. */
export function blockInto(h, depth) {
  const w = WEIGHTS;
  const scores = h.slice(0, CANDIDATES.length);
  const budget = Math.max(0, h[4]);
  const consolidation = clamp(h[5], -3, 3);
  const taskDepth = Math.max(1, depth == null ? 1 : depth);

  const probabilities = softmax(scores);
  const dispersion = normalisedEntropy(probabilities);

  /* (1) the relation gate: open while the current distribution is dispersed,
   *     and only as long as there is budget left to spend. */
  const gateOpen = clamp(sigmoid(w.relBias + w.relSlope * (dispersion - w.relMid)), 0, 1);
  const relationGate = clamp(w.transfer * gateOpen * Math.min(1, budget), 0, 1);

  /* (2) propagate mass along the input relations. What arrives at candidate j is
   *     Σ_i ADJ[i][j] · z_i — the incoming edges, not the outgoing ones. */
  const propagated = scores.map((v, j) => {
    let incoming = 0;
    for (let i = 0; i < CANDIDATES.length; i += 1) incoming += ADJACENCY[i][j] * scores[i];
    return v + relationGate * (incoming - v);
  });

  /* (3) contrast, renormalised so that the shape of the profile changes rather
   *     than only its overall scale. */
  const mean = propagated.reduce((a, b) => a + b, 0) / propagated.length;
  const deviations = propagated.map((v) => v - mean);
  const rms =
    Math.sqrt(deviations.reduce((sum, d) => sum + d * d, 0) / deviations.length) + 1e-9;
  const gain = w.gainBase + w.gainBoost * sigmoid(consolidation);
  const shaped = propagated.map(
    (v, j) => (1 - w.gainMix) * v + w.gainMix * (mean + (gain * deviations[j]) / rms)
  );

  /* (4) the gates update from what the block has just done. */
  const nextBudget = Math.max(0, budget - relationGate);
  const progress = clamp(1 - nextBudget / taskDepth, 0, 1);
  const nextConsolidation = clamp(consolidation + w.ampRate * (progress - 0.5), -3, 3);

  return {
    next: shaped
      .map((v) => clamp(v, -w.stateCap, w.stateCap))
      .concat([nextBudget, nextConsolidation]),
    internals: {
      dispersion,
      gateOpen,
      relationGate,
      propagated,
      mean,
      rms,
      gain,
      shaped,
      budget,
      nextBudget,
      progress,
      consolidation,
      nextConsolidation
    }
  };
}

/* F_θ alone, for callers that only want the next state. */
export function block(h, depth) {
  return blockInto(h, depth).next;
}

/* ——— one full run ————————————————————————————————————————— */

function snapshot(h, depth) {
  const logits = h.slice(0, CANDIDATES.length);
  const probabilities = softmax(logits);
  const ranking = rankingOf(probabilities);
  const probe = blockInto(h, depth);
  return {
    hidden: h.slice(),
    logits,
    probabilities,
    ranking,
    leader: ranking[0],
    maxProbability: probabilities[ranking[0]],
    entropy: normalisedEntropy(probabilities),
    budget: Math.max(0, h[4]),
    remainingRelations: Math.max(0, h[4]),
    progress: probe.internals.progress,
    gates: {
      relation: probe.internals.relationGate,
      consolidation: sigmoid(clamp(h[5], -3, 3))
    }
  };
}

export function computeRun(params = {}) {
  const steps = clamp(
    Math.round(params.steps == null ? DEFAULTS.steps : params.steps),
    LIMITS.steps.min,
    LIMITS.steps.max
  );
  const confidence = clamp(
    params.confidence == null ? DEFAULTS.confidence : params.confidence,
    LIMITS.confidence.min,
    LIMITS.confidence.max
  );
  const loops = clamp(
    Math.round(params.loops == null ? DEFAULTS.loops : params.loops),
    LIMITS.loops.min,
    LIMITS.loops.max
  );

  const supplied = Array.isArray(params.etas) ? params.etas : [];
  const etas = [];
  for (let t = 0; t < loops; t += 1) {
    const raw = supplied[t] == null ? (params.eta == null ? 1 : params.eta) : supplied[t];
    etas.push(clamp(Number(raw) || 0, LIMITS.eta.min, LIMITS.eta.max));
  }

  const task = solveTask(steps);
  let h = initialState(confidence, steps);
  const initial = snapshot(h, steps);
  const trace = [];

  for (let t = 0; t < loops; t += 1) {
    const eta = etas[t];
    const probe = blockInto(h, steps);
    const proposed = probe.next;
    const delta = proposed.map((v, i) => v - h[i]);
    const applied = delta.map((v) => eta * v);
    /* η = 0 leaves the state exactly where it is; anything else moves toward
     * the block's proposal, recomputed from the state this loop began with. */
    h = h.map((v, i) => (eta === 0 ? v : v + applied[i]));

    const state = snapshot(h, steps);
    const previousLeader = t === 0 ? initial.leader : trace[t - 1].leader;
    trace.push({
      loop: t + 1,
      eta,
      proposed,
      delta,
      applied,
      hidden: state.hidden,
      logits: state.logits,
      probabilities: state.probabilities,
      ranking: state.ranking,
      leader: state.leader,
      maxProbability: state.maxProbability,
      entropy: state.entropy,
      budget: state.budget,
      remainingRelations: state.remainingRelations,
      progress: state.progress,
      gates: state.gates,
      internals: probe.internals,
      changedLeader: state.leader !== previousLeader,
      displacement: Math.sqrt(applied.reduce((s, v) => s + v * v, 0))
    });
  }

  const last = trace[trace.length - 1];
  const final = {
    index: last.leader,
    id: CANDIDATES[last.leader].id,
    probability: last.maxProbability,
    ranking: last.ranking,
    correct: last.leader === task.targetIndex
  };

  return {
    source: "hand-designed recurrent block",
    task,
    params: { steps, confidence, loops, eta: etas[0], etas },
    candidates: CANDIDATES.map((c) => ({ ...c })),
    weights: { ...WEIGHTS, adjacency: ADJACENCY.map((row) => row.slice()) },
    initial,
    loops: trace,
    final,
    initialToFinal: {
      convergence: 1 - totalVariation(initial.probabilities, last.probabilities),
      revised: initial.leader !== last.leader
    }
  };
}

/* ——— backend substitution ————————————————————————————————————
 * A trained looped model can be dropped in later; everything downstream reads
 * this same trace shape. If the external backend throws or returns something
 * else, the hand-designed block is used and the substitution is reported.
 */

let backend = null;

export function installBackend(fn) {
  backend = typeof fn === "function" ? fn : null;
}

export function resolveBackend() {
  if (backend) return backend;
  if (typeof window !== "undefined" && typeof window.LOOPLM_BACKEND === "function") {
    return window.LOOPLM_BACKEND;
  }
  return null;
}

export function compute(params) {
  const external = resolveBackend();
  if (!external) return computeRun(params);
  try {
    const result = external(params);
    if (result && Array.isArray(result.loops) && result.initial) return result;
    throw new Error("backend returned an unexpected trace");
  } catch (error) {
    if (typeof console !== "undefined") {
      console.warn("External backend failed; falling back to the hand-designed block.", error);
    }
    return computeRun(params);
  }
}
