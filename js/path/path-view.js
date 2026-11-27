import { html, render } from '../core/dom.js';
export const pathView = { title: 'Weg', mount(el) { render(el, html`<header class="page-head"><h1>Dein Weg</h1></header>`); } };
