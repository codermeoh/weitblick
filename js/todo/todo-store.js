/**
 * Aufgaben: Datenlogik (ohne Oberfläche).
 *
 * Aufgabe = {
 *   id, title, note,
 *   repeat: { type: 'none' } | { type: 'daily' } | { type: 'weekdays', days: [1..7] },
 *   date:     ISO – bei einmaligen Aufgaben der geplante Tag, bei wiederkehrenden der Starttag
 *   slot:     'morning' | 'day' | 'evening' | null   (Tageszeit, optional)
 *   doneDate: ISO | null  (nur einmalige Aufgaben: Tag, an dem sie erledigt wurde)
 *   createdAt, deletedAt (weiches Löschen, damit Verlauf & XP erhalten bleiben), order
 * }
 * completions[ISO][taskId] = Zeitstempel   – erledigt an diesem Tag
 * skips[ISO][taskId] = true                – bewusst ausgesetzt (bricht keine Serie)
 */
import { storage } from '../core/storage.js';
import { todayISO, isoWeekday, diffDays, addDays } from '../core/dates.js';
import { uid } from '../core/dom.js';

export const SLOTS = [
  { id: 'morning', label: 'Morgens' },
  { id: 'day', label: 'Tagsüber' },
  { id: 'evening', label: 'Abends' },
  { id: null, label: 'Jederzeit' },
];

const KEY = 'tasks';

export function isRecurring(task) {
  return task.repeat && task.repeat.type !== 'none';
}

/** Findet eine wiederkehrende Aufgabe an diesem Tag statt? */
export function occursOn(task, iso) {
  if (!isRecurring(task)) return false;
  if (iso < task.date) return false;
  if (task.deletedAt && iso >= task.deletedAt.slice(0, 10)) return false;
  if (task.repeat.type === 'daily') return true;
  if (task.repeat.type === 'weekdays') return (task.repeat.days || []).includes(isoWeekday(iso));
  return false;
}

export function repeatLabel(task) {
  if (!isRecurring(task)) return '';
  if (task.repeat.type === 'daily') return 'Täglich';
  const names = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const days = [...(task.repeat.days || [])].sort();
  if (days.length === 7) return 'Täglich';
  if (days.join() === '1,2,3,4,5') return 'Werktags';
  if (days.join() === '6,7') return 'Am Wochenende';
  return days.map((d) => names[d - 1]).join(', ');
}

/* ------------------------------------------------------------------ */
/* Lesen                                                              */
/* ------------------------------------------------------------------ */
export function getData() {
  return storage.peek(KEY);
}

export function getTask(id) {
  return getData().items.find((t) => t.id === id) || null;
}

export function isDone(data, taskId, iso) {
  return !!data.completions[iso]?.[taskId];
}

export function isSkipped(data, taskId, iso) {
  return !!data.skips[iso]?.[taskId];
}

/**
 * Alle Aufgaben eines Tages, aufbereitet für die Anzeige.
 * Liefert { items: [...], carried: [...] }.
 * carried = unerledigte einmalige Aufgaben aus der Vergangenheit (nur „heute").
 */
export function tasksForDay(iso, today = todayISO()) {
  const data = getData();
  const items = [];
  const carried = [];

  for (const task of data.items) {
    if (isRecurring(task)) {
      const done = isDone(data, task.id, iso);
      // Gelöschte Gewohnheiten erscheinen nur noch an Tagen, an denen sie erledigt wurden
      if (occursOn(task, iso) || (done && task.deletedAt)) {
        items.push({ task, done, skipped: isSkipped(data, task.id, iso), recurring: true });
      }
    } else {
      if (task.deletedAt) continue;
      if (task.doneDate) {
        if (task.doneDate === iso) items.push({ task, done: true, recurring: false, carriedFrom: task.date !== iso ? task.date : null });
      } else if (task.date === iso) {
        items.push({ task, done: false, recurring: false, overdue: iso < today });
      } else if (iso === today && task.date < today) {
        carried.push({ task, done: false, recurring: false, carriedFrom: task.date });
      }
    }
  }

  const sortFn = (a, b) => (a.task.order ?? 0) - (b.task.order ?? 0) || a.task.createdAt.localeCompare(b.task.createdAt);
  items.sort(sortFn);
  carried.sort((a, b) => a.task.date.localeCompare(b.task.date) || sortFn(a, b));
  return { items, carried };
}

/** Kennzahlen eines Tages (für Wochenleiste & Fortschritt). Ausgesetzte zählen nicht. */
export function dayStats(iso, today = todayISO()) {
  const { items, carried } = tasksForDay(iso, today);
  const relevant = [...items, ...carried].filter((x) => !x.skipped && !(x.overdue));
  const done = relevant.filter((x) => x.done).length;
  return { total: relevant.length, done };
}

/** Alle aktiven wiederkehrenden Aufgaben (Routinen). */
export function routines() {
  return getData().items
    .filter((t) => isRecurring(t) && !t.deletedAt)
    .sort((a, b) => slotIndex(a.slot) - slotIndex(b.slot) || (a.order ?? 0) - (b.order ?? 0));
}

export function slotIndex(slot) {
  const i = SLOTS.findIndex((s) => s.id === (slot ?? null));
  return i === -1 ? SLOTS.length : i;
}

/** Anzahl aller Erledigungen (für XP). */
export function totalCompletions() {
  const data = getData();
  let n = 0;
  for (const day of Object.values(data.completions)) n += Object.keys(day).length;
  return n;
}

/* ------------------------------------------------------------------ */
/* Schreiben                                                          */
/* ------------------------------------------------------------------ */
export function addTask({ title, note = '', repeat = { type: 'none' }, date = todayISO(), slot = null }) {
  const clean = String(title || '').trim();
  if (!clean) return null;
  const task = {
    id: uid('t'),
    title: clean.slice(0, 200),
    note: String(note || '').trim().slice(0, 2000),
    repeat: normalizeRepeat(repeat),
    date,
    slot: slot || null,
    doneDate: null,
    createdAt: new Date().toISOString(),
    deletedAt: null,
    order: Date.now(),
  };
  storage.update(KEY, (d) => { d.items.push(task); }, { source: 'todo' });
  return task;
}

export function updateTask(id, changes) {
  storage.update(KEY, (d) => {
    const task = d.items.find((t) => t.id === id);
    if (!task) return;
    if ('title' in changes) task.title = String(changes.title).trim().slice(0, 200) || task.title;
    if ('note' in changes) task.note = String(changes.note || '').trim().slice(0, 2000);
    if ('repeat' in changes) task.repeat = normalizeRepeat(changes.repeat);
    if ('date' in changes && changes.date) task.date = changes.date;
    if ('slot' in changes) task.slot = changes.slot || null;
  }, { source: 'todo' });
}

function normalizeRepeat(repeat) {
  if (!repeat || repeat.type === 'none') return { type: 'none' };
  if (repeat.type === 'daily') return { type: 'daily' };
  const days = [...new Set((repeat.days || []).map(Number).filter((d) => d >= 1 && d <= 7))].sort();
  if (days.length === 0) return { type: 'none' };
  if (days.length === 7) return { type: 'daily' };
  return { type: 'weekdays', days };
}

/** Erledigt-Status umschalten. Gibt den neuen Status zurück. */
export function toggleDone(id, iso, source = 'todo-check') {
  let nowDone = false;
  storage.update(KEY, (d) => {
    const task = d.items.find((t) => t.id === id);
    if (!task) return;
    d.completions[iso] = d.completions[iso] || {};
    if (isRecurring(task)) {
      if (d.completions[iso][id]) delete d.completions[iso][id];
      else { d.completions[iso][id] = Date.now(); nowDone = true; }
      if (d.skips[iso]) delete d.skips[iso][id];
    } else {
      if (task.doneDate) {
        // Rückgängig: Erledigung am Tag der Erledigung entfernen
        if (d.completions[task.doneDate]) delete d.completions[task.doneDate][id];
        task.doneDate = null;
      } else {
        task.doneDate = iso;
        d.completions[iso][id] = Date.now();
        nowDone = true;
      }
    }
    cleanupDay(d, iso);
  }, { source });
  return nowDone;
}

/** Wiederkehrende Aufgabe für einen Tag aussetzen (oder wieder aufnehmen). */
export function toggleSkip(id, iso) {
  let skipped = false;
  storage.update(KEY, (d) => {
    d.skips[iso] = d.skips[iso] || {};
    if (d.skips[iso][id]) delete d.skips[iso][id];
    else {
      d.skips[iso][id] = true;
      skipped = true;
      if (d.completions[iso]) delete d.completions[iso][id];
    }
    cleanupDay(d, iso);
  }, { source: 'todo' });
  return skipped;
}

/** Einmalige Aufgabe auf einen anderen Tag legen. */
export function moveTask(id, iso) {
  updateTask(id, { date: iso });
}

export function deleteTask(id) {
  storage.update(KEY, (d) => {
    const task = d.items.find((t) => t.id === id);
    if (!task) return;
    if (isRecurring(task)) {
      // Gewohnheit beenden: Verlauf bleibt für Serien und XP erhalten
      task.deletedAt = new Date().toISOString();
    } else if (task.doneDate) {
      task.deletedAt = new Date().toISOString();
    } else {
      d.items = d.items.filter((t) => t.id !== id);
    }
  }, { source: 'todo' });
}

/** Löschen rückgängig machen */
export function restoreTask(snapshot) {
  storage.update(KEY, (d) => {
    const idx = d.items.findIndex((t) => t.id === snapshot.id);
    if (idx >= 0) d.items[idx] = snapshot;
    else d.items.push(snapshot);
  }, { source: 'todo' });
}

function cleanupDay(d, iso) {
  if (d.completions[iso] && Object.keys(d.completions[iso]).length === 0) delete d.completions[iso];
  if (d.skips[iso] && Object.keys(d.skips[iso]).length === 0) delete d.skips[iso];
}

/* ------------------------------------------------------------------ */
/* Serien (Streaks)                                                   */
/* ------------------------------------------------------------------ */

/**
 * Serie einer Gewohnheit: aufeinanderfolgende geplante Tage, die erledigt
 * (oder bewusst ausgesetzt) wurden. Ein noch offener heutiger Tag bricht
 * die Serie nicht. Liefert { current, best }.
 */
export function habitStreak(task, today = todayISO()) {
  const data = getData();
  const start = task.date;
  if (!start || start > today) return { current: 0, best: 0 };
  const end = task.deletedAt ? addDays(task.deletedAt.slice(0, 10), -1) : today;
  const span = Math.min(diffDays(start, end), 3650);

  let best = 0, run = 0;
  for (let i = 0; i <= span; i++) {
    const iso = addDays(start, i);
    if (!occursOn(task, iso)) continue;
    if (isDone(data, task.id, iso)) { run++; best = Math.max(best, run); }
    else if (isSkipped(data, task.id, iso)) { /* zählt weder dazu noch bricht es */ }
    else if (iso === today) { /* heute noch offen */ }
    else run = 0;
  }
  return { current: run, best };
}

/** Gesamtserie: Tage in Folge, an denen alle geplanten Gewohnheiten erledigt wurden. */
export function allHabitsStreak(today = todayISO()) {
  const data = getData();
  const habits = data.items.filter(isRecurring);
  if (habits.length === 0) return { current: 0, best: 0 };
  const first = habits.reduce((min, t) => (t.date < min ? t.date : min), today);
  const span = Math.min(diffDays(first, today), 3650);

  let best = 0, run = 0;
  for (let i = 0; i <= span; i++) {
    const iso = addDays(first, i);
    const due = habits.filter((t) => occursOn(t, iso) && !isSkipped(data, t.id, iso));
    if (due.length === 0) continue;
    const allDone = due.every((t) => isDone(data, t.id, iso));
    if (allDone) { run++; best = Math.max(best, run); }
    else if (iso !== today) run = 0;
  }
  return { current: run, best };
}
