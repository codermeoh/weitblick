/**
 * Logbuch: gemeinsame Bausteine (Eintragskarte, Lesedialog, Hervorhebung).
 */
import { html, raw, escapeHTML, qs } from '../core/dom.js';
import { icon, moodIcon, MOOD_LABELS } from '../core/icons.js';
import { openSheet, toast, confirmDialog } from '../core/ui.js';
import { navigate } from '../core/router.js';
import { formatDE, formatLong, relativeName } from '../core/dates.js';
import { getEntry, toggleFavorite, deleteEntry, restoreEntry, normalize } from './journal-store.js';

export const MOODS = [1, 2, 3, 4, 5];

export function moodBadge(mood) {
  if (!mood) return '';
  return html`<span class="mood-badge mood-${mood}" title="${MOOD_LABELS[mood]}">${moodIcon(mood)}<span class="sr-only">Stimmung: ${MOOD_LABELS[mood]}</span></span>`;
}

export function dateLabel(iso) {
  const rel = relativeName(iso);
  return rel ? `${rel} · ${formatDE(iso)}` : formatLong(iso);
}

/** Text mit hervorgehobenen Suchbegriffen (sicher maskiert). */
export function highlight(text, query) {
  const words = normalize(query).split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return escapeHTML(text);
  const norm = normalize(text);
  const marks = new Array(text.length).fill(false);
  for (const w of words) {
    let idx = norm.indexOf(w);
    while (idx !== -1) {
      for (let i = idx; i < idx + w.length; i++) marks[i] = true;
      idx = norm.indexOf(w, idx + w.length);
    }
  }
  let out = '';
  let open = false;
  for (let i = 0; i < text.length; i++) {
    if (marks[i] && !open) { out += '<mark>'; open = true; }
    if (!marks[i] && open) { out += '</mark>'; open = false; }
    out += escapeHTML(text[i]);
  }
  if (open) out += '</mark>';
  return out;
}

/** Ausschnitt rund um den ersten Treffer. */
export function excerpt(text, query = '', length = 240) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= length) return clean;
  const words = normalize(query).split(/\s+/).filter(Boolean);
  let start = 0;
  if (words.length) {
    const idx = normalize(clean).indexOf(words[0]);
    if (idx > 60) start = idx - 60;
  }
  const part = clean.slice(start, start + length);
  return (start > 0 ? '… ' : '') + part.replace(/\s\S*$/, '') + ' …';
}

/** Kompakte Eintragskarte (Archiv, Zeitleiste). */
export function entryCard(entry, { query = '', full = false } = {}) {
  const body = full ? entry.text : excerpt(entry.text, query);
  return html`
    <article class="entry-card ${entry.favorite ? 'is-favorite' : ''}">
      <header class="entry-card-head">
        <button type="button" class="entry-card-date" data-action="open-entry" data-date="${entry.date}">
          ${dateLabel(entry.date)}
        </button>
        <span class="entry-card-icons">
          ${entry.favorite ? html`<span class="fav-mark" title="Kompass-Satz">${icon('compass')}<span class="sr-only">Kompass-Satz</span></span>` : ''}
          ${moodBadge(entry.mood)}
        </span>
      </header>
      <p class="entry-card-text ${full ? 'is-full' : ''}">${raw(highlight(body, query))}</p>
      ${entry.tags.length ? html`<p class="entry-card-tags">${entry.tags.map((t) => html`<span class="tag">${t}</span>`)}</p>` : ''}
    </article>`;
}

/** Lesedialog für einen Eintrag. */
export function openEntrySheet(iso, { onChange } = {}) {
  const entry = getEntry(iso);
  if (!entry) return;
  openSheet({
    title: formatLong(iso),
    className: 'sheet-reading',
    body: html`
      <div class="reading">
        <div class="reading-meta">
          ${entry.mood ? html`<span class="mood-line mood-${entry.mood}">${moodIcon(entry.mood)} ${MOOD_LABELS[entry.mood]}</span>` : ''}
          ${entry.tags.map((t) => html`<span class="tag">${t}</span>`)}
        </div>
        <p class="reading-text">${entry.text}</p>
      </div>`,
    foot: html`
      <button type="button" class="icon-btn" data-delete aria-label="Eintrag löschen" title="Löschen">${icon('trash')}</button>
      <span class="spacer"></span>
      <button type="button" class="btn btn-ghost fav-toggle" data-fav aria-pressed="${entry.favorite}">${icon('compass')}${entry.favorite ? 'Kompass-Satz' : 'Als Kompass merken'}</button>
      <button type="button" class="btn btn-primary" data-edit>${icon('edit')}Bearbeiten</button>`,
    onMount(dialog, close) {
      qs('[data-edit]', dialog).addEventListener('click', () => {
        close();
        navigate(`/logbuch/schreiben?datum=${iso}`);
      });
      qs('[data-fav]', dialog).addEventListener('click', (e) => {
        const fav = toggleFavorite(iso);
        const btn = e.currentTarget;
        btn.setAttribute('aria-pressed', String(fav));
        btn.lastChild.textContent = fav ? 'Kompass-Satz' : 'Als Kompass merken';
        toast(fav ? 'Zu deinen Kompass-Sätzen hinzugefügt.' : 'Aus dem Kompass entfernt.');
        onChange?.();
      });
      qs('[data-delete]', dialog).addEventListener('click', async () => {
        const ok = await confirmDialog('Dieser Eintrag wird gelöscht.', { title: 'Eintrag löschen?', confirmLabel: 'Löschen', danger: true });
        if (!ok) return;
        const removed = deleteEntry(iso);
        close();
        onChange?.();
        toast('Eintrag gelöscht.', { action: 'Rückgängig', onAction: () => { restoreEntry(removed); onChange?.(); } });
      });
    },
  });
}
