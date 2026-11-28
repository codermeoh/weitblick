/**
 * Bucket List: alles, was du in deinem Leben erleben willst.
 * Einträge lassen sich abhaken („erlebt") oder zu einem Ziel machen.
 */
import { html, render, delegate, qs, plural } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { openSheet, openMenu, confirmDialog, toast, announce, floatXP } from '../core/ui.js';
import { navigate } from '../core/router.js';
import { formatDE, relativeName } from '../core/dates.js';
import {
  openItems, doneItems, allItems, getItem, categories, addItem, updateItem, toggleItem,
  deleteItem, restoreItem, addCategory,
} from './bucket-store.js';
import { getGoal, fraction, isComplete } from '../goals/goals-store.js';
import { goalTabs, openGoalEditor } from '../goals/goals-view.js';
import { XP_RULES } from '../xp/xp.js';

// Filter bleibt während der Sitzung erhalten
let activeCategory = '';

export const bucketView = {
  title: 'Bucket List',
  mount(el) {
    const draw = () => {
      const open = openItems().filter((x) => !activeCategory || x.category === activeCategory);
      const done = doneItems().filter((x) => !activeCategory || x.category === activeCategory);
      const usedCats = [...new Set(allItems().map((x) => x.category).filter(Boolean))];
      const total = allItems().length;

      render(el, html`
        ${goalTabs('bucket')}
        <header class="page-head">
          <p class="eyebrow">Ziele</p>
          <h1>Bucket List</h1>
          <p>Alles, was du in deinem Leben noch erleben willst. Ohne Druck, ohne Reihenfolge.</p>
        </header>

        <form class="quick-add" data-action="quick-add" autocomplete="off">
          <span class="quick-add-icon" aria-hidden="true">${icon('plus')}</span>
          <label class="sr-only" for="bucket-new">Neuer Eintrag für die Bucket List</label>
          <input id="bucket-new" name="title" class="input input-quiet" placeholder="Was willst du einmal erleben?" maxlength="160" enterkeyhint="done">
          <button type="button" class="btn btn-ghost btn-sm" data-action="new-detail">Details</button>
        </form>

        ${usedCats.length ? html`
          <div class="chips bucket-filter" role="group" aria-label="Nach Kategorie filtern">
            <button type="button" class="chip" data-action="filter" data-cat="" aria-pressed="${!activeCategory}">Alle</button>
            ${usedCats.map((c) => html`<button type="button" class="chip" data-action="filter" data-cat="${c}" aria-pressed="${activeCategory === c}">${c}</button>`)}
          </div>` : ''}

        ${total === 0 ? html`
          <div class="card bucket-empty">
            <span class="bucket-empty-icon" aria-hidden="true">${icon('bucket', { size: 56 })}</span>
            <p class="serif">Deine Liste ist noch leer.</p>
            <p class="soft">Nordlichter sehen, einen Marathon laufen, ein Instrument lernen, einmal auf einem Gipfel übernachten … Schreib einfach auf, was dir einfällt. Große Vorhaben kannst du später zum Ziel mit Etappen machen.</p>
          </div>` : ''}

        ${open.length ? html`
          <section class="task-group bucket-group" aria-label="Noch offen">
            <ul class="task-list" role="list">${open.map(itemRow)}</ul>
          </section>` : total && !done.length ? '' : ''}

        ${done.length ? html`
          <section class="section" aria-labelledby="lived-h">
            <div class="section-head"><h2 id="lived-h">Erlebt</h2><span class="small muted">${plural(done.length, 'Eintrag', 'Einträge')}</span></div>
            <div class="task-group bucket-group">
              <ul class="task-list" role="list">${done.map(itemRow)}</ul>
            </div>
          </section>` : ''}
      `);
    };

    const offClick = delegate(el, 'click', {
      toggle(btn) {
        const id = btn.dataset.id;
        const row = btn.closest('.task');
        const nowDone = toggleItem(id);
        row.classList.toggle('is-done', nowDone);
        btn.setAttribute('aria-checked', String(nowDone));
        if (nowDone) { row.classList.remove('just-done'); void row.offsetWidth; row.classList.add('just-done'); }
        floatXP(nowDone ? XP_RULES.bucket : -XP_RULES.bucket, btn);
        const title = getItem(id)?.title || 'Eintrag';
        announce(nowDone ? `${title} erlebt` : `${title} wieder offen`);
        if (nowDone) toast(`Erlebt: ${title}`, { action: 'Ins Logbuch', onAction: () => navigate('/logbuch/schreiben') });
        // Nach der Animation in den richtigen Bereich umsortieren
        setTimeout(() => { if (el.isConnected) draw(); }, 1300);
      },
      filter(btn) { activeCategory = btn.dataset.cat; draw(); },
      'new-detail'() {
        const input = qs('#bucket-new', el);
        openItemEditor({ title: input.value, onSaved: draw });
        input.value = '';
      },
      'item-menu'(btn) {
        const item = getItem(btn.dataset.id);
        if (!item) return;
        const goal = item.goalId ? getGoal(item.goalId) : null;
        openMenu(btn, [
          { label: 'Bearbeiten', icon: 'edit', action: () => openItemEditor({ item, onSaved: draw }) },
          goal
            ? { label: 'Zum Ziel', icon: 'goals', action: () => navigate(`/ziele/${goal.id}`) }
            : { label: 'Zum Ziel machen', icon: 'goals', action: () => openGoalEditor({ bucketItem: item, onSaved: (g) => navigate(`/ziele/${g.id}`) }) },
          { label: 'Löschen', icon: 'trash', danger: true, action: async () => {
            const ok = await confirmDialog(`„${item.title}" von der Bucket List löschen?`, { title: 'Eintrag löschen?', confirmLabel: 'Löschen', danger: true });
            if (!ok) return;
            const removed = deleteItem(item.id);
            draw();
            toast('Gelöscht.', { action: 'Rückgängig', onAction: () => { restoreItem(removed); draw(); } });
          } },
        ]);
      },
    });

    const offSubmit = delegate(el, 'submit', {
      'quick-add'(form, e) {
        e.preventDefault();
        const input = qs('#bucket-new', form);
        const item = addItem({ title: input.value, category: activeCategory });
        if (!item) return;
        draw();
        qs('#bucket-new', el)?.focus();
        announce(`${item.title} hinzugefügt`);
      },
    });

    draw();
    return () => { offClick(); offSubmit(); };
  },
};

function itemRow(item) {
  const goal = item.goalId ? getGoal(item.goalId) : null;
  const meta = [];
  if (item.category) meta.push(html`<span class="tag">${item.category}</span>`);
  if (item.doneDate) meta.push(html`<span class="meta-item">${icon('check')}erlebt ${relativeName(item.doneDate) ? relativeName(item.doneDate).toLowerCase() : `am ${formatDE(item.doneDate)}`}</span>`);
  if (goal) meta.push(html`<a class="meta-item meta-link" href="#/ziele/${goal.id}">${icon('goals')}${isComplete(goal) ? 'Gipfel erreicht' : `Als Ziel unterwegs · ${Math.round(fraction(goal) * 100)} %`}</a>`);
  if (item.note) meta.push(html`<span class="meta-item meta-note">${item.note}</span>`);

  return html`
    <li class="task bucket-item ${item.doneDate ? 'is-done' : ''}">
      <button type="button" class="check" role="checkbox" aria-checked="${!!item.doneDate}" data-action="toggle" data-id="${item.id}" aria-label="${item.title} erlebt">
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <circle class="check-ripple" cx="16" cy="16" r="13"/>
          <circle class="check-ring" cx="16" cy="16" r="12.5"/>
          <circle class="check-fill" cx="16" cy="16" r="12.5"/>
          <path class="check-mark" d="M10.2 16.6l3.9 3.9 7.8-8.6"/>
        </svg>
      </button>
      <div class="task-body">
        <span class="task-title">${item.title}</span>
        ${meta.length ? html`<span class="task-meta">${meta}</span>` : ''}
      </div>
      <button type="button" class="icon-btn task-more" data-action="item-menu" data-id="${item.id}" aria-haspopup="menu" aria-expanded="false" aria-label="Optionen für ${item.title}">${icon('more')}</button>
    </li>`;
}

function openItemEditor({ item = null, title = '', onSaved }) {
  const isEdit = !!item;
  let category = item?.category || activeCategory || '';
  const catChips = () => html`
    <button type="button" class="chip" data-cat="" aria-pressed="${!category}">Keine</button>
    ${categories().map((c) => html`<button type="button" class="chip" data-cat="${c}" aria-pressed="${category === c}">${c}</button>`)}`;

  openSheet({
    title: isEdit ? 'Eintrag bearbeiten' : 'Auf die Bucket List',
    body: html`
      <form id="bucket-form" class="stack" novalidate autocomplete="off">
        <div class="field">
          <label class="label" for="bf-title">Was willst du erleben?</label>
          <input class="input" id="bf-title" value="${item?.title || title}" maxlength="160" required placeholder="z. B. Nordlichter sehen">
        </div>
        <div class="field">
          <span class="label" id="bf-cat-l">Kategorie</span>
          <div class="chips bf-cats" role="group" aria-labelledby="bf-cat-l">${catChips()}</div>
          <input class="input input-quiet bf-newcat" id="bf-newcat" maxlength="32" placeholder="+ Eigene Kategorie (Enter)" aria-label="Eigene Kategorie hinzufügen">
        </div>
        <div class="field">
          <label class="label" for="bf-note">Notiz <span class="muted">(optional)</span></label>
          <textarea class="textarea" id="bf-note" rows="3" maxlength="1000" placeholder="Warum reizt dich das? Wo, mit wem?">${item?.note || ''}</textarea>
        </div>
        <p class="form-error small" role="alert" hidden></p>
      </form>`,
    foot: html`<span class="spacer"></span><button type="button" class="btn btn-ghost" data-close>Abbrechen</button><button type="submit" form="bucket-form" class="btn btn-primary">${isEdit ? 'Speichern' : 'Hinzufügen'}</button>`,
    onMount(dialog, close) {
      const form = qs('#bucket-form', dialog);
      const cats = qs('.bf-cats', form);
      cats.addEventListener('click', (e) => {
        const b = e.target.closest('[data-cat]');
        if (!b) return;
        category = b.dataset.cat;
        cats.querySelectorAll('[data-cat]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      });
      qs('#bf-newcat', form).addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const added = addCategory(e.target.value);
        if (!added) return;
        category = added;
        e.target.value = '';
        cats.innerHTML = catChips().value;
      });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const t = qs('#bf-title', form).value.trim();
        if (!t) {
          const err = qs('.form-error', form);
          err.textContent = 'Bitte gib einen Titel ein.';
          err.hidden = false;
          qs('#bf-title', form).focus();
          return;
        }
        const data = { title: t, note: qs('#bf-note', form).value, category };
        if (isEdit) { updateItem(item.id, data); toast('Gespeichert.'); }
        else { addItem(data); toast('Auf der Bucket List.'); }
        close();
        onSaved?.();
      });
    },
  });
}
