/* playground.js — interaction logic for the Mini LoopLM playground (S2) and
 * for the temperature comparison in S3.
 *
 * Responsibility split:
 *   demo-engine.js   numbers
 *   visualizations.js  drawing
 *   this file        state, controls, wording, announcements
 *
 * No arithmetic happens here beyond presentation-level comparison of arrays
 * that the engine produced.
 */

import {
  DEFAULT_PARAMS,
  LIMITS,
  PRESETS,
  bestTemperature,
  computeRun,
  softmax,
  runDemo
} from "./demo-engine.js";

import {
  mountArchitecture,
  mountBars,
  mountCompare,
  mountNetwork,
  mountRanking,
  mountStrip,
  mountTrajectory,
  indexOfMax
} from "./visualizations.js";

const pct = (v, digits = 1) => `${(v * 100).toFixed(digits)}%`;

/* ——— state ————————————————————————————————————————————————— */

const state = {
  preset: DEFAULT_PARAMS.preset,
  complexity: DEFAULT_PARAMS.complexity,
  context: DEFAULT_PARAMS.context,
  distractor: DEFAULT_PARAMS.distractor,
  loops: DEFAULT_PARAMS.loops,
  initial: DEFAULT_PARAMS.initial,
  readout: DEFAULT_PARAMS.readout,
  run: null
};

const compare = {
  preset: "revise",
  temperature: 1,
  fitted: null /* {temperature, tv} once the reader asks for a fit */
};

/* ——— element lookup ——————————————————————————————————————— */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const el = {
  live: $("[data-live]"),
  readoutLabel: $("[data-readout-label]"),
  rankSummary: $("[data-rank-summary]"),
  trajectoryMeta: $("[data-trajectory-meta]"),
  notice: $("[data-prototype-notice]"),
  verdict: $("[data-verdict]"),
  tv: $("[data-metric='tv']"),
  bestT: $("[data-metric='t']")
};

const figures = {};

/* ——— format a control value for its <output> —————————————— */
function formatControl(name, value) {
  if (name === "loops") return String(Math.round(value));
  return Number(value).toFixed(2);
}

function readControls() {
  $$("[data-control]").forEach((input) => {
    const name = input.dataset.control;
    if (name === "compare-temp") return;
    if (name === "initial") {
      state.initial = input.value;
      return;
    }
    const v = Number(input.value);
    if (name in state) state[name] = v;
    const out = $(`[data-out='${name}']`);
    if (out) out.textContent = formatControl(name, v);
  });
}

/* ——— panel D + B rendering ————————————————————————————————— */
function renderRun() {
  const run = state.run;
  if (!run) return;
  const last = run.probabilities.length - 1;

  figures.network.update(run, last);
  figures.bars.update(run, last);
  figures.ranking.update(run, last);
  figures.trajectory.update(run, last);
  figures.strip.update(run, last);

  if (el.readoutLabel) el.readoutLabel.textContent = `loop ${run.loops} of ${run.loops}`;

  const finalRow = run.probabilities[last];
  const startRow = run.probabilities[0];
  const topNow = indexOfMax(finalRow);
  const topStart = indexOfMax(startRow);
  const orderNow = finalRow
    .map((p, i) => i)
    .sort((a, b) => finalRow[b] - finalRow[a]);
  const orderStart = startRow
    .map((p, i) => i)
    .sort((a, b) => startRow[b] - startRow[a]);
  const swapped = orderNow.some((idx, pos) => orderStart[pos] !== idx);

  if (el.rankSummary) {
    el.rankSummary.textContent =
      topNow === topStart
        ? `top-1 held · ${swapped ? "lower order changed" : "order unchanged"}`
        : `top-1 changed ${run.candidates[topStart].id} → ${run.candidates[topNow].id}`;
  }

  if (el.trajectoryMeta) {
    const delta = finalRow[topNow] - startRow[topNow];
    const sign = delta >= 0 ? "+" : "−";
    el.trajectoryMeta.textContent = `${run.candidates[topNow].id} ${pct(startRow[topNow])} → ${pct(
      finalRow[topNow]
    )} (${sign}${pct(Math.abs(delta))})`;
  }

  announce(run);
  labelSource(run);
}

let announceTimer = null;
function announce(run) {
  if (!el.live) return;
  const last = run.probabilities.length - 1;
  const row = run.probabilities[last];
  const top = indexOfMax(row);
  const text =
    `${PRESETS[run.params.preset] ? PRESETS[run.params.preset].name : ""} example, ${run.loops} loop${
      run.loops === 1 ? "" : "s"
    }. Leading candidate ${run.candidates[top].id} at ${pct(row[top])}. ` +
    `Ranking: ${row
      .map((p, i) => i)
      .sort((a, b) => row[b] - row[a])
      .map((i) => `${run.candidates[i].id} ${pct(row[i])}`)
      .join(", ")}.`;

  if (announceTimer) clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    el.live.textContent = text;
  }, 260);
}

function labelSource(run) {
  if (!el.notice || !run) return;
  if (run.source === "synthetic") return;
  el.notice.textContent =
    "Model output from the connected backend. The interface below is the same one used for the synthetic prototype.";
}

/* ——— recompute ———————————————————————————————————————————— */
let pending = 0;

async function recompute() {
  const ticket = ++pending;
  const run = await computeRun({
    preset: state.preset,
    complexity: state.complexity,
    context: state.context,
    distractor: state.distractor,
    loops: state.loops,
    initial: state.initial,
    readout: state.readout
  });
  if (ticket !== pending) return; /* a newer change already won */
  state.run = run;
  renderRun();
}

/* ——— S3: reference versus actual ————————————————————————— */

const compareRunCache = new Map();

function compareRun(preset) {
  if (!compareRunCache.has(preset)) {
    compareRunCache.set(
      preset,
      runDemo({
        preset,
        complexity: 0.5,
        context: 0.6,
        distractor: 0.15,
        loops: 4,
        initial: "settled",
        readout: 1
      })
    );
  }
  return compareRunCache.get(preset);
}

function renderCompare() {
  const run = compareRun(compare.preset);
  const last = run.probabilities.length - 1;
  const reference = softmax(run.logits[0], compare.temperature);
  const actual = run.probabilities[last];

  let gapIndex = 0;
  for (let i = 1; i < actual.length; i += 1) {
    if (Math.abs(actual[i] - reference[i]) > Math.abs(actual[gapIndex] - reference[gapIndex])) gapIndex = i;
  }

  figures.compare.update({
    candidates: run.candidates,
    reference,
    actual,
    temperature: compare.temperature,
    gapIndex
  });

  const tvNow = actual.reduce((acc, p, i) => acc + Math.abs(p - reference[i]), 0) / 2;
  if (el.tv) el.tv.textContent = pct(tvNow);

  if (el.bestT) {
    el.bestT.textContent = compare.fitted ? compare.fitted.temperature.toFixed(2) : "not fitted";
  }

  if (el.verdict) {
    if (!compare.fitted) {
      el.verdict.textContent =
        "Drag the temperature, then fit it. Whatever gap survives the best fit is the part rescaling cannot explain.";
    } else {
      const { temperature, tv } = compare.fitted;
      const name = PRESETS[compare.preset].name.toLowerCase();
      if (tv < 0.03) {
        el.verdict.textContent =
          `At its best fit (T = ${temperature.toFixed(2)}) the reference lands within ${pct(tv)} of the output. ` +
          `Sharpening alone accounts for this change; the ${name} example is what a temperature story predicts.`;
      } else {
        el.verdict.textContent =
          `At its best fit (T = ${temperature.toFixed(2)}) a gap of ${pct(tv)} remains. ` +
          "Rescaling preserves the order of candidates for every positive temperature, so this gap is not a matter of sharpening: something other than temperature moved mass between candidates.";
      }
    }
  }
}

function fitBestTemperature() {
  const run = compareRun(compare.preset);
  const last = run.probabilities.length - 1;
  const best = bestTemperature(run.logits[0], run.probabilities[last]);
  compare.fitted = { temperature: best.temperature, tv: best.tv };

  /* the slider cannot go below its own minimum; the reported fit is the true
   * optimum either way */
  const clamped = Math.min(LIMITS.temperature.max, Math.max(LIMITS.temperature.min, best.temperature));
  const input = $("[data-control='compare-temp']");
  if (input) input.value = String(clamped);
  compare.temperature = clamped;
  const out = $("[data-out='compare-temp']");
  if (out) out.textContent = clamped.toFixed(2);

  renderCompare();

  if (el.live && el.verdict) {
    el.live.textContent = el.verdict.textContent;
  }
}

/* ——— wiring ——————————————————————————————————————————————— */

function syncSegmented(group, attr, value) {
  $$(`[${attr}]`, group).forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.getAttribute(attr) === value));
  });
}

function init() {
  /* figures */
  mountArchitecture($("[data-viz='architecture']"));
  figures.network = mountNetwork($("[data-viz='network']"));
  figures.bars = mountBars($("[data-viz='bars']"));
  figures.ranking = mountRanking($("[data-viz='ranking']"));
  figures.trajectory = mountTrajectory($("[data-viz='trajectory']"));
  figures.strip = mountStrip($("[data-viz='strip']"));
  figures.compare = mountCompare($("[data-viz='compare']"));

  /* preset group */
  const presetGroup = $("[data-segmented='preset']");
  if (presetGroup) {
    syncSegmented(presetGroup, "data-preset", state.preset);
    presetGroup.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-preset]");
      if (!btn) return;
      state.preset = btn.dataset.preset;
      syncSegmented(presetGroup, "data-preset", state.preset);
      recompute();
    });
  }

  /* controls */
  $$("[data-control]").forEach((input) => {
    const name = input.dataset.control;
    const out = $(`[data-out='${name}']`);
    if (out && name !== "initial") out.textContent = formatControl(name, Number(input.value));

    if (name === "compare-temp") {
      input.addEventListener("input", () => {
        compare.temperature = Number(input.value);
        if (out) out.textContent = Number(input.value).toFixed(2);
        compare.fitted = null; /* manual exploration invalidates the previous fit */
        renderCompare();
      });
      return;
    }

    input.addEventListener("input", () => {
      if (name === "initial") state.initial = input.value;
      else if (name in state) state[name] = Number(input.value);
      if (out && name !== "initial") out.textContent = formatControl(name, Number(input.value));
      recompute();
    });
    input.addEventListener("change", () => {
      readControls();
      if (name !== "initial") recompute();
    });
  });

  /* actions */
  $$("[data-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.dataset.action;
      if (action === "reset") {
        resetPlayground();
      } else if (action === "best-temp") {
        fitBestTemperature();
      } else if (action === "reset-compare") {
        compare.temperature = 1;
        compare.fitted = null;
        const input = $("[data-control='compare-temp']");
        if (input) input.value = "1";
        const out = $("[data-out='compare-temp']");
        if (out) out.textContent = "1.00";
        renderCompare();
      }
    });
  });

  /* compare preset group */
  const cGroup = $("[data-segmented='compare-preset']");
  if (cGroup) {
    syncSegmented(cGroup, "data-cpreset", compare.preset);
    cGroup.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-cpreset]");
      if (!btn) return;
      compare.preset = btn.dataset.cpreset;
      compare.fitted = null;
      compare.temperature = 1;
      const input = $("[data-control='compare-temp']");
      if (input) input.value = "1";
      const out = $("[data-out='compare-temp']");
      if (out) out.textContent = "1.00";
      syncSegmented(cGroup, "data-cpreset", compare.preset);
      renderCompare();
    });
  }

  readControls();
  recompute();
  renderCompare();
}

function resetPlayground() {
  state.preset = DEFAULT_PARAMS.preset;
  state.complexity = DEFAULT_PARAMS.complexity;
  state.context = DEFAULT_PARAMS.context;
  state.distractor = DEFAULT_PARAMS.distractor;
  state.loops = DEFAULT_PARAMS.loops;
  state.initial = DEFAULT_PARAMS.initial;
  state.readout = DEFAULT_PARAMS.readout;

  $$("[data-control]").forEach((input) => {
    const name = input.dataset.control;
    if (name === "compare-temp") return;
    if (name === "initial") {
      input.value = state.initial;
      return;
    }
    if (name in state) {
      input.value = String(state[name]);
      const out = $(`[data-out='${name}']`);
      if (out) out.textContent = formatControl(name, Number(input.value));
    }
  });

  const presetGroup = $("[data-segmented='preset']");
  if (presetGroup) syncSegmented(presetGroup, "data-preset", state.preset);

  recompute();
  if (el.live) el.live.textContent = "Playground reset to its default example.";
}

/* the playground lives inside a long page; if it is absent, skip quietly */
if ($("[data-playground]")) {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
}
