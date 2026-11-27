/**
 * Aufgaben: Oberfläche (Tagesliste, Wochenansicht, Routinen, Editor).
 */
import { html, render, delegate, qs, plural } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { openSheet, openMenu, confirmDialog, toast, announce, floatXP } from '../core/ui.js';
import {
  todayISO, addDays, formatDE, formatLong, relativeName, weekDays, isoWeekday,
  WEEKDAYS_SHORT, WEEKDAYS_LONG, startOfWeek, isoWeek, isISODate, fromISO, MONTHS,
} from '../core/dates.js';
import {
  SLOTS, tasksForDay, dayStats, routines, addTask, updateTask, toggleDone, toggleSkip,
  moveTask, deleteTask, restoreTask, getTask, isRecurring, repeatLabel, habitStreak, slotIndex,
} from './todo-store.js';
import { XP_RULES } from '../xp/xp.js';

/* Ansicht bleibt während der Sitzung erhalten */
let mode = 'day'; // 'day' | 'week' | 'routines'

export const todoView = {
  title: 'Aufgaben',
  mount(el, params) {
    const today = todayISO();
    let date = params.date && isISODate(params.date) ? params.date : today;

    const setDate = (iso) => {
      date = iso;
      history.replaceState(null, '', iso === todayISO() ? '#/aufgaben' : `#/aufgaben/${iso}`);
      draw();
    };

    const draw = () => {
      render(el, html`
        ${renderHead(date)}
        <div class="todo-toolbar">
          <div class="segmented" role="group" aria-label="Ansicht wählen">
            <button type="button" data-action="mode" data-mode="day" aria-pressed="${mode === 'day'}">Tag</button>
            <button type="button" data-action="mode" data-mode="week" aria-pressed="${mode === 'week'}">Woche</button>
            <button type="button" data-action="mode" data-mode="routines" aria-pressed="${mode === 'routines'}">Routinen</button>
          </div>
        </div>
        ${mode !== 'routines' ? renderWeekStrip(date) : ''}
        <div class="todo-content">
          ${mode === 'day' ? renderDay(date) : mode === 'week' ? renderWeek(date) : renderRoutines()}
        </div>
      `);
    };

    /* ---------- Teil-Aktualisierungen nach dem Abhaken ---------- */
    const refreshProgress = () => {
      const head = qs('.todo-head', el);
      if (head) head.outerHTML = renderHead(date).value;
      const strip = qs('.week-strip', el);
      if (strip) strip.outerHTML = renderWeekStrip(date).value;
      el.querySelectorAll('.week-day-card').forEach((card) => {
        const iso = card.dataset.date;
        const s = dayStats(iso);
        const label = qs('.wdc-count', card);
        if (label) label.textContent = s.total ? `${s.done}/${s.total}` : '';
      });
    };

    const handleToggle = (btn) => {
      const id = btn.dataset.id;
      const iso = btn.dataset.date || date;
      const row = btn.closest('.task');
      const nowDone = toggleDone(id, iso);
      row.classList.toggle('is-done', nowDone);
      row.classList.remove('is-skipped');
      btn.setAttribute('aria-checked', String(nowDone));
      if (nowDone) {
        row.classList.remove('just-done');
        void row.offsetWidth; // Animation neu starten
        row.classList.add('just-done');
        floatXP(XP_RULES.task, btn);
      } else {
        row.classList.remove('just-done');
        floatXP(-XP_RULES.task, btn);
      }
      const title = getTask(id)?.title || 'Aufgabe';
      announce(nowDone ? `${title} erledigt` : `${title} wieder offen`);
      refreshProgress();
    };

    /* ---------- Ereignisse ---------- */
    const offClick = delegate(el, 'click', {
      mode(btn) { mode = btn.dataset.mode; draw(); },
      toggle: handleToggle,
      'select-day'(btn) { setDate(btn.dataset.date); },
      'prev-week'() { setDate(addDays(date, -7)); },
      'next-week'() { setDate(addDays(date, 7)); },
      'go-today'() { setDate(todayISO()); },
      'pick-date'(btn) {
        const input = qs('#todo-date-jump', el);
        if (input?.showPicker) { try { input.showPicker(); return; } catch { /* Fallback unten */ } }
        input?.focus();
      },
      'open-editor'(btn) {
        openEditor({ date: btn.dataset.date || date, recurring: btn.dataset.recurring === '1', onSaved: draw });
      },
      'edit-task'(btn) { openEditor({ task: getTask(btn.dataset.id), onSaved: draw }); },
      'task-menu'(btn) { openTaskMenu(btn, btn.dataset.date || date, draw); },
    });

    const offSubmit = delegate(el, 'submit', {
      'quick-add'(form, event) {
        event.preventDefault();
        const input = qs('input[name="title"]', form);
        const title = input.value.trim();
        if (!title) return;
        addTask({ title, date: form.dataset.date || date });
        input.value = '';
        draw();
        const again = qs(`form[data-action="quick-add"][data-date="${form.dataset.date || date}"] input`, el) || qs('.quick-add input', el);
        again?.focus();
        announce(`${title} hinzugefügt`);
      },
    });

    const offChange = delegate(el, 'change', {
      'jump-date'(input) { if (isISODate(input.value)) setDate(input.value); },
    });

    // Tastatur: Pfeiltasten in der Wochenleiste
    const onKey = (event) => {
      const day = event.target.closest('.week-strip .day');
      if (!day) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        setDate(addDays(date, event.key === 'ArrowRight' ? 1 : -1));
        qs('.week-strip .day[aria-current]', el)?.focus();
      }
    };
    el.addEventListener('keydown', onKey);

    draw();
    return () => { offClick(); offSubmit(); offChange(); el.removeEventListener('keydown', onKey); };
  },
};

/* ================================================================== */
/* Vorlagen                                                           */
/* ================================================================== */

function renderHead(date) {
  const today = todayISO();
  const rel = relativeName(date, today);
  const s = dayStats(date, today);
  const ratio = s.total ? s.done / s.total : 0;
  const msg = s.total === 0
    ? 'Nichts geplant. Ein freier Tag ist auch ein Weg.'
    : s.done === s.total ? 'Alles erledigt. Zeit für Ruhe.' : `${s.done} von ${plural(s.total, 'Aufgabe', 'Aufgaben')} erledigt`;
  return html`
    <header class="page-head todo-head">
      <p class="eyebrow">${rel ? formatLong(date) : `KW ${isoWeek(date).week} · ${formatDE(date)}`}</p>
      <h1>${rel || WEEKDAYS_LONG[isoWeekday(date) - 1]}</h1>
      <div class="horizon" role="img" aria-label="${s.done} von ${s.total} erledigt">
        <span class="horizon-line"></span>
        <span class="horizon-fill" style="width:${(ratio * 100).toFixed(1)}%"></span>
        <span class="horizon-sun" style="left:${(ratio * 100).toFixed(1)}%"></span>
      </div>
      <p class="horizon-label">${msg}</p>
    </header>`;
}

function ringPath(ratio) {
  // Kleiner Fortschrittskreis für die Wochenleiste
  const r = 15, c = 2 * Math.PI * r;
  return html`<svg class="day-ring" viewBox="0 0 36 36" aria-hidden="true">
    <circle cx="18" cy="18" r="${r}" class="ring-bg"/>
    <circle cx="18" cy="18" r="${r}" class="ring-fg" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - ratio)).toFixed(2)}"/>
  </svg>`;
}

function renderWeekStrip(date) {
  const today = todayISO();
  const days = weekDays(date);
  const first = fromISO(days[0]);
  const last = fromISO(days[6]);
  const monthText = first.getMonth() === last.getMonth()
    ? `${MONTHS[first.getMonth()]} ${first.getFullYear()}`
    : `${MONTHS[first.getMonth()].slice(0, 3)} – ${MONTHS[last.getMonth()].slice(0, 3)} ${last.getFullYear()}`;
  const showToday = !days.includes(today) || date !== today;

  return html`
    <section class="week-strip" aria-label="Woche wählen">
      <div class="week-strip-head">
        <span class="week-month">${monthText}</span>
        <div class="row">
          ${showToday ? html`<button type="button" class="btn btn-ghost btn-sm" data-action="go-today">Heute</button>` : ''}
          <span class="date-jump">
            <button type="button" class="icon-btn" data-action="pick-date" aria-label="Zu Datum springen" title="Zu Datum springen">${icon('calendar')}</button>
            <input type="date" id="todo-date-jump" data-action="jump-date" value="${date}" tabindex="-1" aria-hidden="true">
          </span>
        </div>
      </div>
      <div class="week-strip-row">
        <button type="button" class="icon-btn" data-action="prev-week" aria-label="Vorherige Woche">${icon('chevronLeft')}</button>
        <ol class="week-days" role="list">
          ${days.map((iso, i) => {
            const s = dayStats(iso, today);
            const ratio = s.total ? s.done / s.total : 0;
            const label = `${WEEKDAYS_LONG[i]}, ${formatDE(iso)}${s.total ? `, ${s.done} von ${s.total} erledigt` : ''}`;
            return html`<li>
              <button type="button" class="day ${iso === today ? 'is-today' : ''} ${iso < today ? 'is-past' : ''} ${s.total && s.done === s.total ? 'is-complete' : ''}"
                data-action="select-day" data-date="${iso}" aria-label="${label}" ${iso === date ? html`aria-current="date"` : ''}>
                <span class="wd">${WEEKDAYS_SHORT[i]}</span>
                <span class="dn">${fromISO(iso).getDate()}</span>
                ${s.total ? ringPath(ratio) : html`<span class="day-ring-empty"></span>`}
              </button>
            </li>`;
          })}
        </ol>
        <button type="button" class="icon-btn" data-action="next-week" aria-label="Nächste Woche">${icon('chevronRight')}</button>
      </div>
    </section>`;
}

function taskRow(entry, date, { compact = false } = {}) {
  const { task, done, skipped, carriedFrom, recurring } = entry;
  const meta = [];
  if (recurring) {
    meta.push(html`<span class="meta-item">${icon('repeat')}${repeatLabel(task)}</span>`);
    const streak = habitStreak(task);
    if (streak.current >= 2) meta.push(html`<span class="ember" title="Serie">${icon('ember')}${streak.current}</span>`);
  }
  if (carriedFrom) meta.push(html`<span class="meta-item">${icon('clock')}von ${relativeName(carriedFrom) || formatDE(carriedFrom)}</span>`);
  if (skipped) meta.push(html`<span class="meta-item">${icon('skip')}ausgesetzt</span>`);
  if (task.note && !compact) meta.push(html`<span class="meta-item meta-note">${task.note}</span>`);

  return html`
    <li class="task ${done ? 'is-done' : ''} ${skipped ? 'is-skipped' : ''} ${compact ? 'is-compact' : ''}" data-id="${task.id}">
      <button type="button" class="check" role="checkbox" aria-checked="${done}" data-action="toggle" data-id="${task.id}" data-date="${date}" aria-label="${task.title}">
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <circle class="check-ripple" cx="16" cy="16" r="13"/>
          <circle class="check-ring" cx="16" cy="16" r="12.5"/>
          <circle class="check-fill" cx="16" cy="16" r="12.5"/>
          <path class="check-mark" d="M10.2 16.6l3.9 3.9 7.8-8.6"/>
        </svg>
      </button>
      <div class="task-body">
        <span class="task-title">${task.title}</span>
        ${meta.length ? html`<span class="task-meta">${meta}</span>` : ''}
      </div>
      <button type="button" class="icon-btn task-more" data-action="task-menu" data-id="${task.id}" data-date="${date}" aria-haspopup="menu" aria-expanded="false" aria-label="Optionen für ${task.title}">${icon('more')}</button>
    </li>`;
}

function quickAdd(date, placeholder) {
  return html`
    <form class="quick-add" data-action="quick-add" data-date="${date}" autocomplete="off">
      <span class="quick-add-icon" aria-hidden="true">${icon('plus')}</span>
      <label class="sr-only" for="qa-${date}">Neue Aufgabe am ${formatDE(date)}</label>
      <input id="qa-${date}" name="title" class="input input-quiet" placeholder="${placeholder}" maxlength="200" enterkeyhint="done">
      <button type="button" class="btn btn-ghost btn-sm" data-action="open-editor" data-date="${date}">Planen</button>
    </form>`;
}

function renderDay(date) {
  const today = todayISO();
  const { items, carried } = tasksForDay(date, today);
  const rel = relativeName(date, today);
  const placeholder = rel === 'Heute' ? 'Was steht heute an?' : `Aufgabe für ${rel || formatDE(date)} …`;

  // Nach Tageszeit gruppieren
  const active = items.filter((x) => !x.overdue);
  const overdue = items.filter((x) => x.overdue);
  const groups = SLOTS.map((slot) => ({ slot, entries: active.filter((x) => (x.task.slot ?? null) === slot.id) }))
    .filter((g) => g.entries.length);
  const useGroups = groups.length > 1 || (groups[0] && groups[0].slot.id !== null);

  return html`
    ${quickAdd(date, placeholder)}

    ${carried.length ? html`
      <section class="task-group carried" aria-labelledby="carried-h">
        <div class="group-head">
          <h2 id="carried-h" class="group-title">Mitgenommen</h2>
          <p class="group-hint">Noch offen aus den letzten Tagen. Erledigen, verschieben oder loslassen.</p>
        </div>
        <ul class="task-list" role="list">${carried.map((e) => taskRow(e, date))}</ul>
      </section>` : ''}

    ${active.length === 0 && carried.length === 0 ? emptyDay(date) : ''}

    ${useGroups
      ? html`<div class="task-group">${groups.map((g) => html`
        <section class="task-slot" aria-label="${g.slot.label}">
          <h2 class="group-title">${g.slot.label}</h2>
          <ul class="task-list" role="list">${g.entries.map((e) => taskRow(e, date))}</ul>
        </section>`)}</div>`
      : active.length ? html`<div class="task-group"><ul class="task-list" role="list">${active.map((e) => taskRow(e, date))}</ul></div>` : ''}

    ${overdue.length ? html`
      <section class="task-group is-faded">
        <h2 class="group-title">Weitergewandert</h2>
        <p class="group-hint">Diese Aufgaben wurden an diesem Tag nicht erledigt und liegen jetzt bei „Heute".</p>
        <ul class="task-list" role="list">${overdue.map((e) => html`<li class="task is-ghost"><span class="task-title">${e.task.title}</span></li>`)}</ul>
      </section>` : ''}
  `;
}

function emptyDay(date) {
  const isFuture = date > todayISO();
  return html`
    <div class="empty">
      <svg viewBox="0 0 160 60" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round">
        <path d="M5 50 L45 20 L62 34 L80 14 L118 50"/>
        <path d="M100 50 L128 30 L155 50" opacity=".6"/>
        <path d="M0 55 H160" opacity=".5"/>
      </svg>
      <p class="serif">${isFuture ? 'Noch unbeschrieben.' : 'Ein stiller Tag.'}</p>
      <p>${isFuture ? 'Plane hier, was an diesem Tag wichtig sein soll.' : 'Füge oben eine Aufgabe hinzu oder lege eine Routine an.'}</p>
    </div>`;
}

function renderWeek(date) {
  const today = todayISO();
  return html`
    <div class="week-grid">
      ${weekDays(date).map((iso, i) => {
        const { items, carried } = tasksForDay(iso, today);
        const list = [...carried, ...items.filter((x) => !x.overdue)]
          .sort((a, b) => slotIndex(a.task.slot) - slotIndex(b.task.slot));
        const s = dayStats(iso, today);
        return html`
          <section class="week-day-card card ${iso === today ? 'is-today' : ''} ${iso < today ? 'is-past' : ''}" data-date="${iso}" aria-labelledby="wd-${iso}">
            <header class="wdc-head">
              <button type="button" class="wdc-title" data-action="select-day" data-date="${iso}" id="wd-${iso}">
                <span class="serif">${WEEKDAYS_LONG[i]}</span>
                <span class="muted small">${formatDE(iso)}</span>
              </button>
              <span class="wdc-count small muted">${s.total ? `${s.done}/${s.total}` : ''}</span>
            </header>
            ${list.length
              ? html`<ul class="task-list" role="list">${list.map((e) => taskRow(e, iso, { compact: true }))}</ul>`
              : html`<p class="small muted wdc-empty">Frei</p>`}
            <button type="button" class="btn btn-ghost btn-sm wdc-add" data-action="open-editor" data-date="${iso}">${icon('plus')}Hinzufügen</button>
          </section>`;
      })}
    </div>`;
}

function renderRoutines() {
  const list = routines();
  return html`
    <div class="routines">
      <div class="row-between routines-head">
        <p class="soft">Wiederkehrende Aufgaben tauchen automatisch an ihren Tagen auf und bilden Serien.</p>
        <button type="button" class="btn btn-primary" data-action="open-editor" data-recurring="1">${icon('plus')}Neue Routine</button>
      </div>
      ${list.length === 0 ? html`
        <div class="empty">
          <p class="serif">Noch keine Routinen.</p>
          <p>Zum Beispiel: Medikamente nehmen (täglich, morgens), Sport (Mo, Mi, Fr), an YouTube arbeiten.</p>
        </div>` : html`
        <ul class="routine-list" role="list">
          ${list.map((task) => {
            const streak = habitStreak(task);
            const slot = SLOTS.find((s) => s.id === (task.slot ?? null));
            return html`
              <li class="routine card card-quiet">
                <div class="routine-main">
                  <span class="routine-title">${task.title}</span>
                  <span class="task-meta">
                    <span class="meta-item">${icon('repeat')}${repeatLabel(task)}</span>
                    <span class="meta-item">${icon('clock')}${slot?.label || 'Jederzeit'}</span>
                    <span class="meta-item">seit ${formatDE(task.date)}</span>
                  </span>
                </div>
                <div class="routine-streak" aria-label="Serie: ${streak.current} aktuell, Bestwert ${streak.best}">
                  <span class="ember ${streak.current ? '' : 'is-cold'}">${icon('ember')}${streak.current}</span>
                  <span class="small muted">Best ${streak.best}</span>
                </div>
                <button type="button" class="icon-btn" data-action="edit-task" data-id="${task.id}" aria-label="${task.title} bearbeiten">${icon('edit')}</button>
              </li>`;
          })}
        </ul>`}
    </div>`;
}

/* ================================================================== */
/* Menü pro Aufgabe                                                    */
/* ================================================================== */
function openTaskMenu(btn, date, redraw) {
  const task = getTask(btn.dataset.id);
  if (!task) return;
  const today = todayISO();
  const items = [{ label: 'Bearbeiten', icon: 'edit', action: () => openEditor({ task, onSaved: redraw }) }];

  if (isRecurring(task)) {
    const { items: dayItems } = tasksForDay(date, today);
    const entry = dayItems.find((x) => x.task.id === task.id);
    items.push({
      label: entry?.skipped ? 'Wieder aufnehmen' : `${relativeName(date) || formatDE(date)} aussetzen`,
      icon: 'skip',
      action: () => {
        const skipped = toggleSkip(task.id, date);
        toast(skipped ? 'Ausgesetzt. Deine Serie bleibt erhalten.' : 'Wieder aufgenommen.');
        redraw();
      },
    });
    items.push({
      label: 'Routine beenden', icon: 'trash', danger: true,
      action: async () => {
        const ok = await confirmDialog(`„${task.title}" taucht dann nicht mehr auf. Dein bisheriger Verlauf und deine XP bleiben erhalten.`, { title: 'Routine beenden?', confirmLabel: 'Beenden', danger: true });
        if (!ok) return;
        const snapshot = { ...task };
        deleteTask(task.id);
        redraw();
        toast('Routine beendet.', { action: 'Rückgängig', onAction: () => { restoreTask(snapshot); redraw(); } });
      },
    });
  } else {
    if (!task.doneDate) {
      if (task.date < today) {
        items.push({ label: 'Auf heute legen', icon: 'today', action: () => { moveTask(task.id, today); redraw(); toast('Liegt jetzt bei heute.'); } });
      }
      items.push({ label: 'Auf morgen verschieben', icon: 'arrowRight', action: () => {
        const target = addDays(date < today ? today : date, 1);
        moveTask(task.id, target); redraw(); toast(`Verschoben auf ${relativeName(target) || formatDE(target)}.`);
      } });
      items.push({ label: 'Anderer Tag …', icon: 'calendar', action: () => openMoveSheet(task, redraw) });
    }
    items.push({
      label: task.date < today && !task.doneDate ? 'Loslassen' : 'Löschen', icon: 'trash', danger: true,
      action: () => {
        const snapshot = { ...task };
        deleteTask(task.id);
        redraw();
        toast(task.date < today && !task.doneDate ? 'Losgelassen.' : 'Gelöscht.', { action: 'Rückgängig', onAction: () => { restoreTask(snapshot); redraw(); } });
      },
    });
  }
  openMenu(btn, items);
}

function openMoveSheet(task, redraw) {
  openSheet({
    title: 'Auf einen anderen Tag',
    body: html`
      <form id="move-form" class="stack">
        <p class="soft">„${task.title}"</p>
        <div class="field">
          <label class="label" for="move-date">Neuer Tag</label>
          <input class="input" type="date" id="move-date" name="date" value="${addDays(todayISO(), 1)}" min="${todayISO()}" required>
        </div>
      </form>`,
    foot: html`<button type="button" class="btn btn-ghost" data-close>Abbrechen</button><button type="submit" form="move-form" class="btn btn-primary">Verschieben</button>`,
    onMount(dialog, close) {
      qs('#move-form', dialog).addEventListener('submit', (e) => {
        e.preventDefault();
        const iso = qs('#move-date', dialog).value;
        if (!isISODate(iso)) return;
        moveTask(task.id, iso);
        close();
        redraw();
        toast(`Verschoben auf ${formatDE(iso)}.`);
      });
    },
  });
}

/* ================================================================== */
/* Editor: neue Aufgabe / bearbeiten                                  */
/* ================================================================== */
export function openEditor({ task = null, date = todayISO(), recurring = false, onSaved } = {}) {
  const isEdit = !!task;
  const state = {
    title: task?.title || '',
    note: task?.note || '',
    type: task ? (task.repeat.type === 'none' ? 'once' : task.repeat.type === 'daily' ? 'daily' : 'weekdays') : (recurring ? 'daily' : 'once'),
    days: task?.repeat?.days ? [...task.repeat.days] : [isoWeekday(date)],
    date: task?.date || date,
    slot: task?.slot ?? null,
  };

  const typeButtons = [
    { id: 'once', label: 'Einmalig' },
    { id: 'daily', label: 'Täglich' },
    { id: 'weekdays', label: 'Wochentage' },
  ];

  openSheet({
    title: isEdit ? 'Aufgabe bearbeiten' : (recurring ? 'Neue Routine' : 'Neue Aufgabe'),
    body: html`
      <form id="task-form" class="task-form" novalidate>
        <div class="field">
          <label class="label" for="tf-title">Was?</label>
          <input class="input" id="tf-title" name="title" value="${state.title}" maxlength="200" required placeholder="z. B. Medikamente nehmen" autocomplete="off">
        </div>

        <div class="field">
          <span class="label" id="tf-type-l">Wiederholung</span>
          <div class="segmented segmented-full" role="group" aria-labelledby="tf-type-l">
            ${typeButtons.map((b) => html`<button type="button" data-type="${b.id}" aria-pressed="${state.type === b.id}">${b.label}</button>`)}
          </div>
        </div>

        <div class="field" data-show="weekdays" ${state.type === 'weekdays' ? '' : 'hidden'}>
          <span class="label" id="tf-days-l">An welchen Tagen?</span>
          <div class="weekday-picker" role="group" aria-labelledby="tf-days-l">
            ${WEEKDAYS_SHORT.map((d, i) => html`<button type="button" data-day="${i + 1}" aria-pressed="${state.days.includes(i + 1)}" aria-label="${WEEKDAYS_LONG[i]}">${d}</button>`)}
          </div>
        </div>

        <div class="field">
          <label class="label" for="tf-date" data-date-label>${state.type === 'once' ? 'Tag' : 'Beginnt am'}</label>
          <input class="input" type="date" id="tf-date" name="date" value="${state.date}" required>
          <span class="hint" data-date-hint>${formatLong(state.date)}</span>
        </div>

        <div class="field">
          <span class="label" id="tf-slot-l">Tageszeit</span>
          <div class="chips" role="group" aria-labelledby="tf-slot-l">
            ${SLOTS.map((s) => html`<button type="button" class="chip" data-slot="${s.id ?? ''}" aria-pressed="${(state.slot ?? null) === s.id}">${s.label}</button>`)}
          </div>
        </div>

        <div class="field">
          <label class="label" for="tf-note">Notiz <span class="muted">(optional)</span></label>
          <textarea class="textarea" id="tf-note" name="note" rows="2" maxlength="2000" placeholder="Warum ist das wichtig?">${state.note}</textarea>
        </div>
        <p class="form-error small" role="alert" hidden></p>
      </form>`,
    foot: html`
      ${isEdit ? html`<button type="button" class="btn btn-danger" data-delete>${isRecurring(task) ? 'Beenden' : 'Löschen'}</button>` : html`<span></span>`}
      <span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-close>Abbrechen</button>
      <button type="submit" form="task-form" class="btn btn-primary">${isEdit ? 'Speichern' : 'Hinzufügen'}</button>`,
    onMount(dialog, close) {
      const form = qs('#task-form', dialog);
      const dateLabel = qs('[data-date-label]', dialog);
      const dateHint = qs('[data-date-hint]', dialog);
      const error = qs('.form-error', dialog);

      form.addEventListener('click', (e) => {
        const typeBtn = e.target.closest('[data-type]');
        if (typeBtn) {
          state.type = typeBtn.dataset.type;
          form.querySelectorAll('[data-type]').forEach((b) => b.setAttribute('aria-pressed', String(b === typeBtn)));
          qs('[data-show="weekdays"]', form).hidden = state.type !== 'weekdays';
          dateLabel.textContent = state.type === 'once' ? 'Tag' : 'Beginnt am';
        }
        const dayBtn = e.target.closest('[data-day]');
        if (dayBtn) {
          const d = Number(dayBtn.dataset.day);
          state.days = state.days.includes(d) ? state.days.filter((x) => x !== d) : [...state.days, d];
          dayBtn.setAttribute('aria-pressed', String(state.days.includes(d)));
        }
        const slotBtn = e.target.closest('[data-slot]');
        if (slotBtn) {
          state.slot = slotBtn.dataset.slot || null;
          form.querySelectorAll('[data-slot]').forEach((b) => b.setAttribute('aria-pressed', String(b === slotBtn)));
        }
      });
      qs('#tf-date', form).addEventListener('input', (e) => {
        if (isISODate(e.target.value)) dateHint.textContent = formatLong(e.target.value);
      });

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const title = qs('#tf-title', form).value.trim();
        const iso = qs('#tf-date', form).value;
        const note = qs('#tf-note', form).value;
        const fail = (msg, field) => { error.textContent = msg; error.hidden = false; field?.focus(); };
        if (!title) return fail('Bitte gib einen Titel ein.', qs('#tf-title', form));
        if (!isISODate(iso)) return fail('Bitte wähle ein gültiges Datum.', qs('#tf-date', form));
        if (state.type === 'weekdays' && state.days.length === 0) return fail('Bitte wähle mindestens einen Wochentag.');
        const repeat = state.type === 'once' ? { type: 'none' } : state.type === 'daily' ? { type: 'daily' } : { type: 'weekdays', days: state.days };

        if (isEdit) {
          updateTask(task.id, { title, note, repeat, date: iso, slot: state.slot });
          toast('Gespeichert.');
        } else {
          addTask({ title, note, repeat, date: iso, slot: state.slot });
          toast(repeat.type === 'none' ? `Geplant für ${relativeName(iso) || formatDE(iso)}.` : 'Routine angelegt.');
        }
        close();
        onSaved?.();
      });

      qs('[data-delete]', dialog)?.addEventListener('click', async () => {
        const recurringTask = isRecurring(task);
        const ok = await confirmDialog(
          recurringTask ? `„${task.title}" taucht dann nicht mehr auf. Dein Verlauf bleibt erhalten.` : `„${task.title}" wird gelöscht.`,
          { title: recurringTask ? 'Routine beenden?' : 'Aufgabe löschen?', confirmLabel: recurringTask ? 'Beenden' : 'Löschen', danger: true });
        if (!ok) return;
        const snapshot = { ...getTask(task.id) };
        deleteTask(task.id);
        close();
        onSaved?.();
        toast(recurringTask ? 'Routine beendet.' : 'Gelöscht.', { action: 'Rückgängig', onAction: () => { restoreTask(snapshot); onSaved?.(); } });
      });
    },
  });
}

export { renderHead as renderTodoHead, taskRow };
