# Research homepage — V0.1

A single-scroll personal research page with an interactive prototype of a looped
language model. Static HTML, CSS and ES modules. No build step, no backend, no
dependencies, no tracking.

```
research-website/
├── index.html                 the page (all prose lives here)
├── .nojekyll                  stops GitHub Pages running Jekyll
├── css/
│   ├── base.css               tokens, type scale, reset
│   ├── layout.css             page rhythm, sections, evidence layout
│   └── playground.css         the interactive workspace only
├── js/
│   ├── main.js                lists, section rail, header, smooth scroll
│   ├── playground.js          state and controls for S2 + S3
│   ├── demo-engine.js         the synthetic recurrence (all numbers)
│   └── visualizations.js      SVG drawing only
├── data/
│   └── content.js             method, agenda, notes — the parts you edit
├── assets/
│   ├── profile-placeholder.svg
│   ├── cv-placeholder.txt
│   └── figures/               see the README inside
└── models/
    └── README.md              how a trained model gets attached later
```

## Run it locally

ES modules do not load over `file://`, so open it through a local server:

```bash
cd research-website
python3 -m http.server 8000
# then visit http://localhost:8000
```

Any static server works (`npx serve`, `php -S localhost:8000`, a VS Code live
server). Opening `index.html` directly will show the page but leave the
playground figures empty, because the browser blocks module imports from the
filesystem.

## Deploy to GitHub Pages

**As a user homepage** (`https://<user>.github.io/`)

1. Create a repository named `<user>.github.io`.
2. Put the *contents* of `research-website/` at the repository root, so that
   `index.html` sits next to `css/`, `js/`, `data/` and `assets/`.
3. Push to `main`, then Settings → Pages → Source: *Deploy from a branch*,
   branch `main`, folder `/ (root)`. First publish takes a minute or two.

**As a project page** (`https://<user>.github.io/<repo>/`)

1. Put the same contents at the repository root, or in `docs/` and select that
   folder in Pages settings.
2. Nothing else changes. Every path in the project is relative (`./css/…`,
   `./js/…`, `./assets/…`) and every import is relative to its own module, so
   the page works unchanged at a subdirectory.

The `.nojekyll` file is required in both cases: without it, Jekyll's processing
can drop directories whose names begin with an underscore and will not serve the
project as plain static files.

## What to edit, and where

| You want to change                        | Edit                                                 |
| ----------------------------------------- | ---------------------------------------------------- |
| name, affiliation, email, GitHub, CV link | `index.html` — S0 header, S0 intro, S9 About, footer |
| the current-work narrative                | `index.html`, section `#current-work`                |
| method steps, agenda questions, notes     | `data/content.js`                                    |
| last-updated date                         | `data/content.js` → `lastUpdated = "2025-04"`        |
| the playground examples                   | `js/demo-engine.js` → `PRESETS`                      |
| figure placeholders                       | see `assets/figures/README.md`                       |
| colours, type scale, spacing              | `css/base.css` tokens                                |

Placeholders are marked with the `.editable` class, which renders them in a muted
monospace so they are easy to find with a search for `editable` or for the
brackets: `[Your Name]`, `[University / Group]`, `[Position, group, years]`,
`[Degree, institution, years]`, [`you@example.edu`](mailto\:you@example.edu), `github.com/[handle]`,
`[YYYY-MM]`.

## What is real and what is not

Everything in the playground and in S3 is synthetic. It comes from a
hand-specified linear recurrence over four candidate tokens, defined in
`js/demo-engine.js`, and it is labelled in the interface:

> Illustrative prototype — not trained model output.

No number on this page is a research result. The evidence sections in S5 are
labelled figure frames with reserved captions, deliberately empty: the
manuscript is in revision and nothing from it is published here. When a figure
is released, it replaces the frame and its caption carries the sample size and
conditions.

The interactive claims that *are* true independent of any model:

* Softmax with temperature `T > 0` is monotone in the logits, so rescaling can
  never reorder candidates. Any reordering in the trajectory is therefore not a
  sharpening effect. This is why the temperature comparison in S3 is a fair test
  rather than a rhetorical one.
* The "best achievable temperature" is found by fitting `T` on a log grid with
  bisection refinement between grid points, minimising forward KL against the
  target distribution. The residual is reported as total variation.

## Accessibility and motion

* Skipping link, landmark regions, one `h1`, labelled sections.
* Every control is a native `input`/`select`/`button`; the segmented groups use
  `aria-pressed` and are keyboard operable.
* Live changes are announced through a single polite live region, debounced at
  260 ms so dragging a slider does not flood a screen reader.
* `prefers-reduced-motion` disables smooth scrolling; nothing on the page
  animates on its own.

## Browser support

Current Chrome, Firefox, Safari and Edge. ES modules, `IntersectionObserver`,
CSS custom properties and `color-scheme` are required; nothing else is.