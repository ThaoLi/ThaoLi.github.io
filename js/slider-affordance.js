/* Presentation only: read native values; never set parameters or dispatch events. */
(() => {
  'use strict';
  const key = Symbol.for('thaoli.slider-affordance');
  if (window[key]) return;
  window[key] = true;
  const workspace = document.getElementById('mini-workspace');
  if (!workspace) return;
  const inputs = ['pg-confidence', 'pg-loops', 'pg-eta'].map(id => document.getElementById(id)).filter(Boolean);
  function refresh() {
    for (const input of inputs) {
      const min = Number(input.min), max = Number(input.max), value = input.valueAsNumber;
      const fraction = Number.isFinite(value) && max > min ? Math.max(0, Math.min(1, (value - min) / (max - min))) : 0;
      const wrapper = input.closest('.primary-range');
      wrapper.style.setProperty('--slider-percent', `${fraction * 100}%`);
      wrapper.style.setProperty('--slider-offset', `${22 * fraction}px`);
      if (input.id === 'pg-loops' && max > min) {
        const training = Math.max(0, Math.min(1, (5 - min) / (max - min)));
        const control = wrapper.closest('.compact-control');
        control.style.setProperty('--training-percent', `${100 * training}%`);
        control.style.setProperty('--training-offset', `${11 - 22 * training}px`);
      }
    }
  }
  refresh();
  for (const type of ['input', 'change']) workspace.addEventListener(type, event => {
    if (inputs.includes(event.target)) refresh();
  });
  // The existing sync() updates outputs/disabled state after Reset, entry and other controls.
  const toolbar = workspace.querySelector('.lab-toolbar');
  if (toolbar) new MutationObserver(refresh).observe(toolbar, {
    childList: true, characterData: true, subtree: true,
    attributes: true, attributeFilter: ['disabled', 'aria-pressed'],
  });
  const pointers = new Map();
  const adjustKeys = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']);
  function mark(input, active) { input.closest('.primary-range').classList.toggle('is-adjusting', active); }
  workspace.addEventListener('pointerdown', event => {
    if (!event.isTrusted || !inputs.includes(event.target) || event.target.disabled) return;
    pointers.set(event.pointerId, event.target);
    mark(event.target, true);
  }, { capture: true, passive: true });
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, event => {
    const input = pointers.get(event.pointerId);
    if (input) { mark(input, false); pointers.delete(event.pointerId); }
  }, { capture: true, passive: true });
  workspace.addEventListener('keydown', event => {
    if (event.isTrusted && inputs.includes(event.target) && adjustKeys.has(event.key)) mark(event.target, true);
  }, true);
  for (const type of ['keyup', 'focusout']) workspace.addEventListener(type, event => {
    if (inputs.includes(event.target)) mark(event.target, false);
  }, true);

  const loops = document.getElementById('pg-loops');
  const wrapper = loops?.closest('.primary-range');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (!wrapper || !('IntersectionObserver' in window) || motion.matches) return;
  let shown = false, interacted = false, cueTimer, startTimer;
  const userEvents = ['pointerdown', 'keydown', 'input', 'change', 'click'];
  function stopCue() {
    wrapper.classList.remove('is-cued');
    clearTimeout(cueTimer);
    clearTimeout(startTimer);
    startTimer = undefined;
  }
  function disconnect() {
    observer.disconnect();
    loading.disconnect();
    document.removeEventListener('visibilitychange', maybeStart);
  }
  function onUser(event) {
    const control = event.target.closest('input, select, button, summary, [role="button"], [role="slider"], [tabindex]');
    if (!event.isTrusted || !control || !workspace.contains(control)) return;
    interacted = true;
    stopCue();
    disconnect();
    userEvents.forEach(type => workspace.removeEventListener(type, onUser, true));
  }
  function canStart() {
    if (shown || interacted || motion.matches || document.visibilityState !== 'visible') return false;
    if (!window.miniLoopReady || workspace.getAttribute('aria-busy') !== 'false') return false;
    const r = loops.closest('.compact-control').getBoundingClientRect();
    const visible = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(0, r.top));
    return !!r.height && visible / r.height >= .85;
  }
  function maybeStart() {
    if (!canStart()) { clearTimeout(startTimer); startTimer = undefined; return; }
    if (startTimer !== undefined) return;
    startTimer = setTimeout(() => {
      startTimer = undefined;
      if (!canStart()) return;
      const fraction = Number.parseFloat(wrapper.style.getPropertyValue('--slider-percent')) / 100;
      const remaining = Math.max(0, (loops.getBoundingClientRect().width - 22) * (1 - fraction));
      if (remaining < 1) return;
      wrapper.style.setProperty('--cue-distance', `${Math.min(64, remaining / 2)}px`);
      shown = true;
      wrapper.classList.add('is-cued');
      cueTimer = setTimeout(stopCue, 3000);
      disconnect();
    }, 400);
  }
  const observer = new IntersectionObserver(maybeStart, { threshold: [0, .5, .85, 1] });
  const loading = new MutationObserver(maybeStart);
  observer.observe(loops.closest('.compact-control'));
  loading.observe(workspace, { attributes: true, attributeFilter: ['aria-busy'] });
  document.addEventListener('visibilitychange', maybeStart);
  userEvents.forEach(type => workspace.addEventListener(type, onUser, { capture: true, passive: true }));
})();
