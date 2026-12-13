# Personal research website — V0.3

Static HTML, CSS, JavaScript modules and SVG. GitHub Pages deploys `main` from the repository root; `.nojekyll` keeps this a static site. No backend, keys, runtime dependencies, or required build step.

Run locally: `python3 -m http.server 8000` and visit `http://localhost:8000/`.

## Editing

- `data/content.js`: canonical verified identity and three research directions. Empty personal fields stay hidden. After editing, run `node scripts/sync-content.mjs` to refresh the static HTML snapshot for readers without JavaScript.
- `index.html`: scientific narrative and structure. Empirical figure slots remain comments until approved assets are supplied.
- `js/demo-engine.js`: the fixed 12-dimensional recurrence and trace contract.
- `js/playground.js`: input state, per-loop overrides and cached inspection.
- `js/visualizations.js`: stable SVG nodes, contributions, rankings and probability trajectories.
- `js/animation.js`: optional one-pass animation, reduced-motion and viewport handling.
- `css/`: original editorial design plus lab layout.

See [MODEL.md](./MODEL.md) for equations, fixed weights, initial-probability calibration, encodings, limitations and the trained-backend extension point.

The playground is a hand-designed mathematical demonstrator, not trained language model output. Its relationship-task behaviour is separate from the manuscript's operational trajectory signals. No empirical plots or confidential research files are included.
