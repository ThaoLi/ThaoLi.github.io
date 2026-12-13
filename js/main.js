/* main.js — page behaviour that is not the playground.
 *
 * Renders the agenda column, keeps the section rail in sync with the reading
 * position, and handles the header and in-page scrolling. The playground is
 * mounted explicitly so a missing host degrades to static prose.
 */

import { agenda, identity } from "../data/content.js";
import { initPlayground } from "./playground.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function elem(tag, className, textContent) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (textContent != null) node.textContent = textContent;
  return node;
}

/* ——— research agenda ————————————————————————————————— */

function renderAgenda() {
  const host = $("[data-list='agenda']");
  if (!host) return;
  host.textContent = "";
  agenda.forEach((entry, i) => {
    const item = elem("div", "agenda-item");
    item.append(elem("span", "agenda-num", String(i + 1).padStart(2, "0")));

    const body = elem("div", "agenda-text");
    body.append(elem("h3", "agenda-q", entry.question));
    body.append(elem("p", "agenda-body", entry.body));
    item.append(body);
    host.append(item);
  });
}

/* ——— header: hairline once the page is scrolled ————————— */

function initHeader() {
  const header = $(".site-header");
  if (!header) return;
  let ticking = false;
  const update = () => {
    header.classList.toggle("is-stuck", window.scrollY > 8);
    ticking = false;
  };
  update();
  window.addEventListener(
    "scroll",
    () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    },
    { passive: true }
  );
}

/* ——— rail: which section is being read ————————————————— */

function initRail() {
  const links = $$(".rail a");
  if (!links.length) return;

  const byId = new Map();
  links.forEach((link) => {
    const id = link.getAttribute("href").slice(1);
    byId.set(id, link);
  });

  const sections = Array.from(byId.keys())
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  if (!sections.length || !("IntersectionObserver" in window)) return;

  let current = null;
  const setCurrent = (id) => {
    if (id === current) return;
    current = id;
    links.forEach((link) => link.classList.toggle("is-current", link === byId.get(id)));
  };

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
      if (visible.length) setCurrent(visible[0].target.id);
    },
    { rootMargin: "-12% 0px -55% 0px", threshold: [0, 0.15, 0.4, 0.75] }
  );

  sections.forEach((section) => observer.observe(section));
}

/* ——— in-page links: smooth unless the reader asked otherwise ——— */

function initSmoothScroll() {
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href^='#']");
    if (!link) return;
    const id = link.getAttribute("href").slice(1);
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;

    event.preventDefault();
    target.scrollIntoView({
      behavior: reduceMotion.matches ? "auto" : "smooth",
      block: "start"
    });
    history.replaceState(null, "", `#${id}`);
    target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  });
}

function renderIdentity() {
  document.title = `${identity.name || 'Research'} — Research`;
  $$('[data-identity]').forEach(node => {
    const key = node.dataset.identity, value = identity[key];
    node.hidden = !value;
    if (!value) return;
    if (key === 'portrait') { node.src = value; node.alt = `Portrait of ${identity.name}`; }
    else if (key === 'github') { node.href = value; node.textContent = `GitHub · ${identity.name}`; }
    else if (key === 'email') { node.href = `mailto:${value}`; node.textContent = value; }
    else node.textContent = value;
  });
}
function boot() {
  renderIdentity();
  renderAgenda();
  initHeader();
  initRail();
  initSmoothScroll();
  try {
    window.recurrentLab = initPlayground();
  } catch (error) {
    /* The playground is an enhancement. If it cannot mount, the surrounding
     * prose still has to read correctly, so the failure stays in the console. */
    console.error("Playground failed to initialise.", error);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
