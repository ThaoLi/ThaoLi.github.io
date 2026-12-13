/* visualizations.js — all rendering. No arithmetic that belongs to the model.
 *
 * Every figure here takes a finished run object from demo-engine.js (or from a
 * real backend exposing the same shape) and draws it. Nothing in this file
 * computes probabilities, fits temperatures, or knows what a preset is; that
 * separation is what lets the same components survive the switch to a trained
 * model.
 *
 * Figures are plain SVG built with createElementNS. Class names are the ones
 * defined in css/playground.css, so no inline styling is needed beyond
 * geometry.
 */

const NS = "http://www.w3.org/2000/svg";

/* ——— tiny SVG helpers ————————————————————————————————————— */

function node(tag, attrs = {}) {
  const element = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null) continue;
    element.setAttribute(k, String(v));
  }
  return element;
}

function text(x, y, content, cls, extra = {}) {
  const t = node("text", { x, y, class: cls || null, ...extra });
  t.textContent = content;
  return t;
}

function rect(x, y, w, h, cls, extra = {}) {
  return node("rect", { x, y, width: w, height: h, class: cls || null, ...extra });
}

function line(x1, y1, x2, y2, cls, extra = {}) {
  return node("line", { x1, y1, x2, y2, class: cls || null, ...extra });
}

function path(d, cls, extra = {}) {
  return node("path", { d, class: cls || null, ...extra });
}

function circle(cx, cy, r, cls, extra = {}) {
  return node("circle", { cx, cy, r, class: cls || null, ...extra });
}

function canvas(host, width, height, label) {
  host.textContent = "";
  const svg = node("svg", {
    viewBox: `0 0 ${width} ${height}`,
    preserveAspectRatio: "xMidYMid meet",
    role: "img",
    "aria-label": label
  });
  const title = node("title");
  title.textContent = label;
  svg.append(title);
  host.append(svg);
  return svg;
}

const pct = (p, digits = 1) => `${(p * 100).toFixed(digits)}%`;
const arrowHead = (x, y, angle, cls, size = 5) => {
  const a = (angle * Math.PI) / 180;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const px = -dy;
  const py = dx;
  return path(
    `M ${x} ${y} L ${x - dx * size * 1.6 + px * size * 0.7} ${y - dy * size * 1.6 + py * size * 0.7} ` +
      `L ${x - dx * size * 1.6 - px * size * 0.7} ${y - dy * size * 1.6 - py * size * 0.7} Z`,
    cls
  );
};

/* ——— Fig. 1 — architecture comparison ——————————————————————
 * Static. The point it has to make is that the looped side reuses one set of
 * weights rather than growing a stack.
 */
export function mountArchitecture(host) {
  const W = 900;
  const H = 396;
  const svg = canvas(
    host,
    W,
    H,
    "Two diagrams. Left: a conventional transformer with four distinct layers, each with its own parameters. Right: a looped model applying one shared block three times, with the block's output returning to its own input."
  );

  const drawStack = ({ x, label, stepLabels, shared }) => {
    const w = 208;
    const h = 40;
    const gap = 20;
    const bottom = 352;
    const group = node("g");
    group.append(text(x, 18, label, "stack-label"));

    /* input */
    group.append(rect(x, bottom - 32, w, 30, "io", { rx: 2 }));
    group.append(text(x + 10, bottom - 12, "input x", "io-label"));

    let y = bottom - 32 - gap - h;
    stepLabels.forEach((stepLabel, i) => {
      const cls = shared ? "layer layer--shared" : "layer";
      group.append(rect(x, y, w, h, cls, { rx: shared ? 2 : 0 }));
      group.append(text(x + 10, y + 17, stepLabel.title, shared ? "step-tag" : "step-tag", { "font-weight": 600 }));
      group.append(text(x + 10, y + 30, stepLabel.sub, "step-tag"));
      /* forward arrow from the box below into this one */
      const ax = x + w / 2;
      group.append(line(ax, y + h + gap - 4, ax, y + h + 2, "lead"));
      group.append(arrowHead(ax, y + h + 1, -90, "loop-arrow"));
      if (i === stepLabels.length - 1) {
        /* output above the last (topmost) step */
        group.append(line(ax, y - 4, ax, y - 18, "lead"));
        group.append(arrowHead(ax, y - 19, -90, "loop-arrow"));
        group.append(rect(x, y - 18 - 30, w, 30, "io", { rx: 2 }));
        group.append(text(x + 10, y - 18 - 11, "p(next token)", "io-label"));
      }
      y -= h + gap;
    });

    return { group, w, top: y + h + gap };
  };

  const left = drawStack({
    x: 34,
    label: "Conventional stack",
    stepLabels: [
      { title: "Layer 4", sub: "W₄, distinct" },
      { title: "Layer 3", sub: "W₃, distinct" },
      { title: "Layer 2", sub: "W₂, distinct" },
      { title: "Layer 1", sub: "W₁, distinct" }
    ],
    shared: false
  });
  svg.append(left.group);

  const right = drawStack({
    x: 470,
    label: "Looped model",
    stepLabels: [
      { title: "Step 3", sub: "same block θ" },
      { title: "Step 2", sub: "same block θ" },
      { title: "Step 1", sub: "same block θ" }
    ],
    shared: true
  });
  svg.append(right.group);

  /* the return path: output re-enters as input */
  const rx = 470 + 208;
  const topStep = 352 - 32 - 20 - 40; /* y of bottom step */
  const lastStepY = topStep - 2 * (40 + 20);
  const returnD =
    `M ${rx - 4} ${lastStepY + 20} H ${rx + 46} V ${topStep + 20} H ${rx - 2}`;
  right.group.append(path(returnD, "loop-path"));
  right.group.append(arrowHead(rx - 2, topStep + 20, 180, "loop-arrow"));

  /* brace: one set of weights */
  const braceX = 470 - 16;
  right.group.append(
    path(
      `M ${braceX + 8} ${topStep} H ${braceX} V ${lastStepY + 40} H ${braceX + 8}`,
      "shared-brace"
    )
  );
  right.group.append(
    text(braceX - 6, (topStep + lastStepY + 40) / 2, "one set of weights", "brace-label", {
      transform: `rotate(-90 ${braceX - 6} ${(topStep + lastStepY + 40) / 2})`,
      "text-anchor": "middle"
    })
  );

  /* how many times, and what changes */
  right.group.append(
    text(rx + 54, topStep + 20 + 14, "repeat", "brace-label")
  );
  right.group.append(text(rx + 54, topStep + 20 + 28, "n times", "brace-label"));

  /* connecting note between the two diagrams */
  svg.append(line(296, 30, 296, 372, "rule"));
  svg.append(text(276, 200, "same input", "stack-label", { transform: "rotate(-90 276 200)", "text-anchor": "middle" }));
};

/* ——— Panel B — shared recurrent network —————————————————————
 * The highlighted step follows the loop currently being read out, so the
 * diagram and the numbers in panel D stay tied together.
 */
export function mountNetwork(host) {
  const W = 520;
  const H = 300;
  const svg = canvas(
    host,
    W,
    H,
    "Diagram of one shared block applied repeatedly. Four candidate inputs enter a block with a single parameter set; the block's output is fed back into its own input through the readout head."
  );

  const blockX = 150;
  const blockY = 52;
  const blockW = 180;
  const blockH = 168;

  /* inputs */
  const inputYs = [84, 122, 160, 198];
  ["A", "B", "C", "D"].forEach((id, i) => {
    svg.append(circle(62, inputYs[i], 9, "node"));
    svg.append(text(62, inputYs[i] + 3.2, id, "pip-label", { "text-anchor": "middle" }));
    svg.append(line(71, inputYs[i], blockX - 2, inputYs[i], "edge"));
  });
  svg.append(text(62, 46, "input", "tag", { "text-anchor": "middle" }));

  /* the block itself */
  svg.append(rect(blockX, blockY, blockW, blockH, "block", { rx: 2 }));
  svg.append(rect(blockX - 5, blockY - 5, blockW + 10, blockH + 10, "block-shell", { rx: 3 }));
  svg.append(text(blockX + 10, blockY + 16, "shared block θ", "t-strong"));
  svg.append(text(blockX + 10, blockY + 28, "weights reused every step", "t-faint"));

  /* hidden state nodes inside the block */
  const hx = blockX + blockW / 2;
  [96, 132, 168].forEach((dy) => {
    svg.append(circle(hx, blockY + dy - 40 + 20, 7, "node node--hidden"));
  });
  svg.append(text(blockX + 10, blockY + blockH - 10, "h ← block(h)", "t-mono t-faint"));

  /* readout head */
  const headX = 372;
  svg.append(rect(headX, 108, 84, 56, "io", { rx: 2 }));
  svg.append(text(headX + 8, 126, "readout", "t-strong"));
  svg.append(text(headX + 8, 140, "softmax(z/T)", "t-mono t-faint"));
  svg.append(line(blockX + blockW + 4, 136, headX - 4, 136, "edge edge--active"));
  svg.append(arrowHead(headX - 6, 136, 0, "loopback-arrow"));

  /* recurrent feedback: head output returns to the block input */
  const fb = `M ${headX + 84} 136 H ${headX + 104} V 38 H ${blockX + blockW / 2} V ${blockY - 8}`;
  svg.append(path(fb, "loopback"));
  svg.append(arrowHead(blockX + blockW / 2, blockY - 8, 90, "loopback-arrow"));
  svg.append(text(headX + 108, 96, "next pass", "tag tag--amber"));

  /* step pips: one per loop, current one highlighted */
  const pipY = 262;
  svg.append(text(34, pipY + 3.5, "step", "tag"));

  return {
    update(run, current) {
      svg.querySelectorAll(".pips").forEach((g) => g.remove());
      const g = node("g", { class: "pips" });
      const max = Math.max(1, run.probabilities.length - 1);
      const startX = 92;
      const step = Math.min(38, 300 / max);
      for (let i = 0; i <= max; i += 1) {
        const x = startX + i * step;
        const state = i === current ? "current" : i < current ? "done" : "future";
        g.append(circle(x, pipY, 8, `step-pip step-pip--${state}`));
        g.append(
          text(x, pipY + 3, i === 0 ? "0" : String(i), state === "current" ? "pip-label pip-label--current" : "pip-label", {
            "text-anchor": "middle"
          })
        );
        if (i < max) {
          g.append(line(x + 9, pipY, startX + (i + 1) * step - 9, pipY, "rule"));
        }
      }
      g.append(
        text(startX + max * step + 26, pipY + 3.5, `loop ${current} of ${max}`, "tag tag--amber")
      );
      svg.append(g);
    }
  };
};

/* ——— Panel D — candidate probabilities —————————————————————— */
export function mountBars(host) {
  const W = 480;
  const rowH = 34;
  const H = rowH * 4 + 16;
  const labelW = 96;
  const trackW = 296;
  const svg = canvas(host, W, H, "Bar chart of candidate token probabilities at the current loop.");

  return {
    update(run, loop) {
      const probs = run.probabilities[loop];
      const initial = run.probabilities[0];
      const lead = indexOfMax(probs);
      svg.querySelectorAll(".bars").forEach((g) => g.remove());
      const g = node("g", { class: "bars" });

      probs.forEach((p, i) => {
        const y = 8 + i * rowH;
        const cy = y + rowH / 2;
        g.append(text(0, cy + 3.5, run.candidates[i].id, "bar-label"));
        g.append(rect(labelW, cy - 8, trackW, 16, "bar-track", { rx: 1 }));
        const w = Math.max(1.5, trackW * p);
        const cls = i === lead ? "bar-fill bar-fill--lead" : "bar-fill";
        g.append(rect(labelW, cy - 8, w, 16, cls, { rx: 1 }));

        /* where this candidate started, so the movement is legible */
        const x0 = labelW + trackW * initial[i];
        g.append(line(x0, cy - 12, x0, cy + 12, "delta-tick"));

        const valueCls = i === lead ? "bar-value bar-value--lead" : "bar-value";
        g.append(text(labelW + trackW + 10, cy + 3.5, pct(p), valueCls));
      });

      svg.append(g);
      host.setAttribute(
        "aria-label",
        `Candidate probabilities at loop ${loop}: ` +
          run.candidates.map((c, i) => `${c.id} ${pct(probs[i])}`).join(", ") +
          ". Dashed ticks mark each candidate's initial probability."
      );
    }
  };
};

/* ——— Panel D — ranking ————————————————————————————————————— */
export function mountRanking(host) {
  return {
    update(run, loop) {
      const probs = run.probabilities[loop];
      const start = run.probabilities[0];
      const order = probs.map((p, i) => i).sort((a, b) => probs[b] - probs[a]);
      const rankNow = new Map(order.map((idx, pos) => [idx, pos]));
      const rankStart = new Map(
        start
          .map((p, i) => i)
          .sort((a, b) => start[b] - start[a])
          .map((idx, pos) => [idx, pos])
      );

      host.textContent = "";
      order.forEach((idx, pos) => {
        const row = document.createElement("div");
        row.className = "rank-row";

        const posEl = document.createElement("span");
        posEl.className = "rank-pos";
        posEl.textContent = String(pos + 1);

        const token = document.createElement("span");
        token.className = "rank-token";
        const swatch = document.createElement("span");
        swatch.className = "rank-swatch";
        if (pos !== 0) swatch.style.background = "var(--slate)";
        token.append(swatch, document.createTextNode(run.candidates[idx].id));

        const prob = document.createElement("span");
        prob.className = "rank-prob";
        prob.textContent = pct(probs[idx]);

        const move = document.createElement("span");
        move.className = "rank-move";
        const delta = (rankStart.get(idx) ?? pos) - pos;
        if (delta === 0) {
          move.textContent = "—";
          move.classList.add("rank-move--hold");
        } else if (delta > 0) {
          move.textContent = `↑ ${delta}`;
          move.classList.add("rank-move--up");
        } else {
          move.textContent = `↓ ${Math.abs(delta)}`;
          move.classList.add("rank-move--down");
        }

        row.append(posEl, token, prob, move);
        host.append(row);
      });
    }
  };
};

/* ——— Panel D — trajectory ————————————————————————————————— */
export function mountTrajectory(host) {
  const W = 480;
  const H = 178;
  const pad = { l: 30, r: 46, t: 14, b: 26 };
  const svg = canvas(host, W, H, "Candidate probability plotted across recurrent loops.");

  return {
    update(run, loop) {
      svg.querySelectorAll(".traj").forEach((g) => g.remove());
      const g = node("g", { class: "traj" });
      const steps = run.probabilities.length;
      const x = (i) => pad.l + ((W - pad.l - pad.r) * i) / Math.max(1, steps - 1);
      const maxP = Math.max(0.5, ...run.probabilities.flat());
      const yMax = Math.min(1, Math.ceil(maxP * 4) / 4);
      const y = (p) => H - pad.b - ((H - pad.t - pad.b) * p) / yMax;

      /* grid */
      [0, 0.25, 0.5, 0.75, 1]
        .filter((t) => t <= yMax + 1e-9)
        .forEach((t) => {
          g.append(line(pad.l, y(t), W - pad.r, y(t), "grid"));
          g.append(text(pad.l - 6, y(t) + 3, `${Math.round(t * 100)}%`, "t-faint", { "text-anchor": "end" }));
        });
      g.append(line(pad.l, y(0), W - pad.r, y(0), "axis"));

      /* x labels */
      for (let i = 0; i < steps; i += 1) {
        g.append(text(x(i), H - pad.b + 13, i === 0 ? "init" : `L${i}`, "t-faint", { "text-anchor": "middle" }));
      }

      const finalRow = run.probabilities[steps - 1];
      const lead = indexOfMax(finalRow);
      /* second series picked for contrast: highest probability that is not the leader at the start */
      let alt = -1;
      let altP = -Infinity;
      run.probabilities[0].forEach((p, i) => {
        if (i !== lead && p > altP) {
          altP = p;
          alt = i;
        }
      });

      const colourOf = (i) => (i === lead ? "series series--lead" : i === alt ? "series series--alt" : "series series--muted");

      run.probabilities.forEach((row, i) => {
        if (i === lead || i === alt) return;
        const d = row.map((p, s) => `${s === 0 ? "M" : "L"} ${x(s)} ${y(p)}`).join(" ");
        g.append(path(d, colourOf(i)));
      });
      [lead, alt].filter((i) => i >= 0).forEach((i) => {
        if (i === lead && i === alt) return;
        const d = run.probabilities.map((row, s) => `${s === 0 ? "M" : "L"} ${x(s)} ${y(row[i])}`).join(" ");
        g.append(path(d, colourOf(i)));
        const last = run.probabilities[steps - 1][i];
        g.append(
          text(W - pad.r + 6, y(last) + 3, `${run.candidates[i].id} ${Math.round(last * 100)}%`, "end-label")
        );
      });

      /* one point per step on the leader */
      run.probabilities.forEach((row, s) => {
        g.append(circle(x(s), y(row[lead]), 2.6, "pt"));
      });

      /* cursor at the loop being read out */
      g.append(line(x(loop), pad.t - 4, x(loop), H - pad.b, "cursor"));
      svg.append(g);

      host.setAttribute(
        "aria-label",
        `Probability across ${steps} readout steps. ` +
          run.candidates.map((c, i) => {
            const series = run.probabilities.map((row) => Math.round(row[i] * 100));
            return `${c.id}: ${series.join(", ")} percent`;
          }).join("; ") + "."
      );
    }
  };
};

/* ——— Panel D — per-loop strip ——————————————————————————————— */
export function mountStrip(host) {
  const W = 480;
  const labelW = 24;
  const cellH = 20;
  const top = 16;
  const H = top + cellH * 4 + 6;
  const svg = canvas(host, W, H, "Readout state of each candidate at each loop, as a grid.");

  return {
    update(run, loop) {
      svg.querySelectorAll(".strip").forEach((g) => g.remove());
      const g = node("g", { class: "strip" });
      const cols = run.probabilities.length; /* loop 0 .. L */
      const rows = run.candidates.length;
      const cellW = (W - labelW - 4) / cols;

      for (let c = 0; c < cols; c += 1) {
        g.append(
          text(labelW + cellW * (c + 0.5), top - 6, c === 0 ? "init" : `L${c}`, "col-label", { "text-anchor": "middle" })
        );
      }

      run.candidates.forEach((cand, r) => {
        const y = top + r * cellH;
        g.append(text(0, y + cellH / 2 + 3, cand.id, "row-label"));
        run.probabilities.forEach((row, c) => {
          const p = row[r];
          const t = Math.min(1, Math.sqrt(p));
          g.append(
            rect(labelW + cellW * c + 0.75, y + 0.75, cellW - 1.5, cellH - 1.5, "cell", {
              fill: `rgba(51, 98, 143, ${(0.06 + 0.72 * t).toFixed(3)})`,
              rx: 1
            })
          );
          if (cellW > 34) {
            g.append(
              text(labelW + cellW * (c + 0.5), y + cellH / 2 + 3.2, Math.round(p * 100), "col-label", {
                "text-anchor": "middle",
                fill: t > 0.5 ? "#ffffff" : "#6c7a86"
              })
            );
          }
        });
      });

      const cursor = Math.max(0, Math.min(cols - 1, loop));
      g.append(
        rect(labelW + cellW * cursor + 0.75, top + 0.75, cellW - 1.5, cellH * rows - 1.5, "cell--cursor", {
          fill: "none",
          rx: 1
        })
      );
      svg.append(g);

      host.setAttribute(
        "aria-label",
        "Readout state per candidate and loop: " +
          run.candidates
            .map((cand, r) => `${cand.id}: ${run.probabilities.map((row) => Math.round(row[r] * 100)).join(", ")} percent`)
            .join("; ") +
          `, columns running from loop 0 to loop ${cols - 1}.`
      );
    }
  };
};

/* ——— S3 — temperature reference vs actual —————————————————
 * bars are grouped per candidate: pale = the initial distribution rescaled by
 * the chosen temperature, blue = what the recurrence actually produced.
 */
export function mountCompare(host) {
  const W = 520;
  const H = 232;
  const svg = canvas(host, W, H, "Comparison of a temperature-rescaled reference distribution with the actual recurrent output.");

  return {
    update({ candidates, reference, actual, temperature, gapIndex }) {
      svg.querySelectorAll(".cmp").forEach((g) => g.remove());
      const g = node("g", { class: "cmp" });
      const pad = { l: 28, r: 8, t: 44, b: 42 };
      const plotH = H - pad.t - pad.b;
      const baseY = H - pad.b;
      const groupW = (W - pad.l - pad.r) / candidates.length;
      const barW = Math.min(30, groupW * 0.28);
      const maxP = Math.max(0.4, ...reference, ...actual);

      [0, 0.5, 1]
        .filter((t) => t <= maxP + 1e-9)
        .forEach((t) => {
          const y = baseY - (plotH * t) / maxP;
          g.append(line(pad.l, y, W - pad.r, y, "grid"));
          g.append(text(pad.l - 6, y + 3, `${Math.round(t * 100)}%`, "t-faint", { "text-anchor": "end" }));
        });
      g.append(line(pad.l, baseY, W - pad.r, baseY, "axis"));

      /* legend */
      g.append(rect(pad.l, 10, 10, 10, "legend-swatch--ref"));
      g.append(
        text(pad.l + 16, 19, `initial distribution, temperature ${temperature.toFixed(2)}`, "legend-text")
      );
      g.append(rect(pad.l + 246, 10, 10, 10, "legend-swatch--act"));
      g.append(text(pad.l + 262, 19, "actual recurrent output", "legend-text"));

      candidates.forEach((cand, i) => {
        const cx = pad.l + groupW * (i + 0.5);
        const refH = (plotH * reference[i]) / maxP;
        const actH = (plotH * actual[i]) / maxP;
        const lead = actual[i] === Math.max(...actual);

        g.append(rect(cx - barW - 2, baseY - refH, barW, refH, "ref-bar", { rx: 0 }));
        g.append(rect(cx + 2, baseY - actH, barW, actH, lead ? "act-bar act-bar--lead" : "act-bar", { rx: 0 }));
        g.append(rect(cx - barW - 2, baseY - Math.max(refH, actH) - 0.5, barW * 2 + 4, 1, "bar-outline"));

        g.append(text(cx, baseY + 15, cand.id, "token-label", { "text-anchor": "middle" }));
        g.append(
          text(cx, baseY + 28, `${Math.round(reference[i] * 100)} → ${Math.round(actual[i] * 100)}`, "val-label", {
            "text-anchor": "middle"
          })
        );

        if (i === gapIndex) {
          const yTop = baseY - Math.max(refH, actH);
          const yBot = baseY - Math.min(refH, actH);
          g.append(line(cx + barW + 8, yBot, cx + barW + 8, yTop, "gap-mark"));
          g.append(
            text(cx + barW + 12, (yTop + yBot) / 2 + 3, `gap ${Math.round(Math.abs(actual[i] - reference[i]) * 100)}`, "gap-label")
          );
        }
      });

      svg.append(g);
      host.setAttribute(
        "aria-label",
        "Reference distribution at the chosen temperature versus the actual recurrent output: " +
          candidates.map((c, i) => `${c.id} ${pct(reference[i])} versus ${pct(actual[i])}`).join(", ") + "."
      );
    }
  };
};

/* ——— shared ——————————————————————————————————————————————— */
export function indexOfMax(row) {
  let best = 0;
  for (let i = 1; i < row.length; i += 1) if (row[i] > row[best]) best = i;
  return best;
}
