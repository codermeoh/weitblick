/**
 * Startseite „Heute": ruhiger Überblick über den Tag.
 */
import { html, render, delegate, qs, plural, formatNumber } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { floatXP, announce } from '../core/ui.js';
import { storage } from '../core/storage.js';
import { todayISO, formatLong, greeting, isoWeekday, formatDE, relativeName } from '../core/dates.js';
import { tasksForDay, dayStats, toggleDone, getTask, slotIndex } from '../todo/todo-store.js';
import { taskRow } from '../todo/todo-view.js';
import { getEntry, hasEntry, randomPastEntry, allEntries, getWeekly } from '../journal/journal-store.js';
import { openEntrySheet, moodBadge } from '../journal/journal-common.js';
import { weekSummary } from '../journal/journal-review.js';
import { allGoals, currentValue, fraction, isComplete, formatValue } from '../goals/goals-store.js';
import { mountainFor } from '../goals/goals-view.js';
import { levelInfo, XP_RULES } from '../xp/xp.js';
import { allStreaks } from '../xp/streaks.js';

const PHASE_LINES = {
  morning: 'Der Nebel hebt sich. Was ist heute wirklich wichtig?',
  day: 'Ein Schritt nach dem anderen.',
  dusk: 'Der Tag neigt sich. Was nimmst du mit?',
  night: 'Ruhe ist auch ein Teil des Weges.',
};

export const homeView = {
  title: 'Heute',
  wide: true,
  mount(el) {
    const today = todayISO();
    let insight = randomPastEntry(today);

    const draw = () => {
      const name = storage.peek('settings').name;
      const phase = document.documentElement.dataset.phase || 'day';
      const { items, carried } = tasksForDay(today, today);
      const list = [...carried, ...items.filter((x) => !x.overdue)]
        .sort((a, b) => Number(a.done) - Number(b.done) || slotIndex(a.task.slot) - slotIndex(b.task.slot));
      const stats = dayStats(today, today);
      const entry = hasEntry(today) ? getEntry(today) : null;
      const isSunday = isoWeekday(today) === 7;
      const goals = allGoals().filter((g) => !g.archived && !isComplete(g)).slice(0, 3);
      const streaks = allStreaks(today);
      const info = levelInfo();

      render(el, html`
        <header class="home-hero">
          <p class="eyebrow">${formatLong(today)}</p>
          <h1>${greeting()}${name ? html`, <span class="home-name">${name}</span>` : ''}.</h1>
          <p class="home-line">${PHASE_LINES[phase]}</p>
        </header>

        ${isSunday ? sundayCard(today) : ''}

        <div class="home-grid">
          <section class="card home-today" aria-labelledby="home-tasks-h">
            <div class="row-between">
              <h2 id="home-tasks-h" class="card-title">Heute</h2>
              <span class="small muted num">${stats.total ? `${stats.done} / ${stats.total}` : ''}</span>
            </div>
            ${list.length ? html`
              <ul class="task-list home-tasks" role="list">${list.map((e) => taskRow(e, today, { compact: true }))}</ul>`
              : html`<p class="soft home-empty">Noch nichts geplant. Ein freier Tag ist auch ein Weg.</p>`}
            <div class="home-card-foot">
              <a class="btn btn-ghost btn-sm" href="#/aufgaben">${icon('tasks')}Alle Aufgaben</a>
              <a class="btn btn-ghost btn-sm" href="#/aufgaben/${addOne(today)}">${icon('calendar')}Morgen planen</a>
            </div>
          </section>

          <div class="home-side">
            <section class="card home-journal" aria-labelledby="home-journal-h">
              <p class="eyebrow" id="home-journal-h">Logbuch</p>
              ${entry ? html`
                <p class="home-journal-text">${entry.text.length > 220 ? entry.text.slice(0, 220).replace(/\s\S*$/, '') + ' …' : entry.text}</p>
                <div class="row-between">
                  ${moodBadge(entry.mood)}
                  <a class="btn btn-ghost btn-sm" href="#/logbuch/schreiben">${icon('feather')}Weiterschreiben</a>
                </div>` : html`
                <p class="home-journal-prompt">Was habe ich heute gelernt?</p>
                <a class="btn btn-primary" href="#/logbuch/schreiben">${icon('feather')}Erkenntnis aufschreiben</a>`}
            </section>

            ${insight ? html`
              <section class="card home-insight" aria-labelledby="insight-h">
                <div class="row-between">
                  <p class="eyebrow" id="insight-h">${insight.favorite ? 'Aus deinem Kompass' : 'Aus deinem Logbuch'}</p>
                  ${allEntries().filter((e) => e.date < today).length > 1 ? html`<button type="button" class="icon-btn" data-action="shuffle" aria-label="Andere Erkenntnis zeigen" title="Andere Erkenntnis">${icon('random')}</button>` : ''}
                </div>
                <blockquote class="home-quote"><p>${insight.text.length > 320 ? insight.text.slice(0, 320).replace(/\s\S*$/, '') + ' …' : insight.text}</p></blockquote>
                <button type="button" class="link-btn" data-action="open-entry" data-date="${insight.date}">${relativeName(insight.date) || formatDE(insight.date)}</button>
              </section>` : ''}
          </div>
        </div>

        <div class="home-strip">
          <a class="card card-link home-stat" href="#/weg">
            <span class="stat-label">Stufe ${info.roman}</span>
            <span class="stat-value">${info.title}</span>
            <span class="home-progress" aria-hidden="true"><span style="width:${(info.progress * 100).toFixed(1)}%"></span></span>
            <span class="small muted">noch ${formatNumber(info.toNext)} XP</span>
          </a>
          <a class="card card-link home-stat" href="#/weg">
            <span class="stat-label">Routinen in Folge</span>
            <span class="stat-value"><span class="ember ${streaks.habits.current ? '' : 'is-cold'}">${icon('ember')}</span> ${plural(streaks.habits.current, 'Tag', 'Tage')}</span>
            <span class="small muted">Bestwert ${streaks.habits.best}</span>
          </a>
          <a class="card card-link home-stat" href="#/logbuch/zeitleiste">
            <span class="stat-label">Logbuch in Folge</span>
            <span class="stat-value"><span class="ember ${streaks.journal.current ? '' : 'is-cold'}">${icon('ember')}</span> ${plural(streaks.journal.current, 'Tag', 'Tage')}</span>
            <span class="small muted">Bestwert ${streaks.journal.best}</span>
          </a>
        </div>

        ${goals.length ? html`
          <section class="section" aria-labelledby="home-goals-h">
            <div class="section-head"><h2 id="home-goals-h">Deine Gipfel</h2><a class="small soft" href="#/ziele">Alle Ziele</a></div>
            <div class="home-goals">
              ${goals.map((g) => html`
                <a class="card card-link home-goal" href="#/ziele/${g.id}">
                  <span class="home-goal-art">${mountainFor(g)}</span>
                  <span class="home-goal-text">
                    <span class="home-goal-title">${g.title}</span>
                    <span class="small muted num">${formatValue(currentValue(g), g.unit)} von ${formatValue(g.target, g.unit)} · ${Math.round(fraction(g) * 100)} %</span>
                  </span>
                </a>`)}
            </div>
          </section>` : ''}
      `);
    };

    const offClick = delegate(el, 'click', {
      toggle(btn) {
        const id = btn.dataset.id;
        const row = btn.closest('.task');
        const nowDone = toggleDone(id, today);
        row.classList.toggle('is-done', nowDone);
        btn.setAttribute('aria-checked', String(nowDone));
        if (nowDone) { row.classList.remove('just-done'); void row.offsetWidth; row.classList.add('just-done'); }
        floatXP(nowDone ? XP_RULES.task : -XP_RULES.task, btn);
        announce(`${getTask(id)?.title || 'Aufgabe'} ${nowDone ? 'erledigt' : 'wieder offen'}`);
        const s = dayStats(today, today);
        const counter = qs('.home-today .num', el);
        if (counter) counter.textContent = s.total ? `${s.done} / ${s.total}` : '';
      },
      'task-menu'(btn) { location.hash = '#/aufgaben'; },
      shuffle() { insight = randomPastEntry(today, insight?.date) || insight; draw(); },
      'open-entry'(btn) { openEntrySheet(btn.dataset.date, { onChange: draw }); },
    });

    draw();
    return offClick;
  },
};

function addOne(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const next = new Date(y, m - 1, d + 1, 12);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
}

function sundayCard(today) {
  const s = weekSummary(today);
  const done = !!getWeekly(today);
  return html`
    <section class="card home-sunday" aria-labelledby="sunday-h">
      <div>
        <p class="eyebrow">Sonntag</p>
        <h2 id="sunday-h" class="card-title">${done ? 'Dein Wochenrückblick ist geschrieben.' : 'Zeit für deinen Wochenrückblick'}</h2>
        <p class="soft small">${plural(s.tasksDone, 'Aufgabe', 'Aufgaben')} erledigt · ${s.entries.length} von 7 Tagen im Logbuch · +${s.xp} XP diese Woche</p>
      </div>
      <a class="btn ${done ? 'btn-soft' : 'btn-primary'}" href="#/logbuch/rueckblick">${icon('review')}${done ? 'Ansehen' : 'Zurückschauen'}</a>
    </section>`;
}
