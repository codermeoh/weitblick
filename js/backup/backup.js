/**
 * Backup: alle Daten als JSON exportieren und wieder importieren.
 */
import { storage } from '../core/storage.js';
import { todayISO, formatDE, diffDays, toISO } from '../core/dates.js';

/** Lädt eine JSON-Datei mit allen Daten herunter. */
export function exportBackup() {
  const payload = storage.exportAll();
  const text = JSON.stringify(payload, null, 2);
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `weitblick-backup-${todayISO()}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  storage.update('settings', (s) => { s.lastBackup = new Date().toISOString(); });
  return { bytes: blob.size };
}

/** Liest eine Backup-Datei und liefert Inhalt + Zusammenfassung (ohne zu speichern). */
export async function readBackupFile(file) {
  if (!file) throw new Error('Keine Datei gewählt.');
  if (file.size > 20 * 1024 * 1024) throw new Error('Die Datei ist zu groß für ein Weitblick-Backup.');
  const text = await file.text();
  let payload;
  try { payload = JSON.parse(text); }
  catch { throw new Error('Die Datei ist kein gültiges JSON.'); }
  if (!payload || payload.app !== 'weitblick' || typeof payload.data !== 'object') {
    throw new Error('Diese Datei ist kein Weitblick-Backup.');
  }
  return { payload, summary: summarize(payload) };
}

export function summarize(payload) {
  const d = payload.data || {};
  const tasks = Array.isArray(d.tasks?.items) ? d.tasks.items.filter((t) => !t.deletedAt).length : 0;
  const entries = d.journal?.entries ? Object.values(d.journal.entries).filter((e) => e && e.text && String(e.text).trim()).length : 0;
  const goals = Array.isArray(d.goals?.items) ? d.goals.items.length : 0;
  const exported = typeof payload.exportedAt === 'string' ? payload.exportedAt.slice(0, 10) : null;
  return { tasks, entries, goals, exported: exported ? formatDE(exported) : 'unbekannt' };
}

/** Übernimmt ein gelesenes Backup (überschreibt alle aktuellen Daten). */
export function applyBackup(payload) {
  storage.importAll(payload);
}

/** Tage seit dem letzten Backup (null = noch nie). */
export function daysSinceBackup() {
  const last = storage.peek('settings').lastBackup;
  if (!last) return null;
  return diffDays(toISO(new Date(last)), todayISO());
}
