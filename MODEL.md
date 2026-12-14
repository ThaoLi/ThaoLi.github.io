# Recurrent lab V0.3.4

A hand-designed, task-conditioned mathematical circuit. It is not a trained language model or an empirical reconstruction of Ouro.

## State, context and shared update

The hidden state remains 12-dimensional: two four-dimensional memory banks `a, b` and a four-dimensional prediction-state bank `q`.

```
R = 0.5 [[1,1,1,1], [1,-1,1,-1], [1,1,-1,-1], [1,-1,-1,1]]
```

`R` is orthonormal. The actual input supplies a start-token one-hot vector `x`, a relation permutation transport matrix `T` (`T[edges[j], j] = 1`), and a hop instruction `d` in 1–3. Define `A = R T R^T` and `B = A - A^T = R (T - T^T) R^T`. All operations at a step read its current hidden state:

```
m = R T x       if d = 1
    A a         if d = 2
    A b         if d = 3

f_a = 0.15 (R T x - a)
f_b = 0.15 (A a - b)
f_q = -0.55 q + 0.55 tanh(q) + 0.20 B tanh(q) + 0.65 m
h_next = h + eta * [f_a, f_b, f_q]
z = 2 R^T q
p = softmax(z)
```

The first memory bank constructs a one-hop relation message; the second constructs a two-hop message from the current first bank. The instruction chooses the source to transport, not an answer supplied by an evaluator. The separate task evaluator labels predictions after computation. There is no loop-index dependence, noise, periodic forcing or behaviour-specific exception. The same fixed coefficients and prediction head are used for every step and input.

The coupling is now determined by the input relationships. Transporting a decoded activation forward uses `T`; transporting it through the inverse relation uses `T^T`. Their difference is encoded back into latent coordinates. This replaces the old arbitrary adjacency between latent coordinates. Changing the relation structure therefore changes the skew coupling naturally.

Final coefficients: leak **0.55**, memory **0.15**, feedback **0.55**, rotation **0.20**, context **0.65**, readout **2**. These were selected in a bounded search over 336 coefficient configurations, balancing early harm, stable refinement, correction, substantial late changes and recovery. Final accuracy was a diagnostic, not the optimisation objective. The supplied starting coefficients were tested before selection. No training was performed.

## Initialisation is unchanged

Both memory banks start at zero. For the requested strictly positive initial distribution `p0`, set `l = log(p0) - mean(log(p0))` and `q0 = R l / 2`. The unchanged head recovers `p0` to floating-point tolerance. Initial confidence still spans 25–99%; advanced remaining-candidate weights are normalised and blended toward equal shares when necessary to preserve the selected candidate as a co-leader. At 25%, all probabilities are exactly 0.25. These operations change the real initial state, not a displayed distribution. Confidence is not a boundary-distance estimate.

## Actual contributions and visual readout

The rotational contribution from prediction component `j` to update component `i` is exactly

```
0.20 * B[i][j] * tanh(q[j])
```

It is added to leakage, self-feedback and task-message contributions in `internals.contributions`. External task terms are recorded separately. Summing each internal contribution row and its external term reconstructs the actual update. `internals.rotationMatrix` exposes `B`; `rotated` is the actual coupled activation. The existing trace schema and rendering design remain compatible.

The network reads this updated contribution matrix, so it does not retain the old latent-neighbour connections. Dynamic readout paths remain `W_out[i,j] * hidden[8+j]`; faint dotted paths show fixed weights, and four distinct final paths encode actual probabilities. Correct-target markings do not determine emphasis. Contributions below magnitude 0.015 remain visually hidden while their exact values stay in the trace/tooltips. Existing colour scales, path-width mappings, chart, controls, animation scheduler and cached hover inspection are unchanged. All panels inspect one trace.

## Candidate-label symmetry

For a consistent four-candidate renaming `P`, the relation matrix becomes `P T P^T` and the encoded state transforms by `J = R P R^T`. For the 24 permutations of this four-candidate Hadamard representation, `J` is a signed permutation (with the constant component fixed). Elementwise odd `tanh` commutes with these signed permutations. Consequently `B` transforms to `J B J^T`, the memory and readout transform consistently, and the initial zero memories remain zero. This is a claim about the 24 candidate permutations, not arbitrary rotations of latent coordinates.

Direct recurrence tests relabelled the task, graph, complete initial distribution and outputs over all 24 permutations, including relation cycles not exposed by the public controls. Additional asymmetric-distribution and per-loop intervention tests used the same rule. No candidate-specific correction was added.

## Boundedness and limitations

For the exposed `eta` range 0–3, the memory coefficient `0.15 eta` lies in [0, 0.45]. Both memory updates are convex combinations of the current memory and an orthonormally transported vector. From zero initial memory and a unit-norm input, each memory-bank norm is at most one, including nonuniform per-loop interventions.

The readout linear factor `1 - 0.55 eta` lies in [-0.65, 1]. Since `||tanh(q)|| <= 2`, `||B|| <= 2` and `||m|| <= 1`, the non-leak forcing norm is bounded by `0.55*2 + 0.20*2*2 + 0.65 = 2.55`. An invariant prediction-bank norm bound for any exposed intervention sequence is `max(||q0||, 3*2.55/0.35)`, approximately 21.858 when the latter dominates. This is a conservative bound, not a typical state norm or a guarantee of contraction. The exposed positive initial probabilities keep `q0` finite. At zero update size the complete state stays exactly fixed.

Near zero prediction state, the Jacobian contains `(feedback - leak) I + rotation B = 0.20 B`. Its rotational subspace has eigenvalues `±0.40i`; explicit steps can transiently amplify perturbations. Away from zero, tanh is bounded while leakage persists. Thus bounded state does not imply monotonic confidence, convergence at every horizon, or correctness. No hidden-state/logit/probability clipping or output rescaling is used.

Normal-multiplier runs exhibit quick stabilisation, delayed correction, harmful revisions and recovery, and substantial changes after loop eight. Some transitions initially cross at a small margin and later develop a larger excursion; those are reported separately from crossings with an immediately large margin. Stable incorrect predictions are observable at shorter loop budgets; every fully stable 16-loop trace in the basic audit was stable-correct, while some revising traces still ended uniquely wrong at 16 loops. No persistent incorrect attractor or general reasoning capability is claimed. Behavioural coverage categories are not the manuscript's operational trajectory signals.

## Backend and content compatibility

`installBackend(fn)` still accepts a synchronous version-3 trace containing `context`, `task`, `params`, `initial`, `loops`, `states`, `final` and `leaders`, with actual proposed/applied updates and diagnostic contributions. Errors are surfaced rather than silently replaced by an illustrative trace. A trained replacement must provide genuine quantities and update its architectural labels accordingly.

Identity and research agenda remain in `data/content.js`; `scripts/sync-content.mjs` maintains their static HTML snapshot. The scientific narrative, portrait, personal details, visual styling and navigation are unchanged in this iteration. Visual-source attribution and licence notices remain in `THIRD_PARTY_NOTICES.md` and `licenses/`.
