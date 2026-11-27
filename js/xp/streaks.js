/**
 * Serien (Streaks) für Routinen und Logbuch an einem Ort gebündelt.
 */
import { todayISO, addDays } from '../core/dates.js';
import { routines, habitStreak, allHabitsStreak, getData, occursOn, isDone, isSkipped } from '../todo/todo-store.js';
import { journalStreak, hasEntry } from '../journal/journal-store.js';

export function allStreaks(today = todayISO()) {
  return {
    habits: allHabitsStreak(today),
    journal: journalStreak(today),
    perHabit: routines().map((task) => ({ task, ...habitStreak(task, today) })),
  };
}

/**
 * Verlauf der letzten n Tage für eine Gewohnheit:
 * 'done' | 'skipped' | 'missed' | 'open' (heute offen) | 'none' (nicht geplant)
 */
export function habitHistory(task, days = 14, today = todayISO()) {
  const data = getData();
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const iso = addDays(today, -i);
    let state = 'none';
    if (occursOn(task, iso)) {
      if (isDone(data, task.id, iso)) state = 'done';
      else if (isSkipped(data, task.id, iso)) state = 'skipped';
      else state = iso === today ? 'open' : 'missed';
    }
    out.push({ iso, state });
  }
  return out;
}

export function journalHistory(days = 14, today = todayISO()) {
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const iso = addDays(today, -i);
    out.push({ iso, state: hasEntry(iso) ? 'done' : iso === today ? 'open' : 'missed' });
  }
  return out;
}
