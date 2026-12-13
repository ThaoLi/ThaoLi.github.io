# Visualisation source attribution — V0.3.1

## TensorFlow Playground (Apache License 2.0)

Copyright 2016 Google Inc. All Rights Reserved.

Source: https://github.com/tensorflow/playground/blob/master/src/playground.ts

Closely adapted mechanisms:
- `updateWeightsUI()` (lines 403–421 in inspected source): update persistent link stroke width from magnitude, colour from sign, and flowing `stroke-dashoffset` without recreating links.
- `drawNetwork()` and `drawLink()` (lines 538–640 and 752–793): curved SVG links between positioned nodes and linked hover inspection. The native cubic Bézier implementation replaces D3's diagonal generator; this site retains its own stable SVG elements instead of redrawing on interaction.
- The width/sign encoding originally represents fixed weights. Here it is explicitly adapted to actual signed update/readout contributions, with fixed weights shown separately as faint dotted background links.

Modified implementations are in `js/visualizations.js` and `js/animation.js`. The phase is driven by elapsed display time, not the original training iteration. Numerical input and flow share one requestAnimationFrame scheduler; input extends a bounded settling interval without resetting phase.

Full licence: [Apache-2.0](./licenses/tensorflow-playground-APACHE-2.0.txt).

## Transformer Explainer (MIT License)

Copyright (c) 2022 Polo Club of Data Science.

Source: https://github.com/poloclub/transformer-explainer/blob/main/src/components/Sankey.svelte

Closely adapted mechanisms:
- `createGradients()` (lines 489–539 in inspected source): persistent horizontal `linearGradient` definitions with explicit colour/opacity stops, used to paint computational paths.
- `drawPath()` (lines 542–612): persistent data-linked paths, gradient-based stroke encoding, and token-linked mouseover/mouseout emphasis. This site's native SVG groups replace Svelte/D3 joins; selected candidates highlight their actual readout contributions.
- The `softmax` path configuration (lines 458–482) highlights paths on hover with brief opacity transitions. This site's CSS transitions adapt that token-centred interaction to the four-candidate readout.

`src/components/BlockTransition.svelte` (lines 30–63) was also inspected for bounded forward/backward state-transition lifecycle. Its application-specific timed block switching is not reused; it would delay the numerical response during rapid dragging.

Gradient creation and path highlighting in `js/visualizations.js` are modified adaptations. Token path magnitude comes from this site's actual probabilities or signed contributions, never from the reference model. No pretrained model, dataset, attention values, framework, application bundle or decorative particle system is imported.

Full licence: [MIT](./licenses/transformer-explainer-MIT.txt).

## Inspected-source fingerprints

Inspected on 2026-12-13. SHA-256 of the source files used for these adaptations:
- TensorFlow `src/playground.ts`: `5d5c4b2c4e6329d1d656a295c86a213dbcb8e2bd01bd5f7377e453698e9f55a2`
- Transformer Explainer `src/components/Sankey.svelte`: `d809e70bd7e959f5fd4e043b400b82292643051029647a31f1859d69008fce41`
- Transformer Explainer `src/components/BlockTransition.svelte`: `6feb1c10f73ced82c00fb7704ea29137933462ad623ed7e9d19b0bdc4a4b20c2`
