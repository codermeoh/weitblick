/**
 * Bucket List: Datenlogik.
 *
 * Eintrag = { id, title, note, category, createdAt, doneDate, goalId, order }
 * goalId verknüpft den Eintrag mit einem Ziel (Zum Ziel gemacht).
 */
import { storage } from '../core/storage.js';
import { todayISO } from '../core/dates.js';
import { uid } from '../core/dom.js';

const KEY = 'bucket';

export function bucket() {
  return storage.peek(KEY);
}

export function allItems() {
  return bucket().items;
}

export function getItem(id) {
  return allItems().find((x) => x.id === id) || null;
}

export function openItems() {
  return allItems().filter((x) => !x.doneDate).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export function doneItems() {
  return allItems().filter((x) => x.doneDate).sort((a, b) => b.doneDate.localeCompare(a.doneDate));
}

export function categories() {
  return bucket().categories;
}

export function addItem({ title, note = '', category = '' }) {
  const clean = String(title || '').trim();
  if (!clean) return null;
  const item = {
    id: uid('b'),
    title: clean.slice(0, 160),
    note: String(note || '').trim().slice(0, 1000),
    category: String(category || '').trim().slice(0, 32),
    createdAt: new Date().toISOString(),
    doneDate: null,
    goalId: null,
    order: Date.now(),
  };
  storage.update(KEY, (d) => { d.items.push(item); }, { source: 'bucket' });
  return item;
}

export function updateItem(id, changes) {
  storage.update(KEY, (d) => {
    const item = d.items.find((x) => x.id === id);
    if (!item) return;
    if ('title' in changes) item.title = String(changes.title).trim().slice(0, 160) || item.title;
    if ('note' in changes) item.note = String(changes.note || '').trim().slice(0, 1000);
    if ('category' in changes) item.category = String(changes.category || '').trim().slice(0, 32);
  }, { source: 'bucket' });
}

/** Erlebt / wieder offen. Gibt den neuen Zustand zurück. */
export function toggleItem(id, date = todayISO()) {
  let done = false;
  storage.update(KEY, (d) => {
    const item = d.items.find((x) => x.id === id);
    if (!item) return;
    item.doneDate = item.doneDate ? null : date;
    done = !!item.doneDate;
  }, { source: 'bucket' });
  return done;
}

/** Wird aufgerufen, wenn ein verknüpftes Ziel erreicht ist. */
export function markBucketDone(id) {
  const item = getItem(id);
  if (!item || item.doneDate) return;
  storage.update(KEY, (d) => {
    const x = d.items.find((i) => i.id === id);
    if (x && !x.doneDate) x.doneDate = todayISO();
  }, { source: 'bucket' });
}

export function linkBucketGoal(id, goalId) {
  storage.update(KEY, (d) => {
    const x = d.items.find((i) => i.id === id);
    if (x) x.goalId = goalId;
  }, { source: 'bucket' });
}

export function deleteItem(id) {
  let removed = null;
  storage.update(KEY, (d) => {
    removed = d.items.find((x) => x.id === id) || null;
    d.items = d.items.filter((x) => x.id !== id);
  }, { source: 'bucket' });
  return removed;
}

export function restoreItem(item) {
  storage.update(KEY, (d) => { if (!d.items.some((x) => x.id === item.id)) d.items.push(item); }, { source: 'bucket' });
}

export function addCategory(name) {
  const clean = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 32);
  if (!clean) return null;
  storage.update(KEY, (d) => {
    if (!d.categories.some((c) => c.toLowerCase() === clean.toLowerCase())) d.categories.push(clean);
  }, { source: 'bucket' });
  return categories().find((c) => c.toLowerCase() === clean.toLowerCase());
}

export function bucketXPStats() {
  return { done: allItems().filter((x) => x.doneDate).length };
}
