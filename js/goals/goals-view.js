/**
 * Ziele: Übersicht, Detailseite mit Gipfel, Einträge und Meilensteine.
 */
import { html, render, delegate, qs, parseNumber, formatNumber, plural } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { openSheet, openMenu, confirmDialog, toast, announce, floatXP } from '../core/ui.js';
import { navigate } from '../core/router.js';
import { todayISO, formatDE, relativeName, isISODate, diffDays } from '../core/dates.js';
import {
  allGoals, getGoal, currentValue, fraction, isComplete, formatValue, sortedMilestones,
  reachedMilestones, nextMilestone, forecast, addGoal, updateGoal, deleteGoal, restoreGoal,
  addEntry, deleteEntry, restoreEntry, addMilestone, deleteMilestone,
} from './goals-store.js';
import { mountainSVG } from './mountain.js';
import { XP_RULES } from '../xp/xp.js';
import { celebrate } from '../xp/xp.js';

const UNIT_SUGGESTIONS = ['€', 'km', 'Std.', 'Videos', 'Bücher', 'kg', 'Tage', 'Abos'];

function mountainFor(goal, { hero = false, from } = {}) {
  const value = currentValue(goal);
  const f = fraction(goal, value);
  const span = goal.target - (goal.start || 0);
  const milestones = sortedMilestones(goal)
    .filter((m) => m.value > (goal.start || 0) && m.value < goal.target)
    .map((m) => ({ fraction: span > 0 ? (m.value - (goal.start || 0)) / span : 0, reached: value >= m.value, label: `${m.label ? m.label + ': ' : ''}${formatValue(m.value, goal.unit)}` }));
  return mountainSVG({
    id: goal.id,
    fraction: f,
    from: from ?? 0,
    milestones,
    complete: value >= goal.target,
    hero,
    label: `${goal.title}: ${formatValue(value, goal.unit)} von ${formatValue(goal.target, goal.unit)} (${Math.round(f * 100)} Prozent)`,
  });
}

/* ================================================================== */
/* Übersicht                                                          */
/* ================================================================== */
export const goalsView = {
  title: 'Ziele',
  wide: true,
  mount(el) {
    const draw = () => {
      const goals = allGoals();
      const active = goals.filter((g) => !g.archived && !isComplete(g));
      const summits = goals.filter((g) => !g.archived && isComplete(g));
      const archived = goals.filter((g) => g.archived);

      render(el, html`
        <header class="page-head page-head-row">
          <div>
            <p class="eyebrow">Ziele</p>
            <h1>Deine Gipfel</h1>
            <p>Jeder Schritt zählt. Der Weg zeigt, wie weit du schon gekommen bist.</p>
          </div>
          <button type="button" class="btn btn-primary" data-action="new-goal">${icon('plus')}Neues Ziel</button>
        </header>

        ${goals.length === 0 ? html`
          <div class="card goals-empty">
            ${mountainSVG({ id: 'leer-beispiel', fraction: 0.35, milestones: [{ fraction: 0.5, reached: false, label: '' }], label: 'Beispielberg' })}
            <div class="goals-empty-text">
              <p class="serif">Welchen Gipfel willst du erreichen?</p>
              <p class="soft">Zum Beispiel 200 € Profit, 50 Videos veröffentlicht oder 100 km gelaufen. Lege ein Ziel an und trage deinen Fortschritt laufend ein.</p>
              <button type="button" class="btn btn-primary" data-action="new-goal">${icon('plus')}Erstes Ziel anlegen</button>
            </div>
          </div>` : ''}

        ${active.length ? html`<div class="goal-grid">${active.map((g) => goalCard(g))}</div>` : ''}

        ${summits.length ? html`
          <section class="section">
            <div class="section-head"><h2>Erreichte Gipfel</h2></div>
            <div class="goal-grid">${summits.map((g) => goalCard(g))}</div>
          </section>` : ''}

        ${archived.length ? html`
          <section class="section">
            <details class="archived-goals">
              <summary>Abgelegte Ziele (${archived.length})</summary>
              <div class="goal-grid">${archived.map((g) => goalCard(g))}</div>
            </details>
          </section>` : ''}
      `);
    };

    const off = delegate(el, 'click', {
      'new-goal'() { openGoalEditor({ onSaved: (goal) => navigate(`/ziele/${goal.id}`) }); },
    });
    draw();
    return off;
  },
};

function goalCard(goal) {
  const value = currentValue(goal);
  const f = fraction(goal, value);
  const next = nextMilestone(goal, value);
  return html`
    <a class="goal-card card card-link ${goal.archived ? 'is-archived' : ''}" href="#/ziele/${goal.id}">
      <div class="goal-card-art">${mountainFor(goal)}</div>
      <div class="goal-card-body">
        <h2 class="card-title">${goal.title}</h2>
        <p class="goal-card-progress">
          <span class="num goal-card-value">${formatValue(value, goal.unit)}</span>
          <span class="muted">von ${formatValue(goal.target, goal.unit)}</span>
          <span class="goal-card-pct num">${Math.round(f * 100)} %</span>
        </p>
        <p class="small muted">${isComplete(goal)
          ? html`${icon('flag')} Gipfel erreicht${goal.completedAt ? ` am ${formatDE(goal.completedAt.slice(0, 10))}` : ''}`
          : next ? html`${icon('cairn')} Nächster Halt: ${next.label || 'Meilenstein'} · ${formatValue(next.value, goal.unit)}` : html`${icon('goals')} Noch ${formatValue(goal.target - value, goal.unit)} bis zum Gipfel`}</p>
      </div>
    </a>`;
}

/* ================================================================== */
/* Detailseite                                                        */
/* ================================================================== */
export const goalDetailView = {
  title: (params) => getGoal(params.id)?.title || 'Ziel',
  wide: true,
  mount(el, params) {
    let from = null; // Anteil vor der letzten Änderung (für die Animation)

    const draw = () => {
      const goal = getGoal(params.id);
      if (!goal) {
        render(el, html`<div class="empty"><p class="serif">Dieses Ziel gibt es nicht mehr.</p><p><a href="#/ziele">Zurück zu deinen Zielen</a></p></div>`);
        return;
      }
      const value = currentValue(goal);
      const f = fraction(goal, value);
      const fc = forecast(goal);
      const reached = reachedMilestones(goal, value);
      const ms = sortedMilestones(goal);
      const entries = [...goal.entries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
      const remaining = Math.max(0, goal.target - value);

      render(el, html`
        <nav class="crumbs" aria-label="Brotkrumen"><a href="#/ziele">${icon('chevronLeft')}Alle Ziele</a></nav>

        <section class="goal-hero card">
          <div class="goal-hero-head">
            <div>
              <p class="eyebrow">${isComplete(goal) ? 'Gipfel erreicht' : `${Math.round(f * 100)} % des Weges`}</p>
              <h1 class="goal-title">${goal.title}</h1>
              ${goal.why ? html`<p class="goal-why">${goal.why}</p>` : ''}
            </div>
            <button type="button" class="icon-btn" data-action="goal-menu" aria-haspopup="menu" aria-expanded="false" aria-label="Optionen für dieses Ziel">${icon('more')}</button>
          </div>
          <div class="goal-hero-art">${mountainFor(goal, { hero: true, from: from ?? 0 })}</div>
          <dl class="goal-stats">
            <div class="stat"><dt class="stat-label">Aktuell</dt><dd class="stat-value num">${formatValue(value, goal.unit)}</dd></div>
            <div class="stat"><dt class="stat-label">Gipfel</dt><dd class="stat-value num">${formatValue(goal.target, goal.unit)}</dd></div>
            <div class="stat"><dt class="stat-label">${isComplete(goal) ? 'Darüber hinaus' : 'Noch'}</dt><dd class="stat-value num">${formatValue(isComplete(goal) ? value - goal.target : remaining, goal.unit)}</dd></div>
            <div class="stat"><dt class="stat-label">Prognose</dt><dd class="stat-value stat-small">${fc ? html`${formatDE(fc.date)}<span class="small muted"> · ~${formatValue(Math.round(fc.perWeek * 10) / 10, goal.unit)}/Woche</span>` : html`<span class="muted">${isComplete(goal) ? '—' : 'ab 2 Einträgen'}</span>`}</dd></div>
          </dl>
        </section>

        <div class="goal-columns">
          <section class="card goal-entry" aria-labelledby="entry-h">
            <h2 id="entry-h" class="card-title">Fortschritt eintragen</h2>
            <form class="entry-form" data-action="add-entry" autocomplete="off">
              <div class="entry-amount">
                <div class="segmented sign-toggle" role="group" aria-label="Richtung">
                  <button type="button" data-sign="1" aria-pressed="true">Plus</button>
                  <button type="button" data-sign="-1" aria-pressed="false">Minus</button>
                </div>
                <label class="sr-only" for="entry-amount">Betrag${goal.unit ? ` in ${goal.unit}` : ''}</label>
                <input class="input entry-input num" id="entry-amount" name="amount" inputmode="decimal" placeholder="0" required>
                ${goal.unit ? html`<span class="entry-unit">${goal.unit}</span>` : ''}
              </div>
              <div class="grid-2">
                <div class="field">
                  <label class="label" for="entry-date">Datum</label>
                  <input class="input" type="date" id="entry-date" name="date" value="${todayISO()}" max="${todayISO()}">
                </div>
                <div class="field">
                  <label class="label" for="entry-note">Notiz <span class="muted">(optional)</span></label>
                  <input class="input" id="entry-note" name="note" maxlength="300" placeholder="Wofür?">
                </div>
              </div>
              <p class="form-error small" role="alert" hidden></p>
              <button type="submit" class="btn btn-primary entry-submit">${icon('arrowRight')}Schritt eintragen</button>
            </form>
          </section>

          <section class="card goal-milestones" aria-labelledby="ms-h">
            <div class="row-between">
              <h2 id="ms-h" class="card-title">Meilensteine</h2>
              <button type="button" class="btn btn-ghost btn-sm" data-action="add-milestone">${icon('plus')}Hinzufügen</button>
            </div>
            ${ms.length ? html`
              <ol class="ms-list" role="list">
                ${ms.map((m) => html`
                  <li class="ms ${value >= m.value ? 'is-reached' : ''}">
                    <span class="ms-icon" aria-hidden="true">${icon('cairn')}</span>
                    <span class="ms-text"><span class="ms-label">${m.label || 'Meilenstein'}</span><span class="small muted num">${formatValue(m.value, goal.unit)}</span></span>
                    <span class="sr-only">${value >= m.value ? 'erreicht' : 'noch offen'}</span>
                    <button type="button" class="icon-btn" data-action="delete-milestone" data-id="${m.id}" aria-label="Meilenstein ${m.label} entfernen">${icon('x')}</button>
                  </li>`)}
                <li class="ms ms-summit ${isComplete(goal) ? 'is-reached' : ''}">
                  <span class="ms-icon" aria-hidden="true">${icon('flag')}</span>
                  <span class="ms-text"><span class="ms-label">Gipfel</span><span class="small muted num">${formatValue(goal.target, goal.unit)}</span></span>
                </li>
              </ol>
              <p class="small muted">${reached.length} von ${ms.length} erreicht</p>` : html`<p class="soft small">Setze Rastplätze auf dem Weg, z. B. bei 50 € oder 100 €.</p>`}
          </section>
        </div>

        <section class="section">
          <div class="section-head"><h2>Wegbuch</h2><span class="small muted">${plural(entries.length, 'Eintrag', 'Einträge')}</span></div>
          ${entries.length ? html`
            <ol class="entry-list card" role="list">
              ${entries.map((e) => html`
                <li class="entry">
                  <span class="entry-date small">${relativeName(e.date) || formatDE(e.date)}</span>
                  <span class="entry-amount-text num ${e.amount < 0 ? 'is-negative' : ''}">${e.amount > 0 ? '+' : e.amount < 0 ? '−' : ''}${formatValue(Math.abs(e.amount), goal.unit)}</span>
                  <span class="entry-note soft">${e.note}</span>
                  <button type="button" class="icon-btn" data-action="delete-entry" data-id="${e.id}" aria-label="Eintrag vom ${formatDE(e.date)} löschen">${icon('trash')}</button>
                </li>`)}
            </ol>` : html`<p class="soft">Noch keine Schritte eingetragen. Jeder Weg beginnt am Fuß des Berges.</p>`}
        </section>
      `);
      from = null;
    };

    let sign = 1;
    const offClick = delegate(el, 'click', {
      'goal-menu'(btn) {
        const goal = getGoal(params.id);
        openMenu(btn, [
          { label: 'Bearbeiten', icon: 'edit', action: () => openGoalEditor({ goal, onSaved: draw }) },
          { label: goal.archived ? 'Wieder aufnehmen' : 'Ablegen', icon: 'archive', action: () => { updateGoal(goal.id, { archived: !goal.archived }); toast(goal.archived ? 'Wieder aufgenommen.' : 'Abgelegt. Du findest es unten bei deinen Zielen.'); draw(); } },
          { label: 'Löschen', icon: 'trash', danger: true, action: async () => {
            const ok = await confirmDialog(`„${goal.title}" mit allen Einträgen löschen?`, { title: 'Ziel löschen?', confirmLabel: 'Löschen', danger: true });
            if (!ok) return;
            const removed = deleteGoal(goal.id);
            navigate('/ziele');
            toast('Ziel gelöscht.', { action: 'Rückgängig', onAction: () => { restoreGoal(removed); navigate(`/ziele/${removed.id}`); } });
          } },
        ]);
      },
      'add-milestone'() { openMilestoneEditor(getGoal(params.id), draw); },
      'delete-milestone'(btn) { deleteMilestone(params.id, btn.dataset.id); draw(); },
      'delete-entry'(btn) {
        const goal = getGoal(params.id);
        from = fraction(goal);
        const removed = deleteEntry(params.id, btn.dataset.id);
        draw();
        toast('Eintrag gelöscht.', { action: 'Rückgängig', onAction: () => { restoreEntry(params.id, removed); draw(); } });
      },
    });

    // Plus/Minus-Schalter
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-sign]');
      if (!b) return;
      sign = Number(b.dataset.sign);
      el.querySelectorAll('[data-sign]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    });

    const offSubmit = delegate(el, 'submit', {
      'add-entry'(form, event) {
        event.preventDefault();
        const error = qs('.form-error', form);
        const raw = qs('#entry-amount', form).value;
        let amount = parseNumber(raw);
        const date = qs('#entry-date', form).value;
        if (!Number.isFinite(amount) || amount === 0) {
          error.textContent = 'Bitte gib einen Betrag ein, z. B. 12,50.';
          error.hidden = false;
          qs('#entry-amount', form).focus();
          return;
        }
        if (!isISODate(date)) { error.textContent = 'Bitte wähle ein gültiges Datum.'; error.hidden = false; return; }
        if (raw.trim().startsWith('-')) amount = -Math.abs(amount);
        else amount = sign * Math.abs(amount);

        const goal = getGoal(params.id);
        from = fraction(goal);
        const submitBtn = qs('.entry-submit', form);
        const result = addEntry(params.id, { amount, date, note: qs('#entry-note', form).value });
        floatXP(XP_RULES.goalEntry, submitBtn);
        draw();

        const g = getGoal(params.id);
        announce(`${formatValue(result.after, g.unit)} von ${formatValue(g.target, g.unit)} erreicht`);
        if (result.completedNow) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          setTimeout(() => celebrate({ eyebrow: 'Gipfel erreicht', title: g.title, text: 'Du bist oben angekommen. Atme durch und genieß die Weite.', xp: XP_RULES.goalDone }), 1600);
        } else if (result.newMilestones.length) {
          const m = result.newMilestones[result.newMilestones.length - 1];
          setTimeout(() => toast(`Meilenstein erreicht: ${m.label || formatValue(m.value, g.unit)}. +${XP_RULES.milestone * result.newMilestones.length} XP`), 1400);
        } else {
          toast(`${amount > 0 ? '+' : '−'}${formatValue(Math.abs(amount), g.unit)} eingetragen.`);
        }
      },
    });

    draw();
    return () => { offClick(); offSubmit(); };
  },
};

/* ================================================================== */
/* Editoren                                                           */
/* ================================================================== */
function openGoalEditor({ goal = null, onSaved } = {}) {
  const isEdit = !!goal;
  openSheet({
    title: isEdit ? 'Ziel bearbeiten' : 'Neues Ziel',
    body: html`
      <form id="goal-form" class="stack" novalidate autocomplete="off">
        <div class="field">
          <label class="label" for="gf-title">Was willst du erreichen?</label>
          <input class="input" id="gf-title" value="${goal?.title || ''}" maxlength="120" required placeholder="z. B. Erster Gewinn mit dem Shop">
        </div>
        <div class="grid-2">
          <div class="field">
            <label class="label" for="gf-target">Gipfel (Zielwert)</label>
            <input class="input num" id="gf-target" inputmode="decimal" value="${goal ? String(goal.target).replace('.', ',') : ''}" required placeholder="200">
          </div>
          <div class="field">
            <label class="label" for="gf-unit">Einheit</label>
            <input class="input" id="gf-unit" list="unit-list" value="${goal?.unit ?? '€'}" maxlength="16" placeholder="€">
            <datalist id="unit-list">${UNIT_SUGGESTIONS.map((u) => html`<option value="${u}"></option>`)}</datalist>
          </div>
        </div>
        <div class="field">
          <label class="label" for="gf-start">Startwert <span class="muted">(optional)</span></label>
          <input class="input num" id="gf-start" inputmode="decimal" value="${goal ? String(goal.start || 0).replace('.', ',') : '0'}">
          <span class="hint">Wo stehst du heute schon? Meist 0.</span>
        </div>
        <div class="field">
          <label class="label" for="gf-why">Warum ist dir das wichtig? <span class="muted">(optional)</span></label>
          <textarea class="textarea" id="gf-why" rows="2" maxlength="600" placeholder="Damit ich …">${goal?.why || ''}</textarea>
        </div>
        ${isEdit ? '' : html`
          <label class="check-line">
            <input type="checkbox" id="gf-ms" checked>
            <span>Rastplätze bei 25 %, 50 % und 75 % setzen</span>
          </label>`}
        <p class="form-error small" role="alert" hidden></p>
      </form>`,
    foot: html`<span class="spacer"></span><button type="button" class="btn btn-ghost" data-close>Abbrechen</button><button type="submit" form="goal-form" class="btn btn-primary">${isEdit ? 'Speichern' : 'Aufbrechen'}</button>`,
    onMount(dialog, close) {
      const form = qs('#goal-form', dialog);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const error = qs('.form-error', form);
        const title = qs('#gf-title', form).value.trim();
        const target = parseNumber(qs('#gf-target', form).value);
        const start = parseNumber(qs('#gf-start', form).value || '0');
        const fail = (msg, field) => { error.textContent = msg; error.hidden = false; field?.focus(); };
        if (!title) return fail('Bitte gib deinem Ziel einen Namen.', qs('#gf-title', form));
        if (!Number.isFinite(target)) return fail('Bitte gib einen Zielwert ein, z. B. 200.', qs('#gf-target', form));
        if (!Number.isFinite(start)) return fail('Der Startwert ist keine Zahl.', qs('#gf-start', form));
        if (target <= start) return fail('Der Gipfel muss höher liegen als der Start.', qs('#gf-target', form));
        const data = { title, target, start, unit: qs('#gf-unit', form).value, why: qs('#gf-why', form).value };
        let saved;
        if (isEdit) { updateGoal(goal.id, data); saved = getGoal(goal.id); toast('Gespeichert.'); }
        else { saved = addGoal({ ...data, withMilestones: qs('#gf-ms', form).checked }); toast('Neues Ziel. Der Weg beginnt.'); }
        close();
        onSaved?.(saved);
      });
    },
  });
}

function openMilestoneEditor(goal, onSaved) {
  openSheet({
    title: 'Neuer Meilenstein',
    body: html`
      <form id="ms-form" class="stack" novalidate autocomplete="off">
        <div class="field">
          <label class="label" for="ms-value">Bei welchem Wert?${goal.unit ? ` (${goal.unit})` : ''}</label>
          <input class="input num" id="ms-value" inputmode="decimal" required placeholder="${formatNumber((goal.target + (goal.start || 0)) / 2)}">
        </div>
        <div class="field">
          <label class="label" for="ms-label">Name <span class="muted">(optional)</span></label>
          <input class="input" id="ms-label" maxlength="60" placeholder="z. B. Erste 100 €">
        </div>
        <p class="form-error small" role="alert" hidden></p>
      </form>`,
    foot: html`<span class="spacer"></span><button type="button" class="btn btn-ghost" data-close>Abbrechen</button><button type="submit" form="ms-form" class="btn btn-primary">Setzen</button>`,
    onMount(dialog, close) {
      const form = qs('#ms-form', dialog);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const value = parseNumber(qs('#ms-value', form).value);
        const error = qs('.form-error', form);
        if (!Number.isFinite(value) || value <= (goal.start || 0) || value >= goal.target) {
          error.textContent = `Bitte einen Wert zwischen ${formatValue(goal.start || 0, goal.unit)} und ${formatValue(goal.target, goal.unit)} wählen.`;
          error.hidden = false;
          return;
        }
        addMilestone(goal.id, { value, label: qs('#ms-label', form).value });
        close();
        onSaved?.();
      });
    },
  });
}

export { mountainFor };
