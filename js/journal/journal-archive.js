/**
 * Logbuch: durchsuchbares Archiv mit Filtern (Text, Tags, Zeitraum, Stimmung, Kompass).
 */
import { html, render, qs, delegate, plural } from '../core/dom.js';
import { icon, moodIcon, MOOD_LABELS } from '../core/icons.js';
import { todayISO, addDays, isISODate, formatDE } from '../core/dates.js';
import { searchEntries, allTags, allEntries } from './journal-store.js';
import { entryCard, openEntrySheet, MOODS } from './journal-common.js';

// Filter bleiben während der Sitzung erhalten
const filter = { q: '', tags: [], from: '', to: '', mood: null, favorites: false, preset: 'all' };

const PRESETS = [
  { id: 'all', label: 'Alles' },
  { id: '7', label: '7 Tage' },
  { id: '30', label: '30 Tage' },
  { id: '365', label: '1 Jahr' },
  { id: 'custom', label: 'Zeitraum' },
];

export function mountArchive(el) {
  const today = todayISO();
  const tags = allTags();

  render(el, html`
    <header class="page-head">
      <p class="eyebrow">Logbuch</p>
      <h1>Archiv</h1>
      <p>Finde wieder, was du einmal verstanden hast.</p>
    </header>

    <section class="card archive-filters" aria-label="Suche und Filter">
      <div class="search-field">
        <span class="search-icon" aria-hidden="true">${icon('search')}</span>
        <label class="sr-only" for="archive-q">In Einträgen suchen</label>
        <input class="input input-quiet" type="search" id="archive-q" placeholder="Suchen …" value="${filter.q}" autocomplete="off">
      </div>

      <div class="filter-block">
        <span class="filter-label" id="f-tags">Themen</span>
        <div class="chips" role="group" aria-labelledby="f-tags">
          ${tags.map((t) => html`<button type="button" class="chip" data-action="tag" data-tag="${t}" aria-pressed="${filter.tags.includes(t)}">${t}</button>`)}
        </div>
      </div>

      <div class="filter-block">
        <span class="filter-label" id="f-time">Zeitraum</span>
        <div class="chips" role="group" aria-labelledby="f-time">
          ${PRESETS.map((p) => html`<button type="button" class="chip" data-action="preset" data-preset="${p.id}" aria-pressed="${filter.preset === p.id}">${p.label}</button>`)}
        </div>
        <div class="range-fields grid-2" ${filter.preset === 'custom' ? '' : 'hidden'}>
          <div class="field"><label class="label" for="f-from">Von</label><input class="input" type="date" id="f-from" value="${filter.from}" max="${today}"></div>
          <div class="field"><label class="label" for="f-to">Bis</label><input class="input" type="date" id="f-to" value="${filter.to}" max="${today}"></div>
        </div>
      </div>

      <div class="filter-block">
        <span class="filter-label" id="f-mood">Stimmung</span>
        <div class="chips" role="group" aria-labelledby="f-mood">
          ${MOODS.map((m) => html`<button type="button" class="chip chip-mood mood-${m}" data-action="mood" data-mood="${m}" aria-pressed="${filter.mood === m}" aria-label="${MOOD_LABELS[m]}" title="${MOOD_LABELS[m]}">${moodIcon(m)}</button>`)}
          <button type="button" class="chip" data-action="favorites" aria-pressed="${filter.favorites}">${icon('compass')}Nur Kompass</button>
        </div>
      </div>
    </section>

    <section class="section archive-results" aria-live="polite" aria-busy="false"></section>
  `);

  const results = qs('.archive-results', el);
  const drawResults = () => {
    const list = searchEntries(filter);
    const total = allEntries().length;
    const active = filter.q || filter.tags.length || filter.mood || filter.favorites || filter.preset !== 'all';
    render(results, html`
      <div class="section-head">
        <h2>${active ? plural(list.length, 'Treffer', 'Treffer') : 'Alle Einträge'}</h2>
        ${active ? html`<button type="button" class="btn btn-ghost btn-sm" data-action="reset">Filter zurücksetzen</button>` : html`<span class="small muted">${total}</span>`}
      </div>
      ${list.length
        ? html`<div class="archive-list">${list.slice(0, 200).map((e) => entryCard(e, { query: filter.q }))}</div>
          ${list.length > 200 ? html`<p class="small muted">Es werden die neuesten 200 Treffer gezeigt. Grenze die Suche weiter ein.</p>` : ''}`
        : html`<div class="empty"><p class="serif">${total ? 'Nichts gefunden.' : 'Noch keine Einträge.'}</p><p>${total ? 'Versuche ein anderes Wort oder lockere die Filter.' : html`<a href="#/logbuch/schreiben">Schreib deine erste Erkenntnis</a>`}</p></div>`}
    `);
  };

  const applyPreset = (id) => {
    filter.preset = id;
    if (id === 'all') { filter.from = ''; filter.to = ''; }
    else if (id !== 'custom') { filter.from = addDays(today, -Number(id) + 1); filter.to = today; }
    el.querySelectorAll('[data-preset]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.preset === id)));
    qs('.range-fields', el).hidden = id !== 'custom';
    if (id === 'custom') {
      qs('#f-from', el).value = filter.from;
      qs('#f-to', el).value = filter.to;
    }
  };

  let timer;
  qs('#archive-q', el).addEventListener('input', (e) => {
    filter.q = e.target.value;
    clearTimeout(timer);
    timer = setTimeout(drawResults, 180);
  });
  const onChange = (e) => {
    if (e.target.id === 'f-from') { filter.from = isISODate(e.target.value) ? e.target.value : ''; drawResults(); }
    if (e.target.id === 'f-to') { filter.to = isISODate(e.target.value) ? e.target.value : ''; drawResults(); }
  };
  el.addEventListener('change', onChange);

  const off = delegate(el, 'click', {
    tag(btn) {
      const t = btn.dataset.tag;
      filter.tags = filter.tags.includes(t) ? filter.tags.filter((x) => x !== t) : [...filter.tags, t];
      btn.setAttribute('aria-pressed', String(filter.tags.includes(t)));
      drawResults();
    },
    preset(btn) { applyPreset(btn.dataset.preset); drawResults(); },
    mood(btn) {
      const m = Number(btn.dataset.mood);
      filter.mood = filter.mood === m ? null : m;
      el.querySelectorAll('[data-action="mood"]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.mood) === filter.mood)));
      drawResults();
    },
    favorites(btn) { filter.favorites = !filter.favorites; btn.setAttribute('aria-pressed', String(filter.favorites)); drawResults(); },
    reset() {
      Object.assign(filter, { q: '', tags: [], from: '', to: '', mood: null, favorites: false, preset: 'all' });
      mountArchiveAgain();
    },
    'open-entry'(btn) { openEntrySheet(btn.dataset.date, { onChange: drawResults }); },
  });

  const teardown = () => { off(); clearTimeout(timer); el.removeEventListener('change', onChange); };
  const mountArchiveAgain = () => { teardown(); cleanup = mountArchive(el); };
  let cleanup = teardown;

  drawResults();
  return () => cleanup();
}

export { formatDE };
