/**
 * Logbuch: Wochenrückblick – am Sonntag innehalten und zurückschauen.
 */
import { html, render, qs, delegate, plural, raw } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { floatXP } from '../core/ui.js';
import { navigate } from '../core/router.js';
import {
  todayISO, weekDays, startOfWeek, addDays, isoWeek, formatDE, formatShort, WEEKDAYS_SHORT, isISODate, isoWeekday,
} from '../core/dates.js';
import { getEntry, hasEntry, getWeekly, saveWeekly } from './journal-store.js';
import { entryCard, openEntrySheet } from './journal-common.js';
import { getData as tasksData, isRecurring, occursOn } from '../todo/todo-store.js';
import { allGoals, formatValue } from '../goals/goals-store.js';
import { XP_RULES } from '../xp/xp.js';

/** Zahlen einer Woche (auch für die Startseite nutzbar). */
export function weekSummary(anyDay) {
  const days = weekDays(anyDay);
  const today = todayISO();
  const t = tasksData();

  let tasksDone = 0;
  for (const d of days) tasksDone += Object.keys(t.completions[d] || {}).length;

  let habitDue = 0, habitDone = 0;
  for (const task of t.items.filter(isRecurring)) {
    for (const d of days) {
      if (d > today || !occursOn(task, d) || t.skips[d]?.[task.id]) continue;
      habitDue++;
      if (t.completions[d]?.[task.id]) habitDone++;
    }
  }

  const entries = days.filter(hasEntry).map(getEntry);
  const tagCount = new Map();
  for (const e of entries) for (const tag of e.tags) tagCount.set(tag, (tagCount.get(tag) || 0) + 1);
  const topTags = [...tagCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

  const goals = allGoals().map((g) => {
    const sum = g.entries.filter((e) => e.date >= days[0] && e.date <= days[6]).reduce((s, e) => s + e.amount, 0);
    return { goal: g, sum };
  }).filter((x) => x.sum !== 0);

  const goalEntries = allGoals().reduce((n, g) => n + g.entries.filter((e) => e.date >= days[0] && e.date <= days[6]).length, 0);
  const xp = tasksDone * XP_RULES.task + entries.length * XP_RULES.journal + goalEntries * XP_RULES.goalEntry
    + (getWeekly(days[0])?.text?.trim() ? XP_RULES.weeklyReview : 0);

  return { days, tasksDone, habitDue, habitDone, entries, topTags, goals, xp };
}

export function mountReview(el, query) {
  const today = todayISO();
  const thisWeek = startOfWeek(today);
  let weekStart = query.woche && isISODate(query.woche) ? startOfWeek(query.woche) : thisWeek;
  if (weekStart > thisWeek) weekStart = thisWeek;

  let cleanupWriter = null;

  const draw = () => {
    cleanupWriter?.();
    const s = weekSummary(weekStart);
    const { week } = isoWeek(weekStart);
    const isCurrent = weekStart === thisWeek;
    const isSunday = isoWeekday(today) === 7;
    const weekly = getWeekly(weekStart);
    const habitPct = s.habitDue ? Math.round((s.habitDone / s.habitDue) * 100) : null;

    render(el, html`
      <header class="page-head">
        <p class="eyebrow">KW ${week} · ${formatShort(s.days[0])} – ${formatDE(s.days[6])}</p>
        <div class="page-head-row">
          <h1>Wochenrückblick</h1>
          <div class="row">
            <button type="button" class="icon-btn" data-action="prev" aria-label="Vorherige Woche">${icon('chevronLeft')}</button>
            ${isCurrent ? '' : html`<button type="button" class="btn btn-ghost btn-sm" data-action="current">Diese Woche</button>`}
            <button type="button" class="icon-btn" data-action="next" aria-label="Nächste Woche" ${isCurrent ? 'disabled' : ''}>${icon('chevronRight')}</button>
          </div>
        </div>
        <p>${isCurrent
          ? (isSunday ? 'Sonntag. Zeit, innezuhalten und auf die Woche zu schauen.' : 'Die Woche ist noch unterwegs. Am Sonntag lädt dich dieser Rückblick zum Innehalten ein.')
          : 'Ein Blick zurück auf eine vergangene Woche.'}</p>
      </header>

      <section class="card review-week" aria-label="Logbuch-Tage der Woche">
        <ol class="review-days" role="list">
          ${s.days.map((d, i) => {
            const e = hasEntry(d) ? getEntry(d) : null;
            return html`<li class="review-day ${d === today ? 'is-today' : ''} ${d > today ? 'is-future' : ''}">
              <span class="wd">${WEEKDAYS_SHORT[i]}</span>
              ${e ? html`<button type="button" class="review-mood ${e.favorite ? 'is-favorite' : ''}" data-action="open-entry" data-date="${d}" aria-label="${WEEKDAYS_SHORT[i]} ${formatDE(d)}: Eintrag lesen">
                    ${icon(e.favorite ? 'compass' : 'feather')}
                  </button>`
                : html`<span class="review-mood is-empty" aria-label="${formatDE(d)}: kein Eintrag"></span>`}
            </li>`;
          })}
        </ol>
      </section>

      <dl class="review-stats">
        <div class="card stat"><dt class="stat-label">Aufgaben erledigt</dt><dd class="stat-value">${s.tasksDone}</dd></div>
        <div class="card stat"><dt class="stat-label">Routinen eingehalten</dt><dd class="stat-value">${habitPct === null ? '—' : `${habitPct} %`}</dd></div>
        <div class="card stat"><dt class="stat-label">Tage im Logbuch</dt><dd class="stat-value">${s.entries.length}<span class="stat-of"> / 7</span></dd></div>
        <div class="card stat"><dt class="stat-label">Erfahrung</dt><dd class="stat-value">+${s.xp}<span class="stat-of"> XP</span></dd></div>
      </dl>

      ${s.goals.length || s.topTags.length ? html`
        <div class="grid-2 review-extra">
          ${s.goals.length ? html`
            <section class="card">
              <h2 class="card-title">Auf deinen Wegen</h2>
              <ul class="review-goals" role="list">
                ${s.goals.map((x) => html`<li><a href="#/ziele/${x.goal.id}">${x.goal.title}</a><span class="num ${x.sum < 0 ? 'is-negative' : ''}">${x.sum > 0 ? '+' : '−'}${formatValue(Math.abs(x.sum), x.goal.unit)}</span></li>`)}
              </ul>
            </section>` : ''}
          ${s.topTags.length ? html`
            <section class="card">
              <h2 class="card-title">Worum es ging</h2>
              <ul class="review-tags" role="list">
                ${s.topTags.map(([tag, n]) => html`<li><span class="tag">${tag}</span><span class="small muted">${n}×</span></li>`)}
              </ul>
            </section>` : ''}
        </div>` : ''}

      <section class="section" aria-labelledby="weekly-h">
        <h2 id="weekly-h" class="review-question">Was nehme ich aus dieser Woche mit?</h2>
        <div class="card writing">
          <label class="sr-only" for="weekly-area">Rückblick auf KW ${week}</label>
          <textarea id="weekly-area" class="writing-area writing-area-sm" placeholder="Was lief gut? Was lasse ich los? Was will ich nächste Woche anders machen?" maxlength="10000">${weekly?.text || ''}</textarea>
          <div class="writing-foot"><span class="save-state small muted" aria-live="polite">${weekly ? 'Gespeichert' : 'Wird automatisch gespeichert'}</span></div>
        </div>
      </section>

      <section class="section" aria-labelledby="week-entries-h">
        <div class="section-head"><h2 id="week-entries-h">Erkenntnisse der Woche</h2><span class="small muted">${plural(s.entries.length, 'Eintrag', 'Einträge')}</span></div>
        ${s.entries.length
          ? html`<div class="archive-list">${[...s.entries].reverse().map((e) => entryCard(e, { full: true }))}</div>`
          : html`<p class="soft">In dieser Woche gibt es noch keine Einträge.${isCurrent ? html` <a href="#/logbuch/schreiben">Jetzt schreiben</a>` : ''}</p>`}
      </section>
    `);

    // Rückblick-Text automatisch speichern
    const area = qs('#weekly-area', el);
    const stateEl = qs('.save-state', el);
    const grow = () => { area.style.height = 'auto'; area.style.height = `${Math.max(area.scrollHeight, 160)}px`; };
    let timer;
    let dirty = false;
    const save = () => {
      clearTimeout(timer);
      if (!dirty) return;
      dirty = false;
      const had = !!getWeekly(weekStart);
      saveWeekly(weekStart, area.value);
      const has = !!getWeekly(weekStart);
      stateEl.textContent = has ? 'Gespeichert' : 'Wird automatisch gespeichert';
      if (!had && has) floatXP(XP_RULES.weeklyReview, stateEl);
      if (had && !has) floatXP(-XP_RULES.weeklyReview, stateEl);
    };
    const onInput = () => { dirty = true; grow(); stateEl.textContent = 'Schreibt …'; clearTimeout(timer); timer = setTimeout(save, 800); };
    area.addEventListener('input', onInput);
    area.addEventListener('blur', save);
    grow();
    cleanupWriter = save;
  };

  const go = (iso) => {
    cleanupWriter?.();
    weekStart = iso;
    history.replaceState(null, '', weekStart === thisWeek ? '#/logbuch/rueckblick' : `#/logbuch/rueckblick?woche=${weekStart}`);
    cleanupWriter = null;
    draw();
  };

  const off = delegate(el, 'click', {
    prev() { go(addDays(weekStart, -7)); },
    next() { if (weekStart < thisWeek) go(addDays(weekStart, 7)); },
    current() { go(thisWeek); },
    'open-entry'(btn) { openEntrySheet(btn.dataset.date, { onChange: draw }); },
  });

  draw();
  return () => { cleanupWriter?.(); off(); };
}


export { navigate };
