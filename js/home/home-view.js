/** Platzhalter-Ansicht (Meilenstein 1) */
import { html, render } from '../core/dom.js';
export const homeView = {
  title: 'Heute',
  mount(el) { render(el, html`<header class="page-head"><p class="eyebrow">Weitblick</p><h1>Guten Tag</h1><p>Hier entsteht dein ruhiger Startplatz.</p></header>`); },
};
