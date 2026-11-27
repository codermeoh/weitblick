/**
 * Erfahrung (XP) und Stufen.
 * Wird in Meilenstein 5 vollständig ausgebaut.
 */
import { html, render, prefersReducedMotion } from '../core/dom.js';

/** Wie viel Erfahrung eine Handlung bringt. */
export const XP_RULES = {
  task: 10,
  journal: 20,
  goalEntry: 5,
  milestone: 40,
  goalDone: 120,
  weeklyReview: 30,
};

/**
 * Ruhiger Vollbild-Moment (Stufenaufstieg, Gipfel erreicht).
 * Schließt per Klick, Escape oder nach einigen Sekunden.
 */
export function celebrate({ eyebrow, title, text, roman, xp }) {
  document.querySelector('.levelup')?.remove();
  const el = document.createElement('div');
  el.className = 'levelup';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', `${eyebrow}: ${title}`);
  render(el, html`
    <div>
      <p class="eyebrow">${eyebrow}</p>
      ${roman ? html`<div class="roman" aria-hidden="true">${roman}</div>` : ''}
      <h2>${title}</h2>
      ${text ? html`<p>${text}</p>` : ''}
      ${xp ? html`<p class="levelup-xp">+${xp} XP</p>` : ''}
      <button type="button" class="btn btn-soft levelup-close">Weiter</button>
    </div>`);
  document.body.append(el);
  const opener = document.activeElement;
  el.querySelector('.levelup-close').focus({ preventScroll: true });

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    el.classList.add('is-leaving');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => { el.remove(); opener?.focus?.({ preventScroll: true }); }, prefersReducedMotion() ? 0 : 1100);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  el.addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  setTimeout(close, 7000);
}

export function initXP() {}
