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
import { linkBucketGoal, markBucketDone } from '../bucket/bucket-store.js';

const KEY = 'goals';

export function allGoals() {
  return storage.peek(KEY).items;
}

export function getGoal(id) {
  return allGoals().find((g) => g.id === id) || null;
}

/** Etappenziel: besteht aus Zwischenzielen statt aus einem Zahlenwert. */
export function isStageGoal(goal) {
  return goal.kind === 'stages';
}

export function stages(goal) {
  return Array.isArray(goal.stages) ? goal.stages : [];
}

/** Stand einer Etappe mit eigenem Zahlenwert */
export function stageValue(stage) {
  return (stage.entries || []).reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
}

/** Anteil einer Etappe (0…1): abgehakt = 1, sonst Zahlenfortschritt */
export function stageFraction(stage) {
  if (stage.done) return 1;
  if (stage.target > 0) return Math.max(0, Math.min(1, stageValue(stage) / stage.target));
  return 0;
}

export function doneStages(goal) {
  return stages(goal).filter((s) => s.done).length;
}

export function currentValue(goal) {
  if (isStageGoal(goal)) return doneStages(goal);
  return (Number(goal.start) || 0) + goal.entries.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
}

export function fraction(goal, value = currentValue(goal)) {
  if (isStageGoal(goal)) {
    const list = stages(goal);
    if (!list.length) return 0;
    return list.reduce((sum, s) => sum + stageFraction(s), 0) / list.length;
  }
  const span = goal.target - (goal.start || 0);
  if (span <= 0) return 1;
  return Math.max(0, Math.min(1, (value - (goal.start || 0)) / span));
}

export function isComplete(goal) {
  if (isStageGoal(goal)) {
    const list = stages(goal);
    return list.length > 0 && list.every((s) => s.done);
  }
  return currentValue(goal) >= goal.target;
}

/** Kurzer Fortschrittstext für Karten: „120 € von 200 €" bzw. „2 von 5 Etappen" */
export function progressText(goal) {
  if (isStageGoal(goal)) return `${doneStages(goal)} von ${stages(goal).length} Etappen`;
  return `${formatValue(currentValue(goal), goal.unit)} von ${formatValue(goal.target, goal.unit)}`;
}

/** Nächste offene Etappe */
export function nextStage(goal) {
  return stages(goal).find((s) => !s.done) || null;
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
  if (isStageGoal(goal)) return null;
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
  let entries = 0, milestones = 0, completed = 0, stagesDone = 0;
  for (const g of allGoals()) {
    entries += g.entries.length;
    for (const s of stages(g)) entries += (s.entries || []).length;
    milestones += reachedMilestones(g).length;
    stagesDone += doneStages(g);
    if (isComplete(g)) completed++;
  }
  return { entries, milestones, completed, stages: stagesDone };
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

/**
 * Neues Ziel. kind: 'number' (Zahlenwert) oder 'stages' (Etappen).
 * stageTitles: Liste von Etappen-Titeln für Etappenziele.
 * bucketId: Verknüpfung mit einem Bucket-List-Eintrag.
 */
export function addGoal({ title, why = '', unit = '', target, start = 0, withMilestones = true, kind = 'number', stageTitles = [], bucketId = null }) {
  const isStages = kind === 'stages';
  const goal = {
    id: uid('g'),
    kind: isStages ? 'stages' : 'number',
    title: String(title).trim().slice(0, 120),
    why: String(why || '').trim().slice(0, 600),
    unit: isStages ? '' : String(unit || '').trim().slice(0, 16),
    target: isStages ? null : Number(target),
    start: isStages ? 0 : Number(start) || 0,
    milestones: !isStages && withMilestones ? defaultMilestones(Number(target), Number(start) || 0) : [],
    stages: isStages ? stageTitles.map((t) => newStage({ title: t })).filter((s) => s.title) : [],
    entries: [],
    bucketId: bucketId || null,
    createdAt: new Date().toISOString(),
    completedAt: null,
    archived: false,
  };
  storage.update(KEY, (d) => { d.items.push(goal); }, { source: 'goals' });
  if (bucketId) linkBucketGoal(bucketId, goal.id);
  return goal;
}

function newStage({ title, target = null, unit = '', bucketId = null }) {
  return {
    id: uid('s'),
    title: String(title || '').trim().slice(0, 120),
    target: Number(target) > 0 ? Number(target) : null,
    unit: String(unit || '').trim().slice(0, 16),
    entries: [],
    done: false,
    doneDate: null,
    bucketId: bucketId || null,
  };
}

/* ------------------------------------------------------------------ */
/* Etappen                                                            */
/* ------------------------------------------------------------------ */
function withStage(goalId, stageId, fn) {
  let result = null;
  storage.update(KEY, (d) => {
    const g = d.items.find((x) => x.id === goalId);
    const s = g && stages(g).find((x) => x.id === stageId);
    if (!g || !s) return;
    const wasComplete = isComplete(g);
    const wasDone = s.done;
    fn(s, g);
    // Etappe mit Zahl: automatisch erreicht, sobald der Zielwert voll ist
    if (s.target > 0 && !s.done && stageValue(s) >= s.target) { s.done = true; s.doneDate = todayISO(); }
    const completedNow = !wasComplete && isComplete(g);
    syncCompletion(g);
    result = { stage: { ...s }, goal: g, stageDoneNow: !wasDone && s.done, stageUndone: wasDone && !s.done, completedNow };
  }, { source: 'goals' });
  return result;
}

export function addStage(goalId, data) {
  const stage = newStage(data);
  if (!stage.title) return null;
  storage.update(KEY, (d) => {
    const g = d.items.find((x) => x.id === goalId);
    if (!g) return;
    g.stages = [...stages(g), stage];
    syncCompletion(g);
  }, { source: 'goals' });
  if (data.bucketId) linkBucketGoal(data.bucketId, goalId);
  return stage;
}

export function updateStage(goalId, stageId, changes) {
  return withStage(goalId, stageId, (s) => {
    if ('title' in changes) s.title = String(changes.title).trim().slice(0, 120) || s.title;
    if ('target' in changes) s.target = Number(changes.target) > 0 ? Number(changes.target) : null;
    if ('unit' in changes) s.unit = String(changes.unit || '').trim().slice(0, 16);
  });
}

export function toggleStage(goalId, stageId) {
  return withStage(goalId, stageId, (s) => {
    s.done = !s.done;
    s.doneDate = s.done ? todayISO() : null;
  });
}

export function addStageEntry(goalId, stageId, { amount, date = todayISO() }) {
  return withStage(goalId, stageId, (s) => {
    s.entries = [...(s.entries || []), { id: uid('e'), date, amount: Number(amount), note: '', createdAt: new Date().toISOString() }];
  });
}

export function deleteStage(goalId, stageId) {
  let removed = null;
  storage.update(KEY, (d) => {
    const g = d.items.find((x) => x.id === goalId);
    if (!g) return;
    removed = stages(g).find((s) => s.id === stageId) || null;
    g.stages = stages(g).filter((s) => s.id !== stageId);
    syncCompletion(g);
  }, { source: 'goals' });
  return removed;
}

export function restoreStage(goalId, stage, index) {
  storage.update(KEY, (d) => {
    const g = d.items.find((x) => x.id === goalId);
    if (!g || stages(g).some((s) => s.id === stage.id)) return;
    const list = [...stages(g)];
    list.splice(Math.min(index ?? list.length, list.length), 0, stage);
    g.stages = list;
    syncCompletion(g);
  }, { source: 'goals' });
}

export function moveStage(goalId, stageId, delta) {
  storage.update(KEY, (d) => {
    const g = d.items.find((x) => x.id === goalId);
    if (!g) return;
    const list = [...stages(g)];
    const i = list.findIndex((s) => s.id === stageId);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    g.stages = list;
  }, { source: 'goals' });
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
  const done = isComplete(g);
  if (done && !g.completedAt) {
    g.completedAt = new Date().toISOString();
    // Verknüpfter Bucket-List-Eintrag gilt dann ebenfalls als erlebt
    if (g.bucketId) {
      const bucketId = g.bucketId;
      queueMicrotask(() => markBucketDone(bucketId));
    }
  }
  if (!done) g.completedAt = null;
}
