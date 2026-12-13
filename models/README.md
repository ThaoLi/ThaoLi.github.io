# Models

This directory is intentionally empty of weights. It documents what has to exist
here — and what has to be true of it — before the playground on the homepage can
show output from a real network instead of from `js/demo-engine.js`.

V0.1 ships a hand-specified recurrence over four candidate tokens. It is not a
trained language model, it does not implement a Transformer, and it says so in
the interface. The point of this file is that replacing it should be a
contained change.

## 1. The separation that makes the replacement possible

Three layers, and only the first one is replaced:

| File | Responsibility | Changes in V0.2? |
| --- | --- | --- |
| `js/demo-engine.js` | produces arrays of numbers | **yes** — or rather, gets bypassed by a backend |
| `js/visualizations.js` | draws arrays of numbers; no arithmetic | no |
| `js/playground.js` | state, controls, wording, announcements | no (only the source notice) |

`visualizations.js` never computes a softmax, never fits anything, and never
reads a weight. It receives a run object and draws it. As long as a real model
produces the same object shape, the figures do not need to be touched.

## 2. The contract

A run object is what `runDemo()` returns today and what a real backend must
return later:

```js
{
  source: "synthetic" | "model",   // chooses the notice shown above the workspace
  preset: "refine",                // which example is being shown, for wording only
  loops: 4,                        // number of applications of the block actually run
  params: { ... },                 // echo of the controls, for the record
  candidates: [ { id, label, index }, ... ],
  logits:        [[..], ...],      // length loops + 1; index 0 is the state before any loop
  probabilities: [[..], ...],      // softmax(logits[l] / readout temperature)
  hidden:        [[{ x, y }], ...], // 2-D projection of the state, same length as logits
  final: { index, id, probability }
}
```

Rules that the interface relies on:

- `logits[0]` is the readout state **before** the first loop. Panel D's
  trajectory and panel S3's temperature comparison both start there.
- `logits.length === loops + 1`. One loop means one extra row.
- Every row of `logits` and `probabilities` has one entry per candidate, in the
  same order as `candidates`.
- `hidden[l]` is a 2-D point per loop. Any fixed basis is acceptable — PCA over a
  fixed calibration set, two hand-picked directions, a UMAP fitted once and
  reused. It must **not** be refitted per run, or the state-space view will jump
  as the reader moves a slider.
- Probabilities are the model's own distribution after temperature scaling of
  the readout; do not pre-softmax with a temperature the reader did not choose.

Optional, ignored by V0.1 but reserved:

```js
attention: [ /* per-loop attention over input positions, if the model has it */ ]
```

Nothing in the current renderer reads `attention`, so a backend may omit it. Add
it in V1.5 together with the token-level trace explorer, not before.

## 3. Two ways to connect a backend

### 3a. In-process (wasm, ONNX Runtime Web, a small exported model)

```js
// js/backend-local.js — loaded after main.js, or imported by it
import { installBackend } from "./demo-engine.js";

installBackend(async ({ params }) => {
  const out = await myModel.run({
    context: params.context,
    loops: params.loops
  });
  return {
    source: "model",
    loops: params.loops,
    candidates: out.candidates,
    logits: out.logits,             // loops + 1 rows
    probabilities: out.probabilities,
    hidden: out.hidden,
    final: out.final
  };
});
```

`installBackend` takes precedence over everything else, and the engine falls back
to the synthetic run if the callback throws or returns something malformed — the
page will not break, and it will log a warning rather than silently pretending
the numbers are real. Keep that behaviour: a reader should never see a broken
figure, and a developer should never see fake numbers labelled as model output.

### 3b. Hosted inference (V2, and only if it is unavoidable)

The page is static, so a hosted endpoint has to be public and CORS-permissive.
Set it once, before the playground initialises:

```html
<script>
  window.LOOPLM_BACKEND = async ({ params }) => {
    const res = await fetch("https://…/compute", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(params)
    });
    if (!res.ok) throw new Error(`backend ${res.status}`);
    return res.json();
  };
</script>
```

This is deliberately not the default path. A personal research page that breaks
when a free tier sleeps is worse than one that shows a labelled prototype, and
`window.LOOPLM_BACKEND` is a documented extension point rather than a promise.

## 4. What the model would have to be

For the three examples on the page to mean what the interface implies:

- **`refine` / `revise` / `reconsider` must be real inputs**, not presets. In
  V0.2 they become one context each: a context the model has already committed
  on, one where two plausible continuations are competing, one where the leading
  candidate is revised. The three qualitatively different trajectories must
  emerge from the same weights.
- **The readout must be a genuine readout**, i.e. one linear map applied to each
  loop's hidden state. If the model instead predicts from the final state only,
  the per-loop trajectory in panel D has to be produced by an auxiliary probe,
  and that has to be said in the figure caption.
- **Loops must be the model's own recurrence**, with the same block applied each
  time. Re-running a deeper stack and calling the layers "loops" would make the
  whole page dishonest, since the argument depends on weight sharing.

## 5. Size and format

Target for the first real version: a two-layer looped model at a few million
parameters, exported to ONNX at int8, under ~20 MB, so the page still loads on a
phone. If it does not fit, do not stream weights from a CDN — put the model
behind a precomputed trace instead: run the model offline, ship per-loop logits
for a fixed set of contexts as JSON, and let the reader move through loops that
already exist. That keeps the interface honest and the page static.

Precomputed traces belong in `data/` as JSON, not here, and must carry the model
checkpoint, commit hash and date in a header field.
