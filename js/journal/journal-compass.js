/**
 * Logbuch: Kompass – markierte Erkenntnisse als persönliche Leitprinzipien.
 */
import { html, render, delegate } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast } from '../core/ui.js';
import { formatDE } from '../core/dates.js';
import { favorites, toggleFavorite } from './journal-store.js';
import { openEntrySheet } from './journal-common.js';

export function mountCompass(el) {
  const draw = () => {
    const list = favorites();
    render(el, html`
      <header class="page-head compass-head">
        <p class="eyebrow">Logbuch</p>
        <h1>Kompass</h1>
        <p>Deine Leitprinzipien. Sätze, die du dir selbst geschrieben hast und nicht vergessen willst.</p>
      </header>

      ${list.length ? html`
        <ol class="compass-list" role="list">
          ${list.map((e, i) => html`
            <li class="compass-item">
              <figure>
                <span class="compass-num" aria-hidden="true">${toRoman(list.length - i)}</span>
                <blockquote class="compass-quote"><p>${e.text}</p></blockquote>
                <figcaption class="compass-meta">
                  <button type="button" class="link-btn" data-action="open-entry" data-date="${e.date}">${formatDE(e.date)}</button>
                  ${e.tags.map((t) => html`<span class="tag">${t}</span>`)}
                  <button type="button" class="icon-btn compass-remove" data-action="unfav" data-date="${e.date}" aria-label="Aus dem Kompass entfernen" title="Aus dem Kompass entfernen">${icon('x')}</button>
                </figcaption>
              </figure>
            </li>`)}
        </ol>` : html`
        <div class="card compass-empty">
          <span class="compass-rose" aria-hidden="true">${icon('compass', { size: 64 })}</span>
          <p class="serif">Noch keine Kompass-Sätze.</p>
          <p class="soft">Wenn dir eine Erkenntnis besonders wichtig ist, markiere sie beim Schreiben oder Lesen mit „Als Kompass merken". Sie erscheint dann hier als dein Leitprinzip.</p>
          <a class="btn btn-primary" href="#/logbuch/schreiben">${icon('feather')}Zum Schreiben</a>
        </div>`}
    `);
  };

  const off = delegate(el, 'click', {
    'open-entry'(btn) { openEntrySheet(btn.dataset.date, { onChange: draw }); },
    unfav(btn) {
      toggleFavorite(btn.dataset.date);
      draw();
      toast('Aus dem Kompass entfernt.', { action: 'Rückgängig', onAction: () => { toggleFavorite(btn.dataset.date); draw(); } });
    },
  });
  draw();
  return off;
}

export function toRoman(n) {
  const map = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [v, s] of map) { while (n >= v) { out += s; n -= v; } }
  return out;
}
