import { html, render } from '../core/dom.js';
export const journalView = { title: 'Logbuch', mount(el) { render(el, html`<header class="page-head"><h1>Logbuch</h1></header>`); } };
