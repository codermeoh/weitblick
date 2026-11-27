/**
 * Logbuch: Zeitleiste mit Kalender und Datumssprung.
 */
import { html, render, qs, delegate } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { navigate } from '../core/router.js';
import {
  todayISO, monthMatrix, monthLabel, WEEKDAYS_SHORT, formatDE, formatLong, parseDE, isISODate,
  fromISO, MONTHS, diffDays,
} from '../core/dates.js';
import { allEntries, getEntry, hasEntry } from './journal-store.js';
import { entryCard, openEntrySheet, moodBadge } from './journal-common.js';

const PAGE = 40;

export function mountTimeline(el, query) {
  const today = todayISO();
  let cursor = (query.monat && /^\d{4}-\d{2}$/.test(query.monat)) ? query.monat : today.slice(0, 7);
  let shown = PAGE;
  let jumpMessage = null;

  const draw = () => {
    const entries = allEntries();
    render(el, html`
      <header class="page-head">
        <p class="eyebrow">Logbuch</p>
        <h1>Zeitleiste</h1>
        <p>${entries.length ? `${entries.length} Erkenntnisse auf deinem Weg.` : 'Hier entsteht dein Weg in Worten.'}</p>
      </header>

      <div class="timeline-top">
        ${renderCalendar(cursor, today)}
        <section class="card jump-card" aria-labelledby="jump-h">
          <h2 id="jump-h" class="card-title">Zu einem Tag springen</h2>
          <p class="small soft">Was habe ich an diesem Tag geschrieben?</p>
          <form class="jump-form" data-action="jump" autocomplete="off">
            <label class="sr-only" for="jump-input">Datum als TT.MM.JJJJ</label>
            <input class="input" id="jump-input" placeholder="TT.MM.JJJJ" inputmode="numeric" maxlength="10">
            <span class="date-jump">
              <button type="button" class="icon-btn" data-action="pick-jump" aria-label="Datum im Kalender wählen">${icon('calendar')}</button>
              <input type="date" id="jump-date" max="${today}" tabindex="-1" aria-hidden="true">
            </span>
            <button type="submit" class="btn btn-primary btn-sm">Zeigen</button>
          </form>
          <div class="jump-result" aria-live="polite">${jumpMessage || ''}</div>
        </section>
      </div>

      <section class="section timeline-section" aria-label="Alle Einträge">
        ${entries.length ? renderTimeline(entries.slice(0, shown)) : html`
          <div class="empty"><p class="serif">Noch keine Einträge.</p><p><a href="#/logbuch/schreiben">Schreib deine erste Erkenntnis</a></p></div>`}
        ${entries.length > shown ? html`<div class="center"><button type="button" class="btn btn-soft" data-action="more">Ältere Einträge zeigen</button></div>` : ''}
      </section>
    `);
  };

  const jumpTo = (iso) => {
    if (!iso) {
      jumpMessage = html`<p class="small form-error">Bitte gib ein Datum wie 01.12.2026 ein.</p>`;
      draw();
      return;
    }
    cursor = iso.slice(0, 7);
    if (hasEntry(iso)) {
      jumpMessage = null;
      const index = allEntries().findIndex((e) => e.date === iso);
      if (index >= shown) shown = index + 10;
      draw();
      openEntrySheet(iso, { onChange: draw });
      requestAnimationFrame(() => qs(`[data-entry="${iso}"]`, el)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
      return;
    }
    // Kein Eintrag: nächstgelegene Tage anbieten
    const near = allEntries()
      .map((e) => ({ e, d: Math.abs(diffDays(e.date, iso)) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 2)
      .map((x) => x.e);
    jumpMessage = html`
      <p class="small soft">Am ${formatLong(iso)} hast du nichts geschrieben.</p>
      <div class="row jump-actions">
        ${iso <= today ? html`<a class="btn btn-ghost btn-sm" href="#/logbuch/schreiben?datum=${iso}">${icon('feather')}Nachtragen</a>` : ''}
        ${near.map((e) => html`<button type="button" class="btn btn-soft btn-sm" data-action="open-entry" data-date="${e.date}">${formatDE(e.date)}</button>`)}
      </div>`;
    draw();
  };

  const offClick = delegate(el, 'click', {
    'cal-prev'() { cursor = shiftMonth(cursor, -1); draw(); },
    'cal-next'() { cursor = shiftMonth(cursor, 1); draw(); },
    'cal-day'(btn) {
      const iso = btn.dataset.date;
      if (hasEntry(iso)) openEntrySheet(iso, { onChange: draw });
      else if (iso <= today) navigate(`/logbuch/schreiben?datum=${iso}`);
    },
    'open-entry'(btn) { openEntrySheet(btn.dataset.date, { onChange: draw }); },
    more() { shown += PAGE; draw(); },
    'pick-jump'() { const i = qs('#jump-date', el); try { i.showPicker(); } catch { i.focus(); } },
  });
  const offSubmit = delegate(el, 'submit', {
    jump(form, e) {
      e.preventDefault();
      const value = qs('#jump-input', form).value.trim();
      jumpTo(parseDE(value) || (isISODate(value) ? value : null));
    },
  });
  const onChange = (e) => { if (e.target.id === 'jump-date' && isISODate(e.target.value)) jumpTo(e.target.value); };
  el.addEventListener('change', onChange);

  // Tastatur im Kalender: Pfeiltasten bewegen den Fokus
  const onKey = (e) => {
    const btn = e.target.closest('.cal-day');
    if (!btn) return;
    const steps = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 };
    if (!(e.key in steps)) return;
    e.preventDefault();
    const all = [...el.querySelectorAll('.cal-day')];
    const next = all[all.indexOf(btn) + steps[e.key]];
    next?.focus();
  };
  el.addEventListener('keydown', onKey);

  draw();
  return () => { offClick(); offSubmit(); el.removeEventListener('change', onChange); el.removeEventListener('keydown', onKey); };
}

function shiftMonth(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function renderCalendar(ym, today) {
  const [y, m] = ym.split('-').map(Number);
  const weeks = monthMatrix(y, m - 1);
  const count = weeks.flat().filter((d) => d && hasEntry(d)).length;
  return html`
    <section class="card calendar" aria-labelledby="cal-h">
      <div class="cal-head">
        <button type="button" class="icon-btn" data-action="cal-prev" aria-label="Vorheriger Monat">${icon('chevronLeft')}</button>
        <h2 id="cal-h" class="cal-title">${monthLabel(y, m - 1)}</h2>
        <button type="button" class="icon-btn" data-action="cal-next" aria-label="Nächster Monat">${icon('chevronRight')}</button>
      </div>
      <table class="cal-grid" role="grid" aria-labelledby="cal-h">
        <thead><tr>${WEEKDAYS_SHORT.map((d) => html`<th scope="col" abbr="${d}">${d}</th>`)}</tr></thead>
        <tbody>
          ${weeks.map((week) => html`<tr>${week.map((iso) => {
            if (!iso) return html`<td></td>`;
            const entry = getEntry(iso);
            const has = hasEntry(iso);
            const future = iso > today;
            const label = `${formatLong(iso)}${has ? ', Eintrag vorhanden' : future ? '' : ', kein Eintrag'}`;
            return html`<td>
              <button type="button" class="cal-day ${has ? 'has-entry' : ''} ${has && entry.mood ? `mood-${entry.mood}` : ''} ${iso === today ? 'is-today' : ''} ${entry?.favorite ? 'is-favorite' : ''}"
                data-action="cal-day" data-date="${iso}" aria-label="${label}" ${future ? 'disabled' : ''}>
                <span>${fromISO(iso).getDate()}</span>
              </button>
            </td>`;
          })}</tr>`)}
        </tbody>
      </table>
      <p class="small muted cal-foot">${count ? `${count} ${count === 1 ? 'Tag' : 'Tage'} mit Eintrag in diesem Monat` : 'In diesem Monat noch keine Einträge'}</p>
    </section>`;
}

function renderTimeline(entries) {
  // Nach Monat gruppieren
  const groups = [];
  for (const e of entries) {
    const key = e.date.slice(0, 7);
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) { g = { key, items: [] }; groups.push(g); }
    g.items.push(e);
  }
  return html`${groups.map((g) => {
    const [y, m] = g.key.split('-').map(Number);
    return html`
      <div class="tl-month">
        <h2 class="tl-month-title"><span>${MONTHS[m - 1]}</span> <span class="muted">${y}</span></h2>
        <ol class="timeline" role="list">
          ${g.items.map((e) => html`
            <li class="tl-item ${e.mood ? `mood-${e.mood}` : ''}" data-entry="${e.date}">
              <span class="tl-dot" aria-hidden="true"></span>
              ${entryCard(e)}
            </li>`)}
        </ol>
      </div>`;
  })}`;
}

export { moodBadge };
