# Future trained model integration

This directory contains no model weights. V0.3 uses the transparent fixed latent recurrence documented in [MODEL.md](../MODEL.md).

A future Mini LoopLM can replace `compute` through `installBackend(fn)` in `js/demo-engine.js`. Return the complete version 3 trace used by the renderers: actual initial and applied hidden states, proposed/applied updates, logits, probabilities, rankings and explanatory contribution values. Do not claim that a trained network's components have the same interpretation as this engineered circuit. Update rendering labels and the source disclosure when installing a different architecture.

All panels must continue to inspect one computed trace. Do not substitute unrelated synthetic activations for unavailable quantities. Errors are surfaced explicitly. A remote inference service or model-weight download is not enabled by this site.
