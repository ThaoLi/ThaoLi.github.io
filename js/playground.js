/* playground.js — controls and orchestration.
 *
 * One run is computed per change, and every panel draws from that single trace.
 * No panel receives a value the others did not: the bars, the network, the
 * output list and the trajectory all read run.initial and run.loops[t].
 *
 * The controls map one-to-one onto the quantities the block actually uses:
 *   steps       seeds the relation budget h[4]
 *   confidence  sets the leading candidate's initial logit
 *   loops       how many times the block is applied
 *   η           the multiplier on each applied displacement
 */

import { compute, DEFAULTS, LIMITS, CANDIDATES, solveTask } from "./demo-engine.js";
import {
  mountTask,
  mountInitial,
  mountNetwork,
  mountOutput,
  mountTrajectory,
  describeFocus,
  TOKEN
} from "./visualizations.js";

const q = (selector, root) => (root || document).querySelector(selector);

function state() {
  return {
    steps: DEFAULTS.steps,
    confidence: DEFAULTS.confidence,
    loops: DEFAULTS.loops,
    eta: 1,
    etas: new Array(LIMITS.loops.max).fill(1),
    focus: -1
  };
}

export function initPlayground() {
  const root = q("#playground");
  if (!root) return;

  const hosts = {
    task: q("#pg-task"),
    initial: q("#pg-initial"),
    network: q("#pg-network"),
    output: q("#pg-output"),
    traj: q("#pg-traj"),
    focus: q("#pg-focus")
  };
  if (!hosts.task || !hosts.network || !hosts.output || !hosts.traj) return;

  const input = {
    confidence: q("#pg-confidence"),
    loops: q("#pg-loops"),
    eta: q("#pg-eta"),
    rows: q("#pg-eta-rows"),
    reset: q("#pg-reset"),
    advanced: q("#pg-advanced")
  };

  const out = {
    confidence: q("#pg-confidence-out"),
    loops: q("#pg-loops-out"),
    eta: q("#pg-eta-out"),
    steps: q("#pg-steps-out"),
    verdict: q("#pg-verdict")
  };

  const s = state();
  let lastRun = null;

  const task = mountTask(hosts.task);
  const initial = hosts.initial ? mountInitial(hosts.initial) : null;
  const network = mountNetwork(hosts.network);
  const output = mountOutput(hosts.output);
  const trajectories = mountTrajectory(hosts.traj, {
    onFocus(index) {
      s.focus = index;
      render();
    }
  });

  /* ——— per-loop rows ——————————————————————————————————— */

  function buildRows() {
    if (!input.rows) return;
    input.rows.textContent = "";
    for (let t = 0; t < s.loops; t += 1) {
      const row = document.createElement("div");
      row.className = "eta-row";

      const label = document.createElement("label");
      label.className = "eta-row-label";
      label.setAttribute("for", `pg-eta-${t}`);
      label.textContent = `Loop ${t + 1}`;

      const slider = document.createElement("input");
      slider.type = "range";
      slider.id = `pg-eta-${t}`;
      slider.min = String(LIMITS.eta.min);
      slider.max = String(LIMITS.eta.max);
      slider.step = String(LIMITS.eta.step);
      slider.value = String(s.etas[t]);
      const value = document.createElement("output");
      value.className = "eta-row-out";
      value.setAttribute("for", `pg-eta-${t}`);
      value.textContent = `${s.etas[t].toFixed(2)}×`;

      /* One listener: state, label, override mark, redraw. The multiplier is
       * read before rendering, so every state after this loop sees it. */
      slider.addEventListener("input", () => {
        s.etas[t] = Number(slider.value);
        value.textContent = `${s.etas[t].toFixed(2)}×`;
        row.classList.toggle("is-override", Math.abs(s.etas[t] - s.eta) > 1e-9);
        s.focus = -1;
        render();
      });

      const local = document.createElement("button");
      local.type = "button";
      local.className = "eta-row-reset";
      local.textContent = "×" + s.eta.toFixed(2);
      local.title = `Match the global multiplier (${s.eta.toFixed(2)}×)`;
      local.addEventListener("click", () => {
        s.etas[t] = s.eta;
        slider.value = String(s.eta);
        value.textContent = `${s.eta.toFixed(2)}×`;
        row.classList.remove("is-override");
        s.focus = -1;
        render();
      });

      row.classList.toggle("is-override", Math.abs(s.etas[t] - s.eta) > 1e-9);
      row.append(label, slider, value, local);
      input.rows.appendChild(row);
    }
  }

  function applyGlobalEta(value) {
    s.eta = value;
    for (let t = 0; t < s.etas.length; t += 1) s.etas[t] = value;
    if (out.eta) out.eta.textContent = `${value.toFixed(2)}×`;
    buildRows();
  }

  /* ——— steps: integer buttons ——————————————————————————— */

  function setSteps(value) {
    s.steps = value;
    root.querySelectorAll("[data-steps]").forEach((button) => {
      const on = Number(button.dataset.steps) === value;
      button.setAttribute("aria-pressed", String(on));
    });
    if (out.steps) {
      const solved = solveTask(value);
      out.steps.textContent = `Answer: ${solved.targetId} · ${value} hop${value === 1 ? "" : "s"}`;
    }
  }

  root.querySelectorAll("[data-steps]").forEach((button) => {
    button.addEventListener("click", () => {
      setSteps(Number(button.dataset.steps));
      s.focus = -1;
      render();
    });
  });

  /* ——— bindings ——————————————————————————————————————— */

  if (input.confidence) {
    input.confidence.min = String(Math.round(LIMITS.confidence.min * 100));
    input.confidence.max = String(Math.round(LIMITS.confidence.max * 100));
    input.confidence.step = String(Math.round(LIMITS.confidence.step * 100));
    input.confidence.value = String(Math.round(s.confidence * 100));
    if (out.confidence) out.confidence.textContent = `${Math.round(s.confidence * 100)}%`;
    input.confidence.addEventListener("input", () => {
      s.confidence = Number(input.confidence.value) / 100;
      if (out.confidence) out.confidence.textContent = `${Math.round(s.confidence * 100)}%`;
      s.focus = -1;
      render();
    });
  }

  if (input.loops) {
    input.loops.min = String(LIMITS.loops.min);
    input.loops.max = String(LIMITS.loops.max);
    input.loops.step = "1";
    input.loops.value = String(s.loops);
    if (out.loops) out.loops.textContent = String(s.loops);
    input.loops.addEventListener("input", () => {
      s.loops = Number(input.loops.value);
      if (out.loops) out.loops.textContent = String(s.loops);
      buildRows();
      s.focus = -1;
      render();
    });
  }

  if (input.eta) {
    input.eta.min = String(LIMITS.eta.min);
    input.eta.max = String(LIMITS.eta.max);
    input.eta.step = String(LIMITS.eta.step);
    input.eta.value = String(s.eta);
    if (out.eta) out.eta.textContent = `${s.eta.toFixed(2)}×`;
    input.eta.addEventListener("input", () => {
      applyGlobalEta(Number(input.eta.value));
      s.focus = -1;
      render();
    });
  }

  if (input.reset) {
    input.reset.addEventListener("click", () => {
      const fresh = state();
      Object.assign(s, fresh);
      s.etas = fresh.etas.slice();
      if (input.confidence) {
        input.confidence.value = String(Math.round(s.confidence * 100));
        if (out.confidence) out.confidence.textContent = `${Math.round(s.confidence * 100)}%`;
      }
      if (input.loops) {
        input.loops.value = String(s.loops);
        if (out.loops) out.loops.textContent = String(s.loops);
      }
      if (input.eta) {
        input.eta.value = "1";
        if (out.eta) out.eta.textContent = "1.00×";
      }
      if (input.advanced) input.advanced.open = false;
      setSteps(s.steps);
      buildRows();
      render();
    });
  }

  /* ——— render ——————————————————————————————————————— */

  function render() {
    const run = compute({
      steps: s.steps,
      confidence: s.confidence,
      loops: s.loops,
      etas: s.etas.slice(0, s.loops)
    });
    lastRun = run;

    const focus = Math.min(s.focus, run.loops.length - 1);
    s.focus = focus;

    task.update(run);
    if (initial) initial.update(run);
    network.update(run, focus);
    output.update(run, focus);
    trajectories.update(run, focus);

    if (hosts.focus) hosts.focus.textContent = describeFocus(run, focus);

    if (out.verdict) {
      const token = CANDIDATES[run.final.index].id;
      out.verdict.textContent = run.final.correct
        ? `After ${run.params.loops} loop${run.params.loops === 1 ? "" : "s"}: ${token} \u00b7 the answer for this task.`
        : `After ${run.params.loops} loop${run.params.loops === 1 ? "" : "s"}: ${token} \u00b7 the answer for this task is ${
            run.task.targetId
          }.`;
    }
  }

  setSteps(s.steps);
  buildRows();
  render();

  return {
    recompute: render,
    get run() {
      return lastRun;
    }
  };
}

export { TOKEN };
