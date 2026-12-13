/* content.js — the editable parts of the page.
 *
 * Everything here is text, not structure: sections, figures and the playground
 * are fixed in index.html, but the lists below are rendered into it. Changing a
 * sentence here changes the page; nothing else needs to be touched.
 *
 * NOTE ON PLACEHOLDERS
 * The research statement in S0/S1 and the evidence sections in S5 are written
 * directly in index.html so the page reads correctly with JavaScript disabled.
 * The entries below are the ones that grow over time (method, agenda, notes).
 */

/* ——— S6: method ——————————————————————————————————————————————
 * Five steps, in the order this project actually runs them. Keep each `text`
 * to one sentence; the pipeline is a strip, not a paragraph.
 */
export const method = [
  {
    name: "Observe",
    text: "Watch the intermediate states of a model that computes longer, rather than only its final answer."
  },
  {
    name: "Measure",
    text: "Replace a vague sense of change with a quantity: how far a distribution moves, and in which direction."
  },
  {
    name: "Explain",
    text: "Propose a mechanism that predicts the measurement, then look for the cases where it fails."
  },
  {
    name: "Intervene",
    text: "Change one thing in the state and check whether the predicted effect appears."
  },
  {
    name: "Evaluate",
    text: "Ask what the explanation buys: fewer loops, better calibration, or a cost that can be anticipated."
  }
];

/* ——— S7: agenda ——————————————————————————————————————————————
 * Three directions. `tags` render as a quiet inline list; they are pointers,
 * not a skills inventory. Descriptions are deliberately about open questions.
 */
export const agenda = [
  {
    question: "What makes additional computation useful?",
    body:
      "Extra passes through one block are not uniformly valuable: on some inputs they separate candidates further, on others they reverse an order, and on many they change nothing worth paying for. I want to know what in the state before a loop predicts which of these will happen, so that computation can be spent where it changes the answer.",
    tags: ["Recurrent models", "Adaptive inference", "Latent reasoning"]
  },
  {
    question: "How does learning shape the computation a model performs?",
    body:
      "Architecture sets what is possible; training decides what actually gets used. The same recurrence can be learned into a sharpening operator or into a revising one depending on the objective and the data. Treating optimisation geometry as part of the mechanism, rather than as a nuisance behind it, seems the shortest route to explaining why a network computes the way it does.",
    tags: ["Post-training", "Optimization geometry", "Learning dynamics"]
  },
  {
    question: "Can learned mechanisms be reused beyond their training distributions?",
    body:
      "A mechanism identified in one setting is only interesting if it transfers. That requires saying precisely what was identified — an invariant, not a behaviour — and then testing it where the distribution shifts. Compositional generalisation is the natural stress test for this, and for the same reason it is the place where explanations most often break.",
    tags: ["Compositional generalization", "Identifiability", "Distributional structure"]
  }
];

/* ——— S9: research notes —————————————————————————————————————
 * Short notes only, and only when there is a judgement in them. An empty array
 * is the intended state for V0.1: the page shows its empty-state sentence
 * instead of an empty list. Shape:
 *
 *   { date: "2025-03", title: "...", summary: "..." }
 */
export const notes = [];

/* ——— misc ————————————————————————————————————————————————————
 * `lastUpdated` stays null until there is a real date to publish; the page
 * then keeps the [YYYY-MM] placeholder. Set it to e.g. "2025-04" to replace it.
 */
export const lastUpdated = null;
