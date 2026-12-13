/* main.js — page-level behaviour that is not the playground.
 *
 * Renders the lists from data/content.js, keeps the section rail in sync with
 * the reading position, and does the small header/scroll chores. The playground
 * is imported for its side effect: it mounts itself where its markup exists.
 */

import { agenda, lastUpdated, method, notes } from "../data/content.js";
import "./playground.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

/* ——— small DOM builders ————————————————————————————————— */

function elem(tag, className, textContent) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (textContent != null) node.textContent = textContent;
  return node;
}

/* ——— S6: method pipeline ——————————————————————————————— */
function renderMethod() {
  const host = $("[data-list='method']");
  if (!host) return;
  host.textContent = "";
  method.forEach((step, i) => {
    const item = elem("div", "step");
    item.append(elem("span", "step-num", String(i + 1).padStart(2, "0")));
    item.append(elem("p", "step-name", step.name));
    item.append(elem("p", "step-text", step.text));
    host.append(item);
  });
}

/* ——— S7: agenda ——————————————————————————————————————— */
function renderAgenda() {
  const host = $("[data-list='agenda']");
  if (!host) return;
  host.textContent = "";
  agenda.forEach((entry, i) => {
    const item = elem("div", "agenda-item");
    item.append(elem("span", "agenda-num", String(i + 1).padStart(2, "0")));

    const body = elem("div");
    const q = elem("h3", "agenda-q", entry.question);
    const p = elem("p", "agenda-body", entry.body);
    body.append(q, p);

    if (Array.isArray(entry.tags) && entry.tags.length) {
      const tags = elem("p", "agenda-tags");
      entry.tags.forEach((tag) => tags.append(elem("span", null, tag)));
      body.append(tags);
    }
    item.append(body);
    host.append(item);
  });
}

/* ——— S9: notes ——————————————————————————————————————— */
function renderNotes() {
  const host = $("[data-list='notes']");
  const empty = $("[data-notes-empty]");
  if (!host) return;
  host.textContent = "";

  if (!notes.length) {
    if (empty) empty.hidden = false;
    return;
  }
  if (empty) empty.hidden = true;

  notes.forEach((note) => {
    const item = elem("div", "note-item");
    item.append(elem("span", "note-date", note.date));
    const body = elem("div");
    body.append(elem("p", "note-title", note.title));
    if (note.summary) body.append(elem("p", "note-sum", note.summary));
    item.append(body);
    host.append(item);
  });
}

/* ——— last updated ————————————————————————————————————— */
function renderUpdated() {
  if (!lastUpdated) return;
  const host = $("[data-last-updated]");
  if (!host) return;
  host.textContent = lastUpdated;
  host.classList.remove("editable");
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

  /* the section occupying the upper half of the viewport wins */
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
    /* move focus for keyboard users without adding a visible outline jump */
    target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  });
}

/* ——— boot ————————————————————————————————————————————— */
function boot() {
  renderMethod();
  renderAgenda();
  renderNotes();
  renderUpdated();
  initHeader();
  initRail();
  initSmoothScroll();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
