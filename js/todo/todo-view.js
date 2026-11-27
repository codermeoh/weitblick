import { html, render } from '../core/dom.js';
export const todoView = { title: 'Aufgaben', mount(el) { render(el, html`<header class="page-head"><h1>Aufgaben</h1></header>`); } };
