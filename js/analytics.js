/* Optional analytics only. Never writes MiniLoop state or changes event defaults. */
(() => {
  'use strict';
  const installed = Symbol.for('thaoli.analytics.installed');
  if (window[installed]) return;
  window[installed] = true;
  const bootstrap = document.currentScript;
  const CLOUD_SCRIPT = 'https://cloud.umami.is/script.js';
  const names = new Set([
    'demo_view', 'demo_interact', 'demo_control_change', 'demo_engaged',
    'findings_view', 'finding_01_view', 'finding_02_view', 'open_questions_view',
    'cv_open', 'cv_download', 'email_click', 'reference_click', 'research_sources_click',
  ]);
  const controls = new Set([
    'initial_confidence', 'initial_candidate', 'recurrent_depth', 'update_size',
    'start_node', 'graph_structure', 'requested_hops', 'entry_mode',
    'model_checkpoint', 'alternative_weights', 'per_loop_update_size',
    'counterfactual_enabled', 'counterfactual_hops', 'reset',
  ]);
  function permitted() {
    if (location.origin !== 'https://thaoli.github.io') return false;
    if ([navigator.doNotTrack, navigator.msDoNotTrack, window.doNotTrack]
      .some(value => [1, '1', 'yes'].includes(value))) return false;
    try { return !localStorage.getItem('umami.disabled'); }
    catch { return false; }
  }
  // Also covers automatic pageviews. Retain native metrics but remove URL details.
  window.siteAnalyticsBeforeSend = (type, payload) => {
    if (!permitted()) return false;
    const clean = { ...payload };
    try {
      if (clean.url) clean.url = new URL(clean.url, location.origin).pathname;
      if (clean.referrer) {
        const ref = new URL(clean.referrer, location.origin);
        clean.referrer = ref.origin === location.origin ? ref.pathname : ref.origin;
      }
    } catch { return false; }
    if (clean.name && !names.has(clean.name)) return false;
    if (clean.name === 'demo_control_change' && controls.has(clean.data?.control)) {
      clean.data = { control: clean.data.control };
    } else {
      delete clean.data;
    }
    return clean;
  };
  // No tracker download, observers or listeners in development or opted-out browsers.
  if (!permitted()) return;

  let pending = [], queueOpen = true, expiry;
  function callTracker(name, data) {
    try {
      const result = data ? window.umami.track(name, data) : window.umami.track(name);
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch { /* Analytics is best-effort, including blocked/offline requests. */ }
  }
  function emit(name, data) {
    if (!permitted() || !names.has(name)) return;
    if (typeof window.umami?.track === 'function') {
      callTracker(name, data);
    } else if (queueOpen && pending.length < 32) {
      pending.push([name, data]);
      if (!expiry) expiry = setTimeout(clearQueue, 10000);
    }
  }
  function clearQueue() {
    queueOpen = false;
    pending = [];
    clearTimeout(expiry);
  }
  function flushQueue() {
    const events = pending;
    clearQueue();
    if (permitted() && typeof window.umami?.track === 'function') {
      events.forEach(([name, data]) => callTracker(name, data));
    }
  }
  let tracker = document.querySelector(`script[src="${CLOUD_SCRIPT}"]`);
  if (!tracker) {
    tracker = document.createElement('script');
    tracker.src = CLOUD_SCRIPT;
    tracker.defer = true;
    tracker.async = true; // Dynamic loading never holds up DOMContentLoaded/model modules.
    for (const attribute of ['data-website-id', 'data-domains', 'data-exclude-search',
      'data-exclude-hash', 'data-do-not-track']) {
      tracker.setAttribute(attribute, bootstrap.getAttribute(attribute));
    }
    tracker.setAttribute('data-before-send', 'siteAnalyticsBeforeSend');
    tracker.addEventListener('load', flushQueue, { once: true });
    tracker.addEventListener('error', clearQueue, { once: true });
    document.head.append(tracker);
  } else if (typeof window.umami?.track === 'function') {
    flushQueue();
  } else {
    tracker.addEventListener('load', flushQueue, { once: true });
    tracker.addEventListener('error', clearQueue, { once: true });
  }

  const seen = new Set();
  function once(name) {
    if (seen.has(name)) return;
    seen.add(name);
    emit(name);
  }
  function watchViews() {
    if (!('IntersectionObserver' in window)) return;
    const targets = [
      ['demo_view', document.getElementById('mini-workspace')],
      ['findings_view', document.getElementById('findings')],
      ['finding_01_view', document.getElementById('f2-title')?.closest('article')],
      ['finding_02_view', document.getElementById('f3-title')?.closest('article')],
      ['open_questions_view', document.getElementById('agenda')],
    ].filter(([, element]) => element);
    const records = new Map(targets.map(([name, element]) => [element, {
      name, minimum: name === 'demo_view' ? 0.3 : 0.1, timer: null,
    }]));
    function visible(element, minimum) {
      if (document.visibilityState !== 'visible') return false;
      const r = element.getBoundingClientRect();
      const width = Math.max(0, Math.min(r.right, innerWidth) - Math.max(0, r.left));
      const height = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(0, r.top));
      return r.width > 0 && r.height > 0 && width * height / (r.width * r.height) >= minimum;
    }
    function update(element) {
      const record = records.get(element);
      if (!record || seen.has(record.name)) return;
      if (!visible(element, record.minimum)) {
        clearTimeout(record.timer);
        record.timer = null;
      } else if (!record.timer) {
        record.timer = setTimeout(() => {
          record.timer = null;
          if (!visible(element, record.minimum)) return;
          once(record.name);
          observer.unobserve(element);
          records.delete(element);
        }, 1000);
      }
    }
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => update(entry.target));
    }, { threshold: [0, 0.1, 0.3] });
    records.forEach((_, element) => observer.observe(element));
    document.addEventListener('visibilitychange', () => records.forEach((_, element) => update(element)));
  }

  // Snapshots exist only in memory for comparison. None of these values are sent.
  function parameter(element) {
    if (!element || !element.closest('#mini-workspace')) return null;
    let state;
    try { state = window.miniLoop?.state; } catch { return null; }
    if (!state) return null;
    let id = element.id;
    if (element.matches('.eta-row-reset')) id = element.closest('.eta-row')?.querySelector('input')?.id;
    let control, value;
    switch (id) {
      case 'pg-confidence': control = 'initial_confidence'; value = state.entry === 'intervened' ? state.confidence : null; break;
      case 'pg-initial-choice': control = 'initial_candidate'; value = state.entry === 'intervened' ? state.initial : null; break;
      case 'pg-loops': control = 'recurrent_depth'; value = state.loops; break;
      case 'pg-eta': control = 'update_size'; value = [state.eta, state.etas]; break;
      case 'pg-start': control = 'start_node'; value = state.start; break;
      case 'pg-relations': control = 'graph_structure'; value = state.graph; break;
      case 'pg-hops': control = 'requested_hops'; value = state.hops; break;
      case 'pg-entry': case 'pg-natural': control = 'entry_mode'; value = state.entry; break;
      case 'pg-model': control = 'model_checkpoint'; value = state.model; break;
      case 'pg-compare': control = 'counterfactual_enabled'; value = state.compare; break;
      case 'pg-hops2': control = 'counterfactual_hops'; value = state.compare ? state.hops2 : null; break;
      case 'pg-reset':
        control = 'reset';
        value = { ...state, initial: state.entry === 'intervened' ? state.initial : null,
          confidence: state.entry === 'intervened' ? state.confidence : null,
          alternatives: state.entry === 'intervened' ? state.alternatives : null,
          hops2: state.compare ? state.hops2 : null };
        break;
      default:
        if (/^pg-edge-[0-3]$/.test(id)) { control = 'graph_structure'; value = state.graph; }
        else if (/^pg-alt-[0-2]$/.test(id)) {
          control = 'alternative_weights'; value = state.entry === 'intervened' ? state.alternatives : null;
        } else if (/^pg-eta-\d+$/.test(id)) {
          const index = Number(id.slice(7));
          control = 'per_loop_update_size'; value = index < state.loops ? state.etas[index] : null;
        }
    }
    return control && value !== null && value !== undefined ? { control, value: JSON.stringify(value) } : null;
  }
  let adjustments = 0;
  function changed(element, before) {
    const after = parameter(element);
    if (!before || !after || before.control !== after.control || before.value === after.value) return;
    if (!permitted()) return;
    once('demo_interact');
    emit('demo_control_change', { control: after.control });
    adjustments++;
    if (adjustments >= 3) once('demo_engaged');
  }
  // A task (not a microtask) lets all native event listeners finish updating state.
  const gestures = new Map();
  const adjustmentKeys = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']);
  const range = event => event.target instanceof HTMLInputElement && event.target.type === 'range'
    && event.target.closest('#mini-workspace') ? event.target : null;
  function start(element, kind, pointerId) {
    if (!gestures.has(element)) gestures.set(element, { before: parameter(element), kind, pointerId });
  }
  function finish(element) {
    const gesture = gestures.get(element);
    if (!gesture) return;
    gestures.delete(element);
    setTimeout(() => changed(element, gesture.before), 0);
  }
  document.addEventListener('pointerdown', event => {
    const element = range(event);
    if (event.isTrusted && element && !element.disabled) start(element, 'pointer', event.pointerId);
  }, { capture: true, passive: true });
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, event => {
    if (!event.isTrusted) return;
    gestures.forEach((gesture, element) => {
      if (gesture.kind === 'pointer' && gesture.pointerId === event.pointerId) finish(element);
    });
  }, { capture: true, passive: true });
  document.addEventListener('keydown', event => {
    const element = range(event);
    if (event.isTrusted && element && adjustmentKeys.has(event.key)) start(element, 'keyboard');
  }, true);
  document.addEventListener('keyup', event => {
    const element = range(event);
    if (event.isTrusted && element && adjustmentKeys.has(event.key)) finish(element);
  }, true);
  document.addEventListener('input', event => {
    const element = range(event);
    if (event.isTrusted && element) start(element, 'input');
  }, true);
  document.addEventListener('focusout', event => {
    const element = range(event);
    if (event.isTrusted && element) finish(element);
  }, true);
  document.addEventListener('change', event => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    const element = event.target;
    const gesture = gestures.get(element);
    if (gesture) {
      if (gesture.kind === 'input') finish(element);
      return; // Pointer/key gestures commit at release rather than every change.
    }
    const before = parameter(element);
    if (before) setTimeout(() => changed(element, before), 0);
  }, true);
  document.addEventListener('click', event => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    const button = event.target.closest('#pg-natural, #pg-reset, .eta-row-reset');
    if (!button || button.disabled) return;
    const before = parameter(button);
    if (before) setTimeout(() => changed(button, before), 0);
  }, true);

  function linkClick(event) {
    if (!event.isTrusted || ![0, 1].includes(event.button) || !(event.target instanceof Element)) return;
    if (event.type === 'click' && event.button !== 0) return;
    if (event.type === 'auxclick' && event.button !== 1) return;
    const link = event.target.closest('a');
    if (!link) return;
    if (link.matches('.intro-cv a')) emit(link.hasAttribute('download') ? 'cv_download' : 'cv_open');
    else if (link.matches('#about a[href^="mailto:"]')) emit('email_click');
    else if (link.matches('.cw-reference-list a[href^="https:"]')) emit('reference_click');
    else if (link.matches('.research-sources a')) emit('research_sources_click');
  }
  document.addEventListener('click', linkClick, { capture: true, passive: true });
  document.addEventListener('auxclick', linkClick, { capture: true, passive: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchViews, { once: true });
  else watchViews();
})();
