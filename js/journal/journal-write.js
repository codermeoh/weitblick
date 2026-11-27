/**
 * Logbuch: Schreiben – ein stiller Ort mit viel Raum.
 */
import { html, render, qs, delegate, plural } from '../core/dom.js';
import { icon, moodIcon, MOOD_LABELS } from '../core/icons.js';
import { toast, floatXP, announce } from '../core/ui.js';
import { navigate } from '../core/router.js';
import { todayISO, formatLong, formatDE, relativeName, isISODate, isoWeekday } from '../core/dates.js';
import { getEntry, hasEntry, saveEntry, toggleFavorite, allTags, addTag, echoes } from './journal-store.js';
import { MOODS, entryCard, openEntrySheet } from './journal-common.js';
import { XP_RULES } from '../xp/xp.js';

const PROMPTS = [
  'Eine Sache, die ich heute verstanden habe …',
  'Was hat mich heute weitergebracht?',
  'Welche kleine Wahrheit nehme ich mit?',
  'Was würde ich meinem früheren Ich heute sagen?',
  'Wo war ich heute frei?',
];

export function mountWrite(el, query) {
  const today = todayISO();
  const date = query.datum && isISODate(query.datum) && query.datum <= today ? query.datum : today;
  const entry = getEntry(date) || { text: '', mood: null, tags: [], favorite: false };
  const state = { text: entry.text, mood: entry.mood, tags: [...entry.tags] };
  const prompt = PROMPTS[(isoWeekday(date) + Number(date.slice(-2))) % PROMPTS.length];
  const isToday = date === today;
  const rel = relativeName(date);

  const tagChips = () => html`${allTags().map((t) => html`
    <button type="button" class="chip" data-action="toggle-tag" data-tag="${t}" aria-pressed="${state.tags.includes(t)}">${t}</button>`)}`;

  render(el, html`
    <header class="page-head write-head">
      <p class="eyebrow">${formatLong(date)}</p>
      <h1>${isToday ? 'Was habe ich heute gelernt?' : `Was hast du ${rel ? rel.toLowerCase() : `am ${formatDE(date)}`} gelernt?`}</h1>
      <div class="write-date row">
        ${isToday ? '' : html`<a class="btn btn-ghost btn-sm" href="#/logbuch/schreiben">${icon('today')}Zu heute</a>`}
        <span class="date-jump">
          <button type="button" class="btn btn-ghost btn-sm" data-action="pick-date">${icon('calendar')}Anderer Tag</button>
          <input type="date" id="write-date" value="${date}" max="${today}" tabindex="-1" aria-hidden="true">
        </span>
      </div>
    </header>

    <section class="writing card" aria-label="Eintrag">
      <label class="sr-only" for="writing-area">Deine Erkenntnis am ${formatDE(date)}</label>
      <textarea id="writing-area" class="writing-area" placeholder="${prompt}" spellcheck="true" maxlength="20000">${state.text}</textarea>
      <div class="writing-foot">
        <span class="save-state small muted" aria-live="polite">${state.text ? 'Gespeichert' : 'Wird automatisch gespeichert'}</span>
        <span class="word-count small muted"></span>
        <button type="button" class="btn btn-ghost btn-sm fav-toggle" data-action="favorite" aria-pressed="${entry.favorite}" ${state.text.trim() ? '' : 'disabled'}>
          ${icon('compass')}<span>${entry.favorite ? 'Kompass-Satz' : 'Als Kompass merken'}</span>
        </button>
      </div>
    </section>

    <section class="write-section" aria-labelledby="mood-h">
      <h2 id="mood-h" class="write-label">Wetter in dir <span class="muted">(optional)</span></h2>
      <div class="mood-picker" role="radiogroup" aria-labelledby="mood-h">
        ${MOODS.map((m) => html`
          <label class="mood-option mood-${m}">
            <input type="radio" name="mood" value="${m}" ${state.mood === m ? 'checked' : ''}>
            <span class="mood-face">${moodIcon(m)}</span>
            <span class="mood-name">${MOOD_LABELS[m]}</span>
          </label>`)}
      </div>
    </section>

    <section class="write-section" aria-labelledby="tags-h">
      <h2 id="tags-h" class="write-label">Themen <span class="muted">(optional)</span></h2>
      <div class="chips tag-chips" role="group" aria-labelledby="tags-h">${tagChips()}</div>
      <form class="tag-add" data-action="add-tag" autocomplete="off">
        <label class="sr-only" for="new-tag">Neues Thema</label>
        <input class="input input-quiet" id="new-tag" maxlength="32" placeholder="+ Eigenes Thema">
      </form>
    </section>

    ${isToday ? renderEchoes() : ''}
  `);

  const area = qs('#writing-area', el);
  const saveStateEl = qs('.save-state', el);
  const wordCountEl = qs('.word-count', el);
  const favBtn = qs('.fav-toggle', el);

  const autoGrow = () => {
    area.style.height = 'auto';
    area.style.height = `${Math.max(area.scrollHeight, 240)}px`;
  };
  const countWords = () => {
    const n = state.text.trim() ? state.text.trim().split(/\s+/).length : 0;
    wordCountEl.textContent = n ? plural(n, 'Wort', 'Wörter') : '';
  };

  let timer = null;
  let dirty = false;
  const save = () => {
    clearTimeout(timer);
    if (!dirty) return;
    dirty = false;
    const hadText = hasEntry(date);
    saveEntry(date, { text: state.text, mood: state.mood, tags: state.tags });
    const hasText = hasEntry(date);
    saveStateEl.textContent = hasText ? 'Gespeichert' : 'Wird automatisch gespeichert';
    favBtn.disabled = !hasText;
    if (!hadText && hasText) {
      floatXP(XP_RULES.journal, saveStateEl);
      announce('Eintrag gespeichert');
    } else if (hadText && !hasText) {
      floatXP(-XP_RULES.journal, saveStateEl);
    }
  };
  const scheduleSave = () => {
    dirty = true;
    saveStateEl.textContent = 'Schreibt …';
    clearTimeout(timer);
    timer = setTimeout(save, 700);
  };

  area.addEventListener('input', () => {
    state.text = area.value;
    autoGrow();
    countWords();
    scheduleSave();
  });
  area.addEventListener('blur', save);

  // Stiller Modus: sobald geschrieben wird, treten Kopf und Navigation zurück
  area.addEventListener('input', () => document.body.classList.add('is-writing'));
  area.addEventListener('blur', () => document.body.classList.remove('is-writing'));

  el.addEventListener('change', (e) => {
    if (e.target.name === 'mood') {
      const value = Number(e.target.value);
      state.mood = value;
      dirty = true;
      save();
    }
    if (e.target.id === 'write-date' && isISODate(e.target.value)) {
      save();
      navigate(e.target.value === today ? '/logbuch/schreiben' : `/logbuch/schreiben?datum=${e.target.value}`);
    }
  });
  // Stimmung abwählen durch erneutes Klicken
  el.addEventListener('click', (e) => {
    const input = e.target.closest('.mood-option')?.querySelector('input');
    if (!input || e.target !== input) return;
    if (input.dataset.wasChecked === 'true') {
      input.checked = false;
      state.mood = null;
      dirty = true;
      save();
    }
    el.querySelectorAll('input[name="mood"]').forEach((r) => { r.dataset.wasChecked = String(r.checked); });
  });
  el.querySelectorAll('input[name="mood"]').forEach((r) => { r.dataset.wasChecked = String(r.checked); });

  const offClick = delegate(el, 'click', {
    'toggle-tag'(btn) {
      const t = btn.dataset.tag;
      state.tags = state.tags.includes(t) ? state.tags.filter((x) => x !== t) : [...state.tags, t];
      btn.setAttribute('aria-pressed', String(state.tags.includes(t)));
      dirty = true;
      save();
    },
    favorite() {
      save();
      const fav = toggleFavorite(date);
      favBtn.setAttribute('aria-pressed', String(fav));
      favBtn.querySelector('span').textContent = fav ? 'Kompass-Satz' : 'Als Kompass merken';
      toast(fav ? 'Als Kompass-Satz gemerkt.' : 'Aus dem Kompass entfernt.');
    },
    'pick-date'() {
      const input = qs('#write-date', el);
      try { input.showPicker(); } catch { input.focus(); }
    },
    'open-entry'(btn) { openEntrySheet(btn.dataset.date); },
  });
  const offSubmit = delegate(el, 'submit', {
    'add-tag'(form, e) {
      e.preventDefault();
      const input = qs('#new-tag', form);
      const tag = addTag(input.value);
      if (!tag) return;
      if (!state.tags.includes(tag)) state.tags.push(tag);
      input.value = '';
      qs('.tag-chips', el).innerHTML = tagChips().value;
      dirty = true;
      save();
    },
  });

  autoGrow();
  countWords();
  if (!state.text && window.matchMedia('(min-width: 900px)').matches) area.focus({ preventScroll: true });

  // Beim Verlassen sicher speichern
  const onHide = () => save();
  window.addEventListener('pagehide', onHide);
  document.addEventListener('visibilitychange', onHide);

  return () => {
    save();
    offClick();
    offSubmit();
    document.body.classList.remove('is-writing');
    window.removeEventListener('pagehide', onHide);
    document.removeEventListener('visibilitychange', onHide);
  };
}

function renderEchoes() {
  const list = echoes();
  if (!list.length) return '';
  return html`
    <section class="write-section echoes" aria-labelledby="echo-h">
      <h2 id="echo-h" class="write-label">Früher an diesem Tag</h2>
      ${list.map((x) => html`<div class="echo"><p class="eyebrow">${x.label}</p>${entryCard(x.entry)}</div>`)}
    </section>`;
}
