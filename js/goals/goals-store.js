/**
 * Ziele: Datenlogik.
 *
 * Ziel = {
 *   id, title, why, unit, target, start,
 *   milestones: [{ id, value, label }],
 *   entries:    [{ id, date, amount, note, createdAt }],
 *   createdAt, completedAt, archived
 * }
 * Fortschritt = start + Summe aller Einträge (Einträge dürfen negativ sein).
 */
import { storage } from '../core/storage.js';
import { todayISO, diffDays, addDays } from '../core/dates.js';
import { uid, formatNumber } from '../core/dom.js';

const KEY = 'goals';

export function allGoals() {
  return storage.peek(KEY).items;
}

export function getGoal(id) {
  return allGoals().find((g) => g.id === id) || null;
}

export function currentValue(goal) {
  return (Number(goal.start) || 0) + goal.entries.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
}

export function fraction(goal, value = currentValue(goal)) {
  const span = goal.target - (goal.start || 0);
  if (span <= 0) return 1;
  return Math.max(0, Math.min(1, (value - (goal.start || 0)) / span));
}

export function isComplete(goal) {
  return currentValue(goal) >= goal.target;
}

export function formatValue(value, unit) {
  const n = formatNumber(value, 2);
  if (!unit) return n;
  return `${n} ${unit}`;
}

export function sortedMilestones(goal) {
  return [...goal.milestones].sort((a, b) => a.value - b.value);
}

export function reachedMilestones(goal, value = currentValue(goal)) {
  return sortedMilestones(goal).filter((m) => value >= m.value);
}

export function nextMilestone(goal, value = currentValue(goal)) {
  return sortedMilestones(goal).find((m) => value < m.value) || null;
}

/** Prognose anhand des bisherigen Tempos. */
export function forecast(goal, today = todayISO()) {
  const value = currentValue(goal);
  if (value >= goal.target || goal.entries.length < 2) return null;
  const first = goal.entries.reduce((min, e) => (e.date < min ? e.date : min), goal.entries[0].date);
  const days = Math.max(1, diffDays(first, today) + 1);
  const gained = value - (goal.start || 0);
  const perDay = gained / days;
  if (perDay <= 0) return null;
  const remainingDays = Math.ceil((goal.target - value) / perDay);
  if (remainingDays > 3650) return null;
  return { perDay, perWeek: perDay * 7, date: addDays(today, remainingDays), days: remainingDays };
}

/** Kennzahlen für XP. */
export function goalXPStats() {
  let entries = 0, milestones = 0, completed = 0;
  for (const g of allGoals()) {
    entries += g.entries.length;
    milestones += reachedMilestones(g).length;
    if (isComplete(g)) completed++;
  }
  return { entries, milestones, completed };
}

/* ------------------------------------------------------------------ */
/* Schreiben                                                          */
/* ------------------------------------------------------------------ */
export function defaultMilestones(target, start = 0) {
  const span = target - start;
  const round = (v) => {
    const mag = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.abs(span) || 1)) - 1));
    return Math.round(v / mag) * mag;
  };
  return [
    { id: uid('m'), value: round(start + span * 0.25), label: 'Erster Rastplatz' },
    { id: uid('m'), value: round(start + span * 0.5), label: 'Halber Weg' },
    { id: uid('m'), value: round(start + span * 0.75), label: 'Über der Baumgrenze' },
  ].filter((m, i, arr) => m.value > start && m.value < target && arr.findIndex((x) => x.value === m.value) === i);
}

export function addGoal({ title, why = '', unit = '', target, start = 0, withMilestones = true }) {
  const goal = {
    id: uid('g'),
    title: String(title).trim().slice(0, 120),
    why: String(why || '').trim().slice(0, 600),
    unit: String(unit || '').trim().slice(0, 16),
    target: Number(target),
    start: Number(start) || 0,
    milestones: withMilestones ? defaultMilestones(Number(target), Number(start) || 0) : [],
    entries: [],
    createdAt: new Date().toISOString(),
    completedAt: null,
    archived: false,
  };
  storage.update(KEY, (d) => { d.items.push(goal); }, { source: 'goals' });
  return goal;
}

export function updateGoal(id, changes) {
  storage.update(KEY, (d) => {
    const g = d.items.find((x) => x.id === id);
    if (!g) return;
    if ('title' in changes) g.title = String(changes.title).trim().slice(0, 120) || g.title;
    if ('why' in changes) g.why = String(changes.why || '').trim().slice(0, 600);
    if ('unit' in changes) g.unit = String(changes.unit || '').trim().slice(0, 16);
    if ('target' in changes && Number.isFinite(Number(changes.target))) g.target = Number(changes.target);
    if ('start' in changes && Number.isFinite(Number(changes.start))) g.start = Number(changes.start);
    if ('archived' in changes) g.archived = !!changes.archived;
    syncCompletion(g);
  }, { source: 'goals' });
}

export function deleteGoal(id) {
  let removed = null;
  storage.update(KEY, (d) => {
    removed = d.items.find((x) => x.id === id) || null;
    d.items = d.items.filter((x) => x.id !== id);
  }, { source: 'goals' });
  return removed;
}

export function restoreGoal(goal) {
  storage.update(KEY, (d) => { if (!d.items.some((x) => x.id === goal.id)) d.items.push(goal); }, { source: 'goals' });
}

/**
 * Fortschritt eintragen. Gibt zurück, was sich dadurch verändert hat:
 * { before, after, newMilestones: [...], completedNow }
 */
export function addEntry(goalId, { amount, date = todayISO(), note = '' }) {
  let result = null;
  storage.update(KEY, (d) => {
    const g = d.items.find((x) => x.id === goalId);
    if (!g) return;
    const before = currentValue(g);
    const wasComplete = before >= g.target;
    g.entries.push({
      id: uid('e'),
      date,
      amount: Number(amount),
      note: String(note || '').trim().slice(0, 300),
      createdAt: new Date().toISOString(),
    });
    const after = currentValue(g);
    const newMilestones = sortedMilestones(g).filter((m) => before < m.value && after >= m.value);
    syncCompletion(g);
    result = { before, after, newMilestones, completedNow: !wasComplete && after >= g.target };
  }, { source: 'goals' });
  return result;
}

export function deleteEntry(goalId, entryId) {
  let removed = null;
  storage.update(KEY, (d) => {
    const g = d.items.find((x) => x.id === goalId);
    if (!g) return;
    removed = g.entries.find((e) => e.id === entryId) || null;
    g.entries = g.entries.filter((e) => e.id !== entryId);
    syncCompletion(g);
  }, { source: 'goals' });
  return removed;
}

export function restoreEntry(goalId, entry) {
  storage.update(KEY, (d) => {
    const g = d.items.find((x) => x.id === goalId);
    if (g && !g.entries.some((e) => e.id === entry.id)) { g.entries.push(entry); syncCompletion(g); }
  }, { source: 'goals' });
}

export function addMilestone(goalId, { value, label }) {
  storage.update(KEY, (d) => {
    const g = d.items.find((x) => x.id === goalId);
    if (!g) return;
    g.milestones.push({ id: uid('m'), value: Number(value), label: String(label || '').trim().slice(0, 60) });
  }, { source: 'goals' });
}

export function deleteMilestone(goalId, milestoneId) {
  storage.update(KEY, (d) => {
    const g = d.items.find((x) => x.id === goalId);
    if (g) g.milestones = g.milestones.filter((m) => m.id !== milestoneId);
  }, { source: 'goals' });
}

function syncCompletion(g) {
  const done = currentValue(g) >= g.target;
  if (done && !g.completedAt) g.completedAt = new Date().toISOString();
  if (!done) g.completedAt = null;
}
