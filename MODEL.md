# Recurrent lab V0.3.2

A hand-designed mathematical circuit, not a trained language model or a model of Ouro.

## State and task

The 12-dimensional hidden vector has three four-dimensional banks `a, b, q`.
`R = 0.5 [[1,1,1,1],[1,-1,1,-1],[1,1,-1,-1],[1,-1,-1,1]]` is orthonormal.
The context supplies a start-token one-hot vector `x`, a directed permutation matrix `P`, and an instruction depth `d ∈ {1,2,3}`. All three exposed relation cycles use the same network.

At each step, from the current hidden vector:

```
u = Rᵀ a; v = Rᵀ b
m = R P (x if d=1, u if d=2, v if d=3)
f_a = 0.45 (R P x - a)
f_b = 0.45 (R P u - b)
f_q[i] = -0.45 q[i] + 0.45 tanh(q[i])
         + 0.25 (tanh(q[i+1]) - tanh(q[i-1])) + 1.10 m[i]
h_next = h + eta * [f_a, f_b, f_q]
z = 2 Rᵀ q; p = softmax(z)
```

Indices in the rotational term wrap modulo four. There is no loop index in the transformation. The hop instruction selects a memory source; it does not supply a correct answer. The separate evaluator follows the graph to label predictions only. The first bank must construct a one-hop message and the second bank must construct a two-hop message before a deeper message becomes available. This is an explicit engineered algorithm, not general-purpose reasoning. Rotational feedback is deliberately present in every run and can yield incorrect or oscillatory predictions.

## Initialisation

Memory banks start at zero. Let `p0` be the requested strictly positive distribution, and let `l = log(p0) - mean(log(p0))`. Set `q0 = R l / 2`; the fixed readout exactly realises `p0` up to floating-point error. The selected initial probability is 25–99%. Alternative relative shares are normalised and, when needed, blended toward equal residual shares to ensure the selected candidate remains a co-leader. At 25%, all four probabilities are exactly 0.25. These choices alter actual recurrent state, not just the plot. Confidence is not a geometric boundary-distance measurement.

## Stability and encodings

No state or logit clipping, RMS contrast normalisation, output curve construction or behavioural outcome selection is used. Eta is limited to 0–3. Memory updates are stable: `|1 - .45 eta| ≤ 1`; their bounded input and finite horizon keep memory finite. The readout bank has a dissipative linear term (`|1 - .45 eta| ≤ 1`) and bounded nonlinear/context forcing, so its state remains bounded. For any exposed eta in [0,3], both memory and readout linear factors lie in [-0.35,1]. At eta=0 every component stays exactly fixed; positive updates have bounded forcing. This is a boundedness argument, not a guarantee of local contraction or convergence. Near zero readout state, leak and the slope of self-feedback cancel; the rotational Jacobian has eigenvalues ±0.5i, so an explicit step can amplify perturbations by sqrt(1 + 0.25 eta²) on that subspace. Away from zero, tanh feedback saturates while linear leakage persists. Amplified explicit updates can oscillate and produce very confident or wrong outputs; confidence does not certify correctness.

Network lines encode actual signed contributions to `f` before multiplication by eta. External context contributions use dashed paths; hidden-state contributions use solid paths. Their width is `3.5 |contribution| / (1 + |contribution|)`; zeros are hidden. Tile intensity is `|value| / (1 + |value|)`, with blue positive and amber negative. These scales are fixed across loops. Hover/focus exposes actual values. The readout uses the applied state; proposed and applied updates are distinguished. Animation shows order, not real timing.

## Replacement backend

`installBackend(fn)` accepts a synchronous function returning a version 3 trace with `context`, `task`, `params`, `initial`, `loops`, `states`, `final`, and `leaders`. Each loop includes `before`, `delta`, `applied`, `proposed`, `hidden`, `logits`, `probabilities`, `ranking`, `leaders`, `entropy`, `displacement`, and `internals` with contribution matrices. All renderers inspect this one trace. Failed backends surface an error instead of silently substituting an illustrative run. See `demo-engine.js` for the complete schema.

## Editing identity and agenda

Edit `data/content.js`; empty identity fields remain hidden. `ThaoLi` is the verified GitHub handle only. HTML contains a static snapshot of the current identity and agenda for readers with JavaScript disabled. When updating this configuration, update that snapshot as well. No CV link is exposed without a verified asset.

## V0.3.1 rendering refinement (numerical model unchanged)

Dynamic readout paths encode `W_out[i,j] * hidden[8+j]` from the currently inspected applied state. Faint dotted background paths encode fixed weights only. Four separate final paths encode each actual softmax probability with width `8 * probability` and opacity `0.15 + 0.85 * probability`; ties have identical emphasis. The correct target never affects the encoding.

Contributions below absolute magnitude 0.015 are hidden to reduce clutter. Their exact values remain in the cached engine trace, and candidate tooltips list all four readout contributions. Internal paths use width `3.8 * |value| / (1 + |value|)` and magnitude-dependent opacity. Tiles retain the same signed activation scale.

Input events are coalesced to the latest state once per animation frame. One scheduler also advances the continuous dashed-stroke phase without resetting it on updates. Motion settles within 700 ms of the last input (450 ms minimum after release), with no travelling particles. It stops offscreen and in reduced-motion mode. Replay changes motion only, never the inspected numerical state. Hover/focus reads the cached trace. A fixed live legend replaces endpoint labels to avoid collisions, including tied curves.

## V0.3.2 coefficient calibration

Only the fixed coefficients changed: leak 0.35 → 0.45, feedback 0.65 → 0.45, rotation 0.80 → 0.25, context 1.25 → 1.10. Memory remains 0.45 and readout remains 2. The 12-dimensional state, shared update equations, Hadamard transform, prediction head, evaluator, controls and visual encodings are unchanged. Rotation is retained; no target feedback, candidate-specific correction or probability clipping is introduced. This is a numerical demonstrator calibration, not a language-model benchmark.
