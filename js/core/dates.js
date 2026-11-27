/**
 * Datums-Hilfen.
 * Intern immer ISO (JJJJ-MM-TT, lokale Zeit), Anzeige als TT.MM.JJJJ.
 */

const pad = (n) => String(n).padStart(2, '0');

export const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const WEEKDAYS_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

/** Date → ISO-Datum (lokal). */
export function toISO(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** ISO-Datum → Date (lokal, 12:00 Uhr, damit Zeitumstellungen nicht stören). */
export function fromISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function isISODate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return toISO(fromISO(value)) === value;
}

/** Heutiges Datum als ISO. Der Tag beginnt um Mitternacht. */
export function todayISO() {
  return toISO(new Date());
}

export function addDays(iso, days) {
  const d = fromISO(iso);
  d.setDate(d.getDate() + days);
  return toISO(d);
}

export function addMonths(iso, months) {
  const d = fromISO(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toISO(d);
}

/** Ganze Tage von a nach b (b − a). */
export function diffDays(a, b) {
  return Math.round((fromISO(b) - fromISO(a)) / 86400000);
}

/** Wochentag nach ISO: 1 = Montag … 7 = Sonntag. */
export function isoWeekday(iso) {
  const day = fromISO(iso).getDay();
  return day === 0 ? 7 : day;
}

/** Montag der Woche, in der das Datum liegt. */
export function startOfWeek(iso) {
  return addDays(iso, 1 - isoWeekday(iso));
}

/** Die sieben Tage (Mo–So) der Woche. */
export function weekDays(iso) {
  const start = startOfWeek(iso);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** ISO-Kalenderwoche, z. B. { year: 2026, week: 48, key: '2026-W48' }. */
export function isoWeek(iso) {
  const d = fromISO(iso);
  d.setDate(d.getDate() + 4 - (d.getDay() || 7));
  const yearStart = new Date(d.getFullYear(), 0, 1, 12);
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return { year: d.getFullYear(), week, key: `${d.getFullYear()}-W${pad(week)}` };
}

/** Anzeige: TT.MM.JJJJ */
export function formatDE(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

/** Anzeige kurz: TT.MM. */
export function formatShort(iso) {
  const [, m, d] = iso.split('-');
  return `${d}.${m}.`;
}

/** Anzeige lang: Freitag, 27. November 2026 */
export function formatLong(iso, { weekday = true, year = true } = {}) {
  const d = fromISO(iso);
  const parts = [];
  if (weekday) parts.push(WEEKDAYS_LONG[isoWeekday(iso) - 1] + ',');
  parts.push(`${d.getDate()}. ${MONTHS[d.getMonth()]}`);
  if (year) parts.push(String(d.getFullYear()));
  return parts.join(' ');
}

/** Relativer Name, falls naheliegend: Heute, Gestern, Morgen … */
export function relativeName(iso, today = todayISO()) {
  const diff = diffDays(today, iso);
  if (diff === 0) return 'Heute';
  if (diff === -1) return 'Gestern';
  if (diff === 1) return 'Morgen';
  if (diff === -2) return 'Vorgestern';
  if (diff === 2) return 'Übermorgen';
  return null;
}

/** Eingabe TT.MM.JJJJ (auch T.M.JJ) → ISO oder null. */
export function parseDE(text) {
  const m = String(text).trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/);
  if (!m) return null;
  let year = Number(m[3]);
  if (year < 100) year += 2000;
  const iso = `${year}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
  return isISODate(iso) ? iso : null;
}

/** Monatsraster für Kalender: Wochen (Mo–So), Tage außerhalb des Monats = null. */
export function monthMatrix(year, monthIndex) {
  const first = toISO(new Date(year, monthIndex, 1, 12));
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const offset = isoWeekday(first) - 1;
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(toISO(new Date(year, monthIndex, d, 12)));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Monatsname mit Jahr: November 2026 */
export function monthLabel(year, monthIndex) {
  return `${MONTHS[monthIndex]} ${year}`;
}

/** Bereich von ISO-Daten (inklusive). */
export function range(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Tageszeit-Gruß */
export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 5) return 'Stille Nacht';
  if (h < 11) return 'Guten Morgen';
  if (h < 17) return 'Guten Tag';
  if (h < 22) return 'Guten Abend';
  return 'Gute Nacht';
}
