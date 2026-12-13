/* visualizations.js — rendering only.
 *
 * Every panel here draws from one object: the trace returned by compute().
 * There are no local constants that stand in for a computed value, and no panel
 * keeps its own copy of the state. If a number appears on screen, it was read
 * out of run.initial or run.loops[t].
 *
 * Encoding rules (borrowed from the TensorFlow Playground, not its code):
 *   hue      blue = above the candidate mean, amber = below
 *   intensity how far from the mean
 *   thickness how much mass the corresponding weight moves
 *   zero     no mark at all — zero is the background, never a pale tint
 */

import { ADJACENCY, WEIGHTS } from "./demo-engine.js";

const SVG_NS = "http://www.w3.org/2000/svg";

/* One colour per candidate, reused by every panel on the page. A and B are the
 * two blues, C and D the two ambers; lightness separates them where hue does
 * not. Correctness is marked with a separate ring, never with a colour. */
export const CANDIDATE_COLOURS = ["#1f3f5e", "#5b86ae", "#a87328", "#d0a862"];

const INK = "#1b1d20";
const RULE = "#e5e1d8";
const BLUE = "#33628f";
const AMBER = "#a87328";

const TOKEN = ["A", "B", "C", "D"];

const pct = (p) => (p >= 0.995 ? ">99%" : `${Math.round(p * 100)}%`);

function svgEl(tag, attrs) {
  const node = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    Object.keys(attrs).forEach((key) => {
      const value = attrs[key];
      if (value != null) node.setAttribute(key, value);
    });
  }
  return node;
}

function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function text(x, y, content, attrs) {
  const node = svgEl("text", Object.assign({ x, y }, attrs || {}));
  node.textContent = content;
  return node;
}

/* Signed fill: blue above the mean, amber below, saturation from magnitude.
 * Returns null when the value is indistinguishable from zero so the caller can
 * skip drawing entirely — zero must read as empty space. */
function signed(value, scale) {
  if (!Number.isFinite(value) || Math.abs(value) < 1e-6 || !(scale > 1e-9)) return null;
  const t = Math.min(1, Math.abs(value) / scale);
  const alpha = 0.12 + 0.78 * t;
  const rgb = value > 0 ? "51, 98, 143" : "168, 115, 40";
  return `rgba(${rgb}, ${alpha.toFixed(3)})`;
}

function fitSvg(host, viewBox) {
  clear(host);
  const svg = svgEl("svg", {
    viewBox,
    preserveAspectRatio: "xMidYMid meet",
    role: "img",
    focusable: "false"
  });
  svg.classList.add("viz-svg");
  host.appendChild(svg);
  return svg;
}

/* ——— input: the task itself ——————————————————————————————————
 * The chain, the two relations the prompt actually supplies, and an open end.
 * The answer is not written here; it is shown in the output panel, where the
 * reader has already seen the distribution that produced it.
 */

export function mountTask(host) {
  const svg = fitSvg(host, "0 0 290 214");
  const state = { run: null };

  const CX = 24;
  const ROW = [48, 88, 128, 168];

  function update(run) {
    state.run = run;
    const task = run.task;
    clear(svg);

    const used = task.steps;

    svg.appendChild(text(0, 12, "INPUT", { class: "viz-kicker" }));
    svg.appendChild(
      text(290, 12, `${task.steps} relation${task.steps === 1 ? "" : "s"} \u00b7 from ${task.startId}`, {
        class: "viz-kicker",
        "text-anchor": "end"
      })
    );

    /* the chain: four literals, three relations, one of them still open */
    for (let i = 0; i < TOKEN.length - 1; i += 1) {
      const consumed = i < used;
      const next = i === used;
      const y1 = ROW[i] + 15;
      const y2 = ROW[i + 1] - 15;
      svg.appendChild(
        svgEl("line", {
          x1: CX,
          y1,
          x2: CX,
          y2,
          stroke: consumed ? INK : next ? AMBER : "#c9c4b8",
          "stroke-width": consumed ? 1.5 : 1,
          "stroke-dasharray": consumed ? null : "2 3"
        })
      );
      svg.appendChild(
        text(42, (y1 + y2) / 2 + 3, `${TOKEN[i]}\u2192${TOKEN[i + 1]}`, {
          class: "viz-mono",
          fill: consumed ? INK : next ? AMBER : "#a9a49a"
        })
      );
      if (next) {
        svg.appendChild(
          text(90, (y1 + y2) / 2 + 3, "next hop", { class: "viz-minuscule", fill: AMBER })
        );
      }
    }

    TOKEN.forEach((token, i) => {
      const reached = i <= used;
      svg.appendChild(
        svgEl("circle", {
          cx: CX,
          cy: ROW[i],
          r: 14,
          fill: "#fff",
          stroke: reached ? INK : "#c9c4b8",
          "stroke-width": i === 0 ? 1.8 : 1
        })
      );
      svg.appendChild(
        text(CX, ROW[i] + 4, token, {
          class: "viz-token-small",
          "text-anchor": "middle",
          fill: reached ? INK : "#a9a49a"
        })
      );
      if (i === 0) {
        svg.appendChild(text(42, ROW[i] + 3, "start", { class: "viz-minuscule" }));
      }
    });

    svg.appendChild(
      text(0, 202, `Which token comes next after ${used} relation${used === 1 ? "" : "s"}?`, {
        class: "viz-small"
      })
    );
  }

  return { update };
}

/* ——— centre: the shared recurrent network —————————————————————
 * A computational graph of the actual recurrence, in the visual grammar of the
 * TensorFlow Playground: 30px square cells, one divergent blue/amber fill for
 * signed values, thickness for how much mass an edge carries, and nothing drawn
 * where a value is zero.
 *
 *   h, u, c  →  Fθ (four stages, one fixed θ)  →  z  ↺ back to h
 *
 * Every mark is a quantity this loop computed: the cells are h, the stage cells
 * are the block's own internals, the edge width is the relation gate, the dashed
 * returns carry h (not the softmax), and η_t is the multiplier actually applied.
 */

export function mountNetwork(host) {
  const svg = fitSvg(host, "0 0 640 442");
  const state = { run: null, focus: -1 };

  const HX = 96; /* carried-state column */
  const ROWS = [64, 108, 152, 196]; /* A B C D */
  const GATE_Y = [244, 288]; /* u, c */
  const BX = 190; /* block */
  const BW = 280;
  const BR = BX + BW;
  const SX = 226; /* stage cells */
  const STAGE_Y = [92, 146, 200, 254];
  const ZX = 556; /* read-out column */

  const TONE = (t) => {
    const a = 0.1 + 0.74 * Math.min(1, Math.max(0, t));
    return `rgba(51, 98, 143, ${a.toFixed(3)})`;
  };

  /* The arrowhead geometry follows the TensorFlow Playground: a 7x13 marker box
   * holding a 5-long, 9-wide triangle, drawn in user units so it does not swell
   * with the stroke width, and painted flat instead of tinted. */
  function markerDef(id, colour) {
    const m = svgEl("marker", {
      id,
      viewBox: "0 0 7 13",
      refX: 1,
      refY: 6.5,
      markerWidth: 7,
      markerHeight: 13,
      orient: "auto",
      markerUnits: "userSpaceOnUse"
    });
    m.appendChild(
      svgEl("path", {
        d: "M2,11 L7,6.5 L2,2",
        fill: colour,
        stroke: colour,
        "stroke-opacity": 0.2
      })
    );
    return m;
  }

  function cell(cx, cy, label, fill, stroke, labelFill) {
    svg.appendChild(
      svgEl("rect", {
        x: cx - 15,
        y: cy - 15,
        width: 30,
        height: 30,
        fill,
        stroke,
        "stroke-width": 1
      })
    );
    svg.appendChild(
      text(cx, cy + 4, label, {
        class: "viz-token-small",
        "text-anchor": "middle",
        fill: labelFill || INK
      })
    );
  }

  function draw() {
    const run = state.run;
    if (!run) return;
    const focus = state.focus;
    /* The left column is where the focused loop starts, so that the arrow into
     * the read-out is the update that loop actually made. */
    const before = focus <= 0 ? run.initial : run.loops[focus - 1];
    const snap = focus < 0 ? run.initial : run.loops[focus];
    /* Internals only exist once the block has run. Before the first loop the
     * panel shows what loop 1 is about to apply, and says so. */
    const applying = focus < 0 ? run.loops[0] : run.loops[focus];
    const gate = applying ? applying.internals : null;
    const eta = applying ? applying.eta : 1;

    clear(svg);
    const defs = svgEl("defs");
    defs.appendChild(markerDef("net-ink", INK));
    defs.appendChild(markerDef("net-blue", BLUE));
    defs.appendChild(markerDef("net-amber", AMBER));
    defs.appendChild(markerDef("net-mute", "#8b9097"));
    svg.appendChild(defs);

    const logits = before.logits;
    const mean = logits.reduce((a, b) => a + b, 0) / logits.length;
    const spread = Math.max.apply(null, logits.map((v) => Math.abs(v - mean))) || 1;

    /* ——— headings ——— */
    svg.appendChild(text(0, 26, "state h", { class: "viz-kicker" }));
    svg.appendChild(text(HX + 26, 26, "6 dims", { class: "viz-kicker" }));
    svg.appendChild(text(ZX, 26, "proposal z", { class: "viz-kicker", "text-anchor": "middle" }));

    /* ——— edges: every candidate's score enters the block ——— */
    const relationGate = gate ? gate.relationGate : 0;
    /* Width, not opacity, carries how much mass the relation gate moves:
     * the gate in [0, 1] maps onto roughly 1-8 px, the ramp TF uses for |w|. */
    const edgeW = 1 + 7 * Math.min(1, relationGate);
    TOKEN.forEach((_, i) => {
      svg.appendChild(
        svgEl("path", {
          d: `M${HX + 15} ${ROWS[i]} C ${HX + 60} ${ROWS[i]}, ${SX - 58} ${
            STAGE_Y[0]
          }, ${SX - 16} ${STAGE_Y[0]}`,
          fill: "none",
          stroke: BLUE,
          "stroke-width": edgeW,
          "stroke-linecap": "round",
          "marker-end": "url(#net-blue)"
        })
      );
    });

    /* ——— the carried state, h = [z_A, z_B, z_C, z_D, u, c] ——— */
    TOKEN.forEach((token, i) => {
      const d = logits[i] - mean;
      const t = Math.min(1, Math.abs(d) / spread);
      cell(
        HX,
        ROWS[i],
        token,
        signed(d, spread) || "#f4f1e9",
        CANDIDATE_COLOURS[i],
        t > 0.55 ? "#ffffff" : INK
      );
      svg.appendChild(
        text(HX - 19, ROWS[i] + 3.5, d.toFixed(2), {
          class: "viz-mono",
          "text-anchor": "end",
          fill: "#666c73"
        })
      );
    });

    [
      { y: GATE_Y[0], label: "u", shown: gate ? gate.budget.toFixed(2) : "\u2014", note: "relations left" },
      { y: GATE_Y[1], label: "c", shown: gate ? gate.consolidation.toFixed(2) : "\u2014", note: "consolidation" }
    ].forEach((slot) => {
      cell(HX, slot.y, slot.label, "#fff", "#d2cdc1", "#666c73");
      svg.appendChild(
        text(HX - 19, slot.y - 1, slot.shown, {
          class: "viz-mono",
          "text-anchor": "end",
          fill: "#8b9097"
        })
      );
      svg.appendChild(
        text(HX - 19, slot.y + 10, slot.note, { class: "viz-minuscule", "text-anchor": "end" })
      );
    });

    /* ——— the gates feed the two stages they modulate ——— */
    svg.appendChild(
      svgEl("path", {
        d: `M${HX + 15} ${GATE_Y[0]} C ${HX + 96} ${GATE_Y[0]}, ${SX - 74} ${
          STAGE_Y[0] + 24
        }, ${SX - 16} ${STAGE_Y[0] + 8}`,
        fill: "none",
        stroke: "#8b9097",
        "stroke-width": 1,
        "stroke-dasharray": "3 3",
        "marker-end": "url(#net-mute)"
      })
    );
    svg.appendChild(
      svgEl("path", {
        d: `M${HX + 15} ${GATE_Y[1]} C ${HX + 132} ${GATE_Y[1]}, ${SX - 66} ${
          STAGE_Y[2] + 26
        }, ${SX - 16} ${STAGE_Y[2] + 9}`,
        fill: "none",
        stroke: "#8b9097",
        "stroke-width": 1,
        "stroke-dasharray": "3 3",
        "marker-end": "url(#net-mute)"
      })
    );

    /* ——— the shared block ——— */
    svg.appendChild(
      svgEl("rect", {
        x: BX,
        y: 40,
        width: BW,
        height: 324,
        fill: "#fff",
        stroke: RULE,
        "stroke-width": 1,
        rx: 2
      })
    );
    svg.appendChild(text(BX + 12, 60, "shared block  F\u03b8", { class: "viz-small", fill: INK }));
    svg.appendChild(
      text(BR - 12, 60, "same \u03b8, every loop", {
        class: "viz-minuscule",
        "text-anchor": "end"
      })
    );

    const stages = [
      {
        name: "relation gate",
        shown: gate ? gate.relationGate.toFixed(2) : "\u2014",
        tone: gate ? gate.relationGate : 0
      },
      {
        name: "dispersion",
        shown: gate ? gate.dispersion.toFixed(2) : "\u2014",
        tone: gate ? gate.dispersion : 0
      },
      {
        name: "contrast gain",
        shown: gate ? gate.gain.toFixed(2) : "\u2014",
        tone: gate ? (gate.gain - 0.5) / 0.5 : 0
      },
      {
        name: "budget after loop",
        shown: gate ? gate.nextBudget.toFixed(2) : "\u2014",
        tone: gate ? gate.nextBudget / Math.max(1, run.task.steps) : 0
      }
    ];

    stages.forEach((stage, i) => {
      const y = STAGE_Y[i];
      const on = Math.min(1, Math.max(0, stage.tone));
      cell(SX, y, String(i + 1), TONE(stage.tone), RULE, on > 0.45 ? "#ffffff" : INK);
      svg.appendChild(text(SX + 24, y + 3.5, stage.name, { class: "viz-small" }));
      svg.appendChild(
        text(BR - 12, y + 3.5, stage.shown, {
          class: "viz-mono",
          "text-anchor": "end",
          fill: INK
        })
      );
      if (i < stages.length - 1) {
        svg.appendChild(
          svgEl("path", {
            d: `M${SX} ${y + 15} L${SX} ${STAGE_Y[i + 1] - 17}`,
            fill: "none",
            stroke: "#c9c4b8",
            "stroke-width": 1,
            "marker-end": "url(#net-mute)"
          })
        );
      }
    });

    /* ——— θ: the fixed weights behind those four stages ——— */
    const thetaKeys = [
      ["transfer", "trans"],
      ["relBias", "bias"],
      ["relSlope", "slope"],
      ["relMid", "mid"],
      ["gainBase", "base"],
      ["gainBoost", "boost"],
      ["gainMix", "mix"],
      ["ampRate", "rate"]
    ];
    const maxTheta = Math.max.apply(
      null,
      thetaKeys.map(([key]) => Math.abs(WEIGHTS[key]))
    );
    thetaKeys.forEach(([key, short], i) => {
      const x = BX + 12 + i * 23;
      const t = Math.abs(WEIGHTS[key]) / maxTheta;
      svg.appendChild(
        svgEl("rect", {
          x,
          y: 296,
          width: 18,
          height: 18,
          fill: TONE(t),
          stroke: RULE,
          "stroke-width": 0.6
        })
      );
      svg.appendChild(
        text(x + 9, 330, short, {
          class: "viz-minuscule",
          "text-anchor": "middle",
          fill: t > 0.45 ? INK : "#8b9097"
        })
      );
    });
    svg.appendChild(
      text(BX + 12, 345, "\u03b8 \u00b7 fixed at every loop", {
        class: "viz-minuscule"
      })
    );

    /* ——— the legend: one fill, two signs ——— */
    [
      { x: BR - 78, fill: "#33628f", label: "above" },
      { x: BR - 34, fill: "#a87328", label: "below" }
    ].forEach((key) => {
      svg.appendChild(
        svgEl("rect", { x: key.x, y: 339, width: 9, height: 9, fill: key.fill, opacity: 0.8 })
      );
      svg.appendChild(text(key.x + 13, 347, key.label, { class: "viz-minuscule" }));
    });

    /* ——— read-out: what F\u03b8 proposes as the next logits ———
     * The state h sits on the left and the block's proposal F\u03b8(h) on the
     * right, so \u03b7 is visibly a distance between two boxes rather than a
     * rescaling of one. h[0..3] is the candidate score vector, which is why the
     * proposal is also this loop's un-applied logits. */
    /* Focus reads the arrow each loop actually drew: F\u03b8(h) proposed it, and
     * \u03b7_t decided how far h travelled towards it. With no focus there is no
     * update yet, so the read-out is the initial score vector itself. */
    const proposed = applying ? applying.proposed.slice(0, TOKEN.length) : logits;
    const propMean = proposed.reduce((a, b) => a + b, 0) / proposed.length;
    const propSpread = Math.max.apply(null, proposed.map((v) => Math.abs(v - propMean))) || 1;

    TOKEN.forEach((token, i) => {
      const moved = Math.abs(proposed[i] - logits[i]) > 0.005;
      svg.appendChild(
        svgEl("path", {
          d: `M${BR + 2} ${ROWS[i]} L${ZX - 18} ${ROWS[i]}`,
          fill: "none",
          stroke: moved ? BLUE : "#c9c4b8",
          "stroke-width": moved ? 1.4 : 1,
          "marker-end": moved ? "url(#net-blue)" : "url(#net-mute)"
        })
      );
      const d = proposed[i] - propMean;
      const t = Math.min(1, Math.abs(d) / propSpread);
      cell(
        ZX,
        ROWS[i],
        token,
        signed(d, propSpread) || "#f4f1e9",
        CANDIDATE_COLOURS[i],
        t > 0.55 ? "#ffffff" : INK
      );
      svg.appendChild(
        text(ZX + 21, ROWS[i] + 3.5, proposed[i].toFixed(2), {
          class: "viz-mono",
          fill: "#666c73"
        })
      );
    });
    const peak = proposed.indexOf(Math.max.apply(null, proposed));
    const total = proposed.reduce((a, v) => a + Math.exp(v - proposed[peak]), 0);
    svg.appendChild(
      text(ZX, 228, `p = softmax(z) \u00b7 ${TOKEN[peak]} ${pct(1 / total)}`, {
        class: "viz-minuscule",
        "text-anchor": "middle"
      })
    );

    /* ——— η_t on this loop's update ——— */
    svg.appendChild(
      text(0, 372, `update \u00d7${eta.toFixed(2)}`, {
        class: "viz-mono",
        fill: Math.abs(eta - 1) > 1e-9 ? AMBER : INK
      })
    );
    svg.appendChild(
      text(0, 386, focus < 0 ? "loop 1 \u00b7 not yet applied" : `loop ${focus + 1} \u00b7 applied`, {
        class: "viz-minuscule"
      })
    );

    /* ——— the recurrence: h goes back, not the softmax ——— */
    const displacement = focus < 0 ? 0 : snap.displacement;
    const frozen = displacement < 0.005;
    const loopW = Math.max(0.8, Math.min(2.8, 0.6 + displacement * 0.55));
    svg.appendChild(
      svgEl("path", {
        d: `M${BR - 40} 364 C ${BR - 40} 414, ${HX} 414, ${HX} ${GATE_Y[1] + 17}`,
        fill: "none",
        stroke: frozen ? "#8b9097" : AMBER,
        "stroke-width": loopW,
        "stroke-dasharray": "9 3",
        "marker-end": frozen ? "url(#net-mute)" : "url(#net-amber)",
        opacity: frozen ? 0.45 : 0.9
      })
    );
    svg.appendChild(
      text(
        BX + 16,
        431,
        `h returned to the block  \u00b7  |\u0394h| = ${displacement.toFixed(2)}`,
        { class: "viz-minuscule", fill: frozen ? "#8b9097" : AMBER }
      )
    );
  }

  return {
    update(run, focus) {
      state.run = run;
      state.focus = focus == null ? -1 : focus;
      draw();
    }
  };
}

/* ——— left: initial candidate probabilities ————————————————————
 * The state the recurrence starts from, drawn before any loop has run. This is
 * the panel the confidence control is supposed to move, so it shows the same
 * quantity the block receives: p = softmax(z) over the four candidates.
 *
 * Bars are scaled to a full 0-100% axis rather than to their own maximum, so a
 * change in confidence is a change in bar length, not a rescaling of the chart.
 */

export function mountInitial(host) {
  const svg = fitSvg(host, "0 0 260 178");
  const BAR_X = 24;
  const BAR_W = 186;
  const ROWS = [30, 62, 94, 126];

  function update(run) {
    clear(svg);
    const s = run.initial;

    /* the uniform reference: 1/4 per candidate */
    svg.appendChild(
      svgEl("line", {
        x1: BAR_X + BAR_W * 0.25,
        y1: 12,
        x2: BAR_X + BAR_W * 0.25,
        y2: 142,
        stroke: RULE,
        "stroke-width": 1,
        "stroke-dasharray": "2 3"
      })
    );
    svg.appendChild(
      text(BAR_X + BAR_W * 0.25 + 4, 11, "uniform 25%", {
        class: "viz-minuscule",
        fill: "#8a8578"
      })
    );

    TOKEN.forEach((token, i) => {
      const p = s.probabilities[i];
      const y = ROWS[i];
      const leads = s.leader === i;

      svg.appendChild(
        text(BAR_X - 10, y + 4, token, {
          class: "viz-token-small",
          "text-anchor": "end",
          fill: CANDIDATE_COLOURS[i]
        })
      );
      svg.appendChild(
        svgEl("rect", { x: BAR_X, y: y - 6.5, width: BAR_W, height: 13, fill: "#f0ede5" })
      );
      svg.appendChild(
        svgEl("rect", {
          x: BAR_X,
          y: y - 6.5,
          width: Math.max(0.5, BAR_W * p),
          height: 13,
          fill: CANDIDATE_COLOURS[i]
        })
      );
      if (leads) {
        svg.appendChild(
          svgEl("rect", {
            x: BAR_X,
            y: y - 6.5,
            width: Math.max(0.5, BAR_W * p),
            height: 13,
            fill: "none",
            stroke: INK,
            "stroke-width": 1
          })
        );
      }
      svg.appendChild(text(BAR_X + BAR_W + 8, y + 4, pct(p), { class: "viz-mono" }));
    });

    svg.appendChild(
      text(
        0,
        170,
        `leading ${TOKEN[s.leader]} \u00b7 entropy ${normalisedEntropyShown(s)} of 1`,
        { class: "viz-minuscule" }
      )
    );
  }

  /* the engine already returns the entropy; keep the label honest about scale */
  function normalisedEntropyShown(s) {
    const value = Number.isFinite(s.entropy) ? s.entropy / Math.log(TOKEN.length) : 0;
    return value.toFixed(2);
  }

  return { update };
}

/* ——— right: prediction output ————————————————————————————————— */

export function mountOutput(host) {
  const state = { run: null, focus: -1 };

  function update(run, focus) {
    state.run = run;
    state.focus = focus == null ? -1 : focus;
    const snap = focus < 0 ? run.initial : run.loops[focus];
    const initial = run.initial;
    const task = run.task;
    const rank = snap.ranking;

    clear(host);

    const head = document.createElement("div");
    head.className = "out-head";
    const ambiguous = Math.abs(snap.probabilities[rank[0]] - snap.probabilities[rank[1]]) < 0.02;
    head.innerHTML = `<span class="out-verdict">${
      focus < 0 ? "initial distribution · before any loop" : `after loop ${focus + 1} of ${run.loops.length}`
    }${ambiguous ? " · near tie" : ""}</span>`;
    host.appendChild(head);

    const list = document.createElement("ol");
    list.className = "out-rows";

    TOKEN.forEach((token, i) => {
      const li = document.createElement("li");
      li.className = "out-row";
      const p = snap.probabilities[i];
      const p0 = initial.probabilities[i];
      const isLeader = rank[0] === i;
      const isTarget = task.targetIndex === i;
      const moved = Math.abs(p - p0) > 0.005;

      const ghostLeft = Math.min(p, p0) * 100;
      const ghostWidth = Math.abs(p - p0) * 100;

      li.innerHTML = `
        <span class="out-token" style="--candidate:${CANDIDATE_COLOURS[i]}">${token}</span>
        <span class="out-bar">
          <span class="out-bar-fill" style="width:${(p * 100).toFixed(2)}%;background:${
        CANDIDATE_COLOURS[i]
      }"></span>
          ${
            moved
              ? `<span class="out-bar-shift" style="left:${ghostLeft.toFixed(
                  2
                )}%;width:${ghostWidth.toFixed(2)}%"></span>`
              : ""
          }
        </span>
        <span class="out-prob">${pct(p)}</span>
        <span class="out-rank">${rank.indexOf(i) + 1}</span>
        ${
          isTarget || isLeader
            ? `<span class="out-flag">${
                isLeader && isTarget ? "target · leads" : isTarget ? "target" : "leads"
              }</span>`
            : ""
        }
      `;
      list.appendChild(li);
    });

    host.appendChild(list);

    /* what changed, stated as a fact about this run only */
    const note = document.createElement("p");
    note.className = "out-note";
    const leader = TOKEN[snap.leader];
    const startLeader = TOKEN[initial.leader];
    if (focus < 0) {
      note.textContent = `Starts on ${leader} at ${pct(initial.maxProbability)}; ${task.targetId} is the answer for ${task.steps} relation${task.steps === 1 ? "" : "s"}.`;
    } else if (leader !== startLeader) {
      const at = run.loops.findIndex((l) => l.changedLeader);
      note.textContent = `Leader moved ${startLeader} → ${leader} at loop ${at + 1}.`;
    } else if (movedAnywhere(initial.probabilities, snap.probabilities)) {
      note.textContent = `Leader held on ${leader} while the other candidates moved.`;
    } else {
      note.textContent = `No measurable change yet.`;
    }
    host.appendChild(note);

    const legend = document.createElement("p");
    legend.className = "out-legend";
    legend.innerHTML = `<span class="out-legend-key"></span>outline = initial share`;
    host.appendChild(legend);
  }

  function movedAnywhere(a, b) {
    return a.some((v, i) => Math.abs(v - b[i]) > 0.005);
  }

  return { update };
}

/* ——— bottom: prediction dynamics across loops ————————————————— */

export function mountTrajectory(host, options) {
  const settings = options || {};
  const onFocus = settings.onFocus || function () {};
  const svg = fitSvg(host, "0 0 640 236");
  const state = { run: null, focus: -1 };

  const PAD_L = 46;
  const PAD_R = 92;
  const PAD_T = 34;
  const PAD_B = 46;

  function xFor(step, total) {
    const w = 640 - PAD_L - PAD_R;
    if (total <= 0) return PAD_L + w / 2;
    return PAD_L + (w * step) / total;
  }

  function yFor(p) {
    const h = 236 - PAD_T - PAD_B;
    return PAD_T + h * (1 - p);
  }

  function draw() {
    const run = state.run;
    if (!run) return;
    clear(svg);

    const frames = [{ label: "start", snap: run.initial, eta: null }].concat(
      run.loops.map((loop) => ({ label: `L${loop.loop}`, snap: loop, eta: loop.eta }))
    );
    const total = frames.length - 1;

    /* frame grid */
    frames.forEach((frame, i) => {
      const x = xFor(i, total);
      svg.appendChild(
        svgEl("line", {
          x1: x,
          y1: PAD_T,
          x2: x,
          y2: 236 - PAD_B,
          stroke: RULE,
          "stroke-width": 0.8,
          "stroke-dasharray": i === 0 ? null : "2 4"
        })
      );
      svg.appendChild(
        text(x, 236 - PAD_B + 16, frame.label, { class: "viz-minuscule", "text-anchor": "middle" })
      );
      if (frame.eta != null) {
        svg.appendChild(
          text(x, 236 - PAD_B + 30, `×${frame.eta.toFixed(2)}`, {
            class: "viz-mono",
            "text-anchor": "middle",
            fill: frame.eta === 1 ? "#8a8578" : AMBER
          })
        );
      }
    });

    /* probability guides */
    [0, 0.5, 1].forEach((p) => {
      svg.appendChild(
        svgEl("line", {
          x1: PAD_L,
          y1: yFor(p),
          x2: 640 - PAD_R,
          y2: yFor(p),
          stroke: RULE,
          "stroke-width": p === 0.5 ? 0.8 : 1
        })
      );
      svg.appendChild(
        text(PAD_L - 10, yFor(p) + 4, `${p * 100}%`, {
          class: "viz-minuscule",
          "text-anchor": "end"
        })
      );
    });

    /* one line per candidate, straight segments: no interpolation of behaviour */
    TOKEN.forEach((token, i) => {
      const points = frames
        .map((frame, k) => `${xFor(k, total).toFixed(2)},${yFor(frame.snap.probabilities[i]).toFixed(2)}`)
        .join(" ");
      svg.appendChild(
        svgEl("polyline", {
          points,
          fill: "none",
          stroke: CANDIDATE_COLOURS[i],
          "stroke-width": 1.6,
          "stroke-linejoin": "round"
        })
      );
      frames.forEach((frame, k) => {
        svg.appendChild(
          svgEl("circle", {
            cx: xFor(k, total),
            cy: yFor(frame.snap.probabilities[i]),
            r: k === state.focus + 1 ? 3.4 : 2,
            fill: CANDIDATE_COLOURS[i]
          })
        );
      });
      const last = frames[frames.length - 1];
      svg.appendChild(
        text(640 - PAD_R + 10, yFor(last.snap.probabilities[i]) + 4, `${token} ${pct(last.snap.probabilities[i])}`, {
          class: "viz-small",
          fill: CANDIDATE_COLOURS[i]
        })
      );
    });

    /* focus cursor */
    const fx = xFor(state.focus + 1, total);
    svg.appendChild(
      svgEl("line", {
        x1: fx,
        y1: PAD_T - 8,
        x2: fx,
        y2: 236 - PAD_B,
        stroke: INK,
        "stroke-width": 1
      })
    );

    svg.appendChild(text(0, 16, "PROBABILITY ACROSS LOOPS", { class: "viz-kicker" }));

    /* hover targets: one per frame */
    const spacing = (640 - PAD_L - PAD_R) / Math.max(1, total);
    frames.forEach((frame, i) => {
      const hit = svgEl("rect", {
        x: xFor(i, total) - spacing / 2,
        y: PAD_T - 10,
        width: spacing,
        height: 236 - PAD_B - PAD_T + 20,
        fill: "transparent",
        style: "cursor:crosshair"
      });
      hit.addEventListener("pointerenter", () => onFocus(i - 1));
      hit.addEventListener("click", () => onFocus(i - 1));
      svg.appendChild(hit);
    });
    svg.addEventListener("pointerleave", () => onFocus(-1));
  }

  return {
    update(run, focus) {
      state.run = run;
      state.focus = focus == null ? -1 : focus;
      draw();
    }
  };
}

/* ——— read-out of the focused state, as text —————————————————
 * Used under the trajectory so a hover has a legible result even before the
 * reader looks back at the panels.
 */

export function describeFocus(run, focus) {
  if (!run) return "";
  if (focus < 0 || !run.loops[focus]) {
    const s = run.initial;
    return `Initial state · p(${TOKEN[s.leader]}) = ${pct(s.maxProbability)} · budget ${s.budget.toFixed(
      2
    )} of ${run.task.steps} · no update applied`;
  }
  const loop = run.loops[focus];
  return `Loop ${loop.loop} · η = ${loop.eta.toFixed(2)} · p(${TOKEN[loop.leader]}) = ${pct(
    loop.maxProbability
  )} · budget ${loop.remainingRelations.toFixed(2)} · |Δ| = ${loop.displacement.toFixed(2)}${
    loop.changedLeader ? " · leader changed" : ""
  }`;
}

export { WEIGHTS, TOKEN, pct };
