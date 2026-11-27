/**
 * DOM-Hilfen: sichere HTML-Vorlagen (alle Werte werden automatisch maskiert),
 * Ereignis-Delegation und kleine Werkzeuge.
 */

class SafeHTML {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function escapeHTML(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
}

/** Markiert vertrauenswürdiges HTML (z. B. eigene SVG-Icons). */
export const raw = (value) => new SafeHTML(String(value));

function renderValue(value) {
  if (value == null) return '';
  // Wahrheitswerte als Text (wichtig für aria-pressed="true"/"false")
  if (typeof value === 'boolean') return String(value);
  if (value instanceof SafeHTML) return value.value;
  if (Array.isArray(value)) return value.map(renderValue).join('');
  return escapeHTML(value);
}

/** Vorlagen-Tag: html`<p>${userText}</p>` – Werte werden maskiert. */
export function html(strings, ...values) {
  let out = '';
  strings.forEach((part, i) => {
    out += part;
    if (i < values.length) out += renderValue(values[i]);
  });
  return new SafeHTML(out);
}

/** Schreibt eine Vorlage in ein Element. */
export function render(el, template) {
  el.innerHTML = template instanceof SafeHTML ? template.value : escapeHTML(template ?? '');
}

/** Erzeugt ein Element aus einer Vorlage. */
export function fragment(template) {
  const tpl = document.createElement('template');
  tpl.innerHTML = template instanceof SafeHTML ? template.value : escapeHTML(template);
  return tpl.content;
}

export const qs = (sel, root = document) => root.querySelector(sel);
export const qsa = (sel, root = document) => [...root.querySelectorAll(sel)];

/**
 * Ereignis-Delegation über data-action Attribute.
 * handlers = { 'toggle-task': (el, event) => … }
 */
export function delegate(root, type, handlers) {
  const listener = (event) => {
    const target = event.target.closest('[data-action]');
    if (!target || !root.contains(target)) return;
    const handler = handlers[target.dataset.action];
    if (handler) handler(target, event);
  };
  root.addEventListener(type, listener);
  return () => root.removeEventListener(type, listener);
}

/** Eindeutige ID */
export function uid(prefix = '') {
  const rand = (crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
  return prefix + rand.replace(/-/g, '').slice(0, 16);
}

/** Zahl deutsch formatieren */
export function formatNumber(value, maxDigits = 2) {
  return new Intl.NumberFormat('de-DE', { maximumFractionDigits: maxDigits }).format(value);
}

/** Zahl aus deutscher oder englischer Schreibweise lesen (1.234,5 / 1234.5) */
export function parseNumber(text) {
  if (typeof text === 'number') return text;
  let s = String(text).trim().replace(/\s|€|%/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return Number(s);
}

/** Pluralisierung: plural(3, 'Tag', 'Tage') → '3 Tage' */
export function plural(n, one, many) {
  return `${formatNumber(n)} ${n === 1 ? one : many}`;
}

export function prefersReducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
      || document.documentElement.dataset.motion === 'reduced';
  } catch { return false; }
}

/** Seeded Zufall (mulberry32) – gleiche Saat ergibt gleiche Landschaft. */
export function seededRandom(seed) {
  let a = typeof seed === 'number' ? seed : hashString(String(seed));
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }
