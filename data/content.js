/* content.js — the parts of the page that are lists.
 *
 * Section prose, figures and the playground are written directly in
 * index.html so the page reads correctly with JavaScript disabled. Only the
 * agenda entries live here, because they are the part that grows.
 */

/* ——— Research agenda —————————————————————————————————————————————————
 * Three connected questions, not a list of techniques. Each `body` stays to
 * two sentences: this is an editorial column, read at speed.
 */
export const agenda = [
  {
    question: "What makes additional computation useful?",
    body:
      "Extra passes through one block are not uniformly valuable: sometimes they separate the leading candidate further, sometimes they redistribute probability among candidates that never lead, and sometimes they reverse the order. Which of these happens is a property of the state the computation starts from, and I want that property stated precisely enough to be measured before the computation is spent."
  },
  {
    question: "How does learning shape computation?",
    body:
      "Architecture fixes what is expressible; optimisation decides which of those possibilities is actually used. The same recurrent block can be learned into a sharpening operator or into a revising one depending on the objective and the data, and treating that geometry as part of the mechanism rather than as noise behind it seems the shortest route to an explanation."
  },
  {
    question: "Can learned mechanisms generalise beyond their training distributions?",
    body:
      "A mechanism identified in one setting is only interesting if it survives a shift. That requires saying what was identified — an invariant, not a behaviour — and then testing it where the distribution moves. Compositional generalisation is the sharpest such test, and for the same reason the place where explanations most often break."
  }
];
