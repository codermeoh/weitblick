/**
 * Oberflächen-Bausteine: Dialoge, Bestätigungen, Hinweise, Menüs.
 */
import { html, render, escapeHTML, prefersReducedMotion } from './dom.js';
import { icon } from './icons.js';

/* ------------------------------------------------------------------ */
/* Screenreader-Ansagen                                               */
/* ------------------------------------------------------------------ */
export function announce(message) {
  const el = document.getElementById('sr-announcer');
  if (!el) return;
  el.textContent = '';
  // Kurze Verzögerung, damit Screenreader die Änderung sicher bemerken
  setTimeout(() => { el.textContent = message; }, 60);
}

/* ------------------------------------------------------------------ */
/* Hinweise (Toasts)                                                  */
/* ------------------------------------------------------------------ */
export function toast(message, { action, onAction, duration = 4200 } = {}) {
  const region = document.getElementById('toast-region');
  if (!region) return;
  const el = document.createElement('div');
  el.className = 'toast';
  render(el, html`<span class="toast-msg">${message}</span>${action ? html`<button type="button">${action}</button>` : ''}`);
  region.append(el);

  let timer;
  const dismiss = () => {
    clearTimeout(timer);
    if (!el.isConnected) return;
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), prefersReducedMotion() ? 0 : 420);
  };
  if (action) {
    el.querySelector('button').addEventListener('click', () => { onAction?.(); dismiss(); });
  }
  timer = setTimeout(dismiss, duration);
  return dismiss;
}

/* ------------------------------------------------------------------ */
/* Dialog als Sheet (Handy: von unten, Desktop: mittig)               */
/* ------------------------------------------------------------------ */
let sheetCounter = 0;

export function openSheet({ title, body, foot, onMount, onClose, className = '' }) {
  const opener = document.activeElement;
  const id = `sheet-title-${++sheetCounter}`;
  const dialog = document.createElement('dialog');
  dialog.className = `sheet ${className}`;
  dialog.setAttribute('aria-labelledby', id);
  render(dialog, html`
    <div class="sheet-head">
      <h2 id="${id}">${title}</h2>
      <button type="button" class="icon-btn" data-close aria-label="Schließen">${icon('x')}</button>
    </div>
    <div class="sheet-body">${body}</div>
    ${foot ? html`<div class="sheet-foot">${foot}</div>` : ''}
  `);
  document.body.append(dialog);

  let closed = false;
  const close = (result) => {
    if (closed) return;
    closed = true;
    dialog.classList.add('is-closing');
    const finish = () => {
      try { dialog.close(); } catch { /* schon zu */ }
      dialog.remove();
      onClose?.(result);
      if (opener && opener.isConnected && typeof opener.focus === 'function') opener.focus({ preventScroll: true });
    };
    if (prefersReducedMotion()) finish();
    else setTimeout(finish, 300);
  };

  dialog.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) close();               // Klick auf den Hintergrund
    if (event.target.closest('[data-close]')) close();
  });

  dialog.showModal();
  // Erstes Eingabefeld fokussieren (sonst den Dialog selbst)
  const first = dialog.querySelector('[autofocus], .sheet-body input:not([type=hidden]), .sheet-body textarea, .sheet-body select');
  if (first && window.matchMedia('(min-width: 680px)').matches) first.focus();

  onMount?.(dialog, close);
  return { dialog, close };
}

/* ------------------------------------------------------------------ */
/* Bestätigung                                                        */
/* ------------------------------------------------------------------ */
export function confirmDialog(message, { title = 'Bist du sicher?', confirmLabel = 'Ja', cancelLabel = 'Abbrechen', danger = false } = {}) {
  return new Promise((resolve) => {
    let answer = false;
    openSheet({
      title,
      className: 'sheet-confirm',
      body: html`<p class="soft">${message}</p>`,
      foot: html`
        <button type="button" class="btn btn-ghost" data-close>${cancelLabel}</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm>${confirmLabel}</button>`,
      onMount(dialog, close) {
        const btn = dialog.querySelector('[data-confirm]');
        btn.addEventListener('click', () => { answer = true; close(); });
        btn.focus();
      },
      onClose() { resolve(answer); },
    });
  });
}

/* ------------------------------------------------------------------ */
/* Kontextmenü                                                        */
/* ------------------------------------------------------------------ */
let openMenuCleanup = null;

export function openMenu(anchor, items) {
  openMenuCleanup?.();
  const menu = document.createElement('div');
  menu.className = 'menu';
  menu.setAttribute('role', 'menu');
  render(menu, html`${items.map((item, i) => html`
    <button type="button" role="menuitem" data-index="${i}" class="${item.danger ? 'is-danger' : ''}">
      ${item.icon ? icon(item.icon) : ''}<span>${item.label}</span>
    </button>`)}`);
  document.body.append(menu);

  // Positionieren (unter dem Auslöser, im sichtbaren Bereich)
  const rect = anchor.getBoundingClientRect();
  const mw = menu.offsetWidth;
  const mh = menu.offsetHeight;
  let left = rect.right - mw + window.scrollX;
  left = Math.max(8 + window.scrollX, Math.min(left, window.scrollX + window.innerWidth - mw - 8));
  let top = rect.bottom + 6 + window.scrollY;
  if (rect.bottom + mh + 12 > window.innerHeight) top = rect.top - mh - 6 + window.scrollY;
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
  anchor.setAttribute('aria-expanded', 'true');

  const buttons = [...menu.querySelectorAll('button')];
  buttons[0]?.focus();

  const cleanup = () => {
    menu.remove();
    anchor.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onOutside, true);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', cleanup);
    openMenuCleanup = null;
  };
  const onOutside = (event) => { if (!menu.contains(event.target) && event.target !== anchor && !anchor.contains(event.target)) cleanup(); };
  const onKey = (event) => {
    const idx = buttons.indexOf(document.activeElement);
    if (event.key === 'Escape') { event.preventDefault(); cleanup(); anchor.focus(); }
    else if (event.key === 'ArrowDown') { event.preventDefault(); buttons[(idx + 1) % buttons.length].focus(); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); buttons[(idx - 1 + buttons.length) % buttons.length].focus(); }
    else if (event.key === 'Tab') cleanup();
  };
  menu.addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-index]');
    if (!btn) return;
    const item = items[Number(btn.dataset.index)];
    cleanup();
    anchor.focus({ preventScroll: true });
    item.action?.();
  });
  setTimeout(() => {
    document.addEventListener('pointerdown', onOutside, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', cleanup);
  }, 0);
  openMenuCleanup = cleanup;
}

/* ------------------------------------------------------------------ */
/* Kleine aufsteigende XP-Zahl                                        */
/* ------------------------------------------------------------------ */
export function floatXP(amount, anchor) {
  if (!amount) return;
  const el = document.createElement('div');
  el.className = 'xp-float';
  el.setAttribute('aria-hidden', 'true');
  el.textContent = `${amount > 0 ? '+' : '−'}${Math.abs(amount)} XP`;
  let x = window.innerWidth / 2;
  let y = window.innerHeight / 2;
  if (anchor) {
    const r = anchor.getBoundingClientRect();
    x = r.left + r.width / 2;
    y = r.top - 4;
  }
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  if (amount < 0) el.style.color = 'var(--ink-faint)';
  document.body.append(el);
  setTimeout(() => el.remove(), 1900);
}

export { escapeHTML };
