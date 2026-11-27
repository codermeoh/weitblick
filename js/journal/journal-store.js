/**
 * Erkenntnis-Journal (Logbuch): Datenlogik.
 *
 * entries[ISO] = { date, text, mood (1–5 | null), tags: [], favorite, createdAt, updatedAt }
 * weekly['2026-W48'] = { text, createdAt, updatedAt }   – Wochenrückblick
 * tags = Liste der verfügbaren Tags
 */
import { storage } from '../core/storage.js';
import { todayISO, addDays, diffDays, isoWeek, startOfWeek } from '../core/dates.js';

const KEY = 'journal';

export function journal() {
  return storage.peek(KEY);
}

export function getEntry(iso) {
  return journal().entries[iso] || null;
}

export function hasEntry(iso) {
  const e = journal().entries[iso];
  return !!(e && e.text && e.text.trim());
}

/** Alle Einträge, neueste zuerst. */
export function allEntries() {
  return Object.values(journal().entries)
    .filter((e) => e.text && e.text.trim())
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function allTags() {
  return journal().tags;
}

/* ------------------------------------------------------------------ */
/* Schreiben                                                          */
/* ------------------------------------------------------------------ */
export function saveEntry(iso, { text, mood, tags }) {
  storage.update(KEY, (d) => {
    const now = new Date().toISOString();
    const prev = d.entries[iso];
    const next = {
      date: iso,
      text: text !== undefined ? String(text).slice(0, 20000) : (prev?.text || ''),
      mood: mood !== undefined ? (mood ? Number(mood) : null) : (prev?.mood ?? null),
      tags: tags !== undefined ? [...new Set(tags)] : (prev?.tags || []),
      favorite: prev?.favorite || false,
      createdAt: prev?.createdAt || now,
      updatedAt: now,
    };
    if (!next.text.trim() && !next.mood && next.tags.length === 0 && !next.favorite) delete d.entries[iso];
    else d.entries[iso] = next;
  }, { source: 'journal' });
}

export function toggleFavorite(iso) {
  let fav = false;
  storage.update(KEY, (d) => {
    const e = d.entries[iso];
    if (!e) return;
    e.favorite = !e.favorite;
    fav = e.favorite;
  }, { source: 'journal' });
  return fav;
}

export function deleteEntry(iso) {
  let removed = null;
  storage.update(KEY, (d) => {
    removed = d.entries[iso] || null;
    delete d.entries[iso];
  }, { source: 'journal' });
  return removed;
}

export function restoreEntry(entry) {
  storage.update(KEY, (d) => { d.entries[entry.date] = entry; }, { source: 'journal' });
}

export function addTag(name) {
  const clean = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 32);
  if (!clean) return null;
  storage.update(KEY, (d) => {
    if (!d.tags.some((t) => t.toLowerCase() === clean.toLowerCase())) d.tags.push(clean);
  }, { source: 'journal' });
  return journal().tags.find((t) => t.toLowerCase() === clean.toLowerCase());
}

export function removeTag(name) {
  storage.update(KEY, (d) => { d.tags = d.tags.filter((t) => t !== name); }, { source: 'journal' });
}

/* ------------------------------------------------------------------ */
/* Suche & Auswahl                                                    */
/* ------------------------------------------------------------------ */
/**
 * Archivsuche. filter = { q, tags: [], from, to, mood, favorites }
 * Mehrere Tags: Eintrag muss alle enthalten.
 */
export function searchEntries({ q = '', tags = [], from = '', to = '', mood = null, favorites = false } = {}) {
  const words = normalize(q).split(/\s+/).filter(Boolean);
  return allEntries().filter((e) => {
    if (from && e.date < from) return false;
    if (to && e.date > to) return false;
    if (mood && e.mood !== Number(mood)) return false;
    if (favorites && !e.favorite) return false;
    if (tags.length && !tags.every((t) => e.tags.includes(t))) return false;
    if (words.length) {
      const hay = normalize(`${e.text} ${e.tags.join(' ')}`);
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

export function normalize(text) {
  return String(text).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export function favorites() {
  return allEntries().filter((e) => e.favorite);
}

/** Zufällige frühere Erkenntnis (Kompass-Sätze werden bevorzugt). */
export function randomPastEntry(today = todayISO(), avoid = null) {
  const past = allEntries().filter((e) => e.date < today && e.date !== avoid);
  if (!past.length) return null;
  const pool = past.flatMap((e) => (e.favorite ? [e, e, e] : [e]));
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Einträge von genau heute vor einem Monat / einem Jahr. */
export function echoes(today = todayISO()) {
  const out = [];
  const [y, m, d] = today.split('-');
  const yearAgo = `${Number(y) - 1}-${m}-${d}`;
  const monthDate = new Date(Number(y), Number(m) - 2, Number(d), 12);
  const monthAgo = `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, '0')}-${String(monthDate.getDate()).padStart(2, '0')}`;
  if (hasEntry(yearAgo)) out.push({ label: 'Vor einem Jahr', entry: getEntry(yearAgo) });
  if (hasEntry(monthAgo)) out.push({ label: 'Vor einem Monat', entry: getEntry(monthAgo) });
  return out;
}

/* ------------------------------------------------------------------ */
/* Serie & Wochenrückblick                                            */
/* ------------------------------------------------------------------ */
export function journalStreak(today = todayISO()) {
  const dates = new Set(allEntries().map((e) => e.date));
  let current = 0;
  let day = dates.has(today) ? today : addDays(today, -1);
  while (dates.has(day)) { current++; day = addDays(day, -1); }

  let best = 0, run = 0, prev = null;
  for (const d of [...dates].sort()) {
    run = prev && diffDays(prev, d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return { current, best: Math.max(best, current) };
}

export function weekKey(iso) {
  return isoWeek(iso).key;
}

export function getWeekly(iso) {
  return journal().weekly[weekKey(iso)] || null;
}

export function saveWeekly(iso, text) {
  const key = weekKey(iso);
  storage.update(KEY, (d) => {
    const now = new Date().toISOString();
    const clean = String(text || '').slice(0, 10000);
    if (!clean.trim()) { delete d.weekly[key]; return; }
    d.weekly[key] = { text: clean, weekStart: startOfWeek(iso), createdAt: d.weekly[key]?.createdAt || now, updatedAt: now };
  }, { source: 'journal' });
}

/** Kennzahlen für XP. */
export function journalXPStats() {
  return {
    entries: allEntries().length,
    weekly: Object.values(journal().weekly).filter((w) => w.text && w.text.trim()).length,
  };
}
