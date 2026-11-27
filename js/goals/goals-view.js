import { html, render } from '../core/dom.js';
export const goalsView = { title: 'Ziele', mount(el) { render(el, html`<header class="page-head"><h1>Ziele</h1></header>`); } };
export const goalDetailView = { title: 'Ziel', mount(el) { render(el, html`<header class="page-head"><h1>Ziel</h1></header>`); } };
