/**
 * Weg: Stufe, Erfahrung, Serien – und (ab Meilenstein 6) Backup & Einstellungen.
 */
import { html, render, raw, delegate, formatNumber, plural, seededRandom } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, confirmDialog } from '../core/ui.js';
import { storage } from '../core/storage.js';
import { formatDE, WEEKDAYS_SHORT, isoWeekday, toISO } from '../core/dates.js';
import { exportBackup, readBackupFile, applyBackup, daysSinceBackup } from '../backup/backup.js';
import { allTags, removeTag } from '../journal/journal-store.js';
import { levelInfo, xpBreakdown, levelTitle, toRoman, levelText, XP_RULES } from '../xp/xp.js';
import { allStreaks, habitHistory, journalHistory } from '../xp/streaks.js';
import { repeatLabel } from '../todo/todo-store.js';

export const pathView = {
  title: 'Weg',
  mount(el) {
    const draw = () => {
      const info = levelInfo();
      const breakdown = xpBreakdown();
      const streaks = allStreaks();

      render(el, html`
        <header class="page-head path-head">
          <p class="eyebrow">Dein Weg</p>
          <div class="path-level">
            <span class="path-roman" aria-hidden="true">${info.roman}</span>
            <div>
              <h1>${info.title}</h1>
              <p>Stufe ${info.level} · ${formatNumber(info.xp)} XP. ${levelText(info.level)}</p>
            </div>
          </div>
        </header>

        <section class="card path-ascent" aria-label="Fortschritt zur nächsten Stufe">
          ${ascent(info)}
          <div class="row-between path-ascent-foot">
            <span class="small soft">Noch <strong class="num">${formatNumber(info.toNext)} XP</strong> bis <span class="serif">${levelTitle(info.level + 1)}</span></span>
            <span class="small muted num">${formatNumber(info.inLevel)} / ${formatNumber(info.needed)}</span>
          </div>
        </section>

        <section class="section" aria-labelledby="streak-h">
          <div class="section-head"><h2 id="streak-h">Serien</h2></div>
          <div class="grid-2">
            ${streakCard('Alle Routinen', 'Tage, an denen du alle geplanten Routinen erledigt hast.', streaks.habits, null)}
            ${streakCard('Logbuch', 'Tage in Folge mit einer Erkenntnis.', streaks.journal, journalHistory(14))}
          </div>
          ${streaks.perHabit.length ? html`
            <ul class="habit-streaks card" role="list">
              ${streaks.perHabit.map(({ task, current, best }) => html`
                <li class="habit-streak">
                  <div class="habit-streak-main">
                    <span class="habit-streak-title">${task.title}</span>
                    <span class="small muted">${repeatLabel(task)} · Bestwert ${best}</span>
                  </div>
                  ${historyDots(habitHistory(task, 14))}
                  <span class="ember ${current ? '' : 'is-cold'}" aria-label="Aktuelle Serie: ${current}">${icon('ember')}${current}</span>
                </li>`)}
            </ul>` : html`<p class="soft small habit-hint">Lege unter <a href="#/aufgaben">Aufgaben → Routinen</a> wiederkehrende Aufgaben an, um Serien zu sammeln.</p>`}
        </section>

        <section class="section" aria-labelledby="xp-h">
          <div class="section-head"><h2 id="xp-h">Woher deine Erfahrung kommt</h2></div>
          <div class="card">
            <table class="xp-table">
              <caption class="sr-only">Aufschlüsselung der Erfahrungspunkte</caption>
              <thead><tr><th scope="col">Quelle</th><th scope="col" class="num">Anzahl</th><th scope="col" class="num">je</th><th scope="col" class="num">XP</th></tr></thead>
              <tbody>
                ${breakdown.parts.map((p) => html`<tr>
                  <th scope="row">${p.label}</th>
                  <td class="num">${formatNumber(p.count)}</td>
                  <td class="num muted">${XP_RULES[p.id === 'weekly' ? 'weeklyReview' : p.id]}</td>
                  <td class="num">${formatNumber(p.xp)}</td>
                </tr>`)}
              </tbody>
              <tfoot><tr><th scope="row">Gesamt</th><td></td><td></td><td class="num">${formatNumber(breakdown.total)}</td></tr></tfoot>
            </table>
          </div>
        </section>

        ${renderBackup()}
        ${renderSettings()}

        <p class="about small muted">Weitblick speichert alles nur auf diesem Gerät. Keine Konten, keine Tracker, keine Cloud.</p>
      `);
    };

    const offClick = delegate(el, 'click', {
      export() {
        try {
          const { bytes } = exportBackup();
          toast(`Backup gespeichert (${formatNumber(Math.max(1, Math.round(bytes / 1024)))} KB).`);
          draw();
        } catch (err) {
          console.error(err);
          toast('Export fehlgeschlagen.');
        }
      },
      import() { el.querySelector('#import-file')?.click(); },
      theme(btn) { storage.update('settings', (s) => { s.theme = btn.dataset.value; }); draw(); },
      motion(btn) { storage.update('settings', (s) => { s.motion = btn.dataset.value; }); draw(); },
      'remove-tag'(btn) {
        removeTag(btn.dataset.tag);
        toast(`Thema „${btn.dataset.tag}" entfernt. Bestehende Einträge behalten es.`);
        draw();
      },
      async reset() {
        const ok = await confirmDialog('Alle Aufgaben, Ziele, Logbuch-Einträge und deine Erfahrung werden von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen. Erstelle vorher ein Backup, wenn du sie behalten willst.', { title: 'Alles löschen?', confirmLabel: 'Weiter', danger: true });
        if (!ok) return;
        const sure = await confirmDialog('Wirklich alle Daten endgültig löschen?', { title: 'Letzte Bestätigung', confirmLabel: 'Endgültig löschen', danger: true });
        if (!sure) return;
        storage.resetAll();
        toast('Alle Daten wurden gelöscht. Ein neuer Anfang.');
      },
    });

    const onChange = async (e) => {
      if (e.target.id === 'import-file') {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try {
          const { payload, summary } = await readBackupFile(file);
          const ok = await confirmDialog(
            `Backup vom ${summary.exported}: ${plural(summary.tasks, 'Aufgabe', 'Aufgaben')}, ${plural(summary.goals, 'Ziel', 'Ziele')}, ${plural(summary.entries, 'Logbuch-Eintrag', 'Logbuch-Einträge')}. Deine aktuellen Daten auf diesem Gerät werden dabei vollständig ersetzt.`,
            { title: 'Backup einspielen?', confirmLabel: 'Einspielen' });
          if (!ok) return;
          applyBackup(payload);
          toast('Backup eingespielt. Willkommen zurück.');
        } catch (err) {
          toast(err.message || 'Import fehlgeschlagen.');
        }
      }
      if (e.target.id === 'setting-name') {
        storage.update('settings', (s) => { s.name = e.target.value.trim().slice(0, 40); });
        toast('Gespeichert.');
      }
    };
    el.addEventListener('change', onChange);

    draw();
    return () => { offClick(); el.removeEventListener('change', onChange); };
  },
};

function renderBackup() {
  const days = daysSinceBackup();
  const settings = storage.peek('settings');
  const status = days === null
    ? 'Du hast noch kein Backup erstellt.'
    : days === 0 ? 'Letztes Backup: heute.' : `Letztes Backup: vor ${plural(days, 'Tag', 'Tagen')} (${formatDE(toISO(new Date(settings.lastBackup)))}).`;
  return html`
    <section class="section" aria-labelledby="backup-h">
      <div class="section-head"><h2 id="backup-h">Backup</h2></div>
      <div class="card">
        <p class="soft">Deine Daten liegen nur in diesem Browser. Sichere sie regelmäßig als Datei, z. B. um sie aufs Handy zu übertragen oder vor dem Löschen des Browserverlaufs.</p>
        <div class="backup-actions">
          <button type="button" class="btn btn-primary" data-action="export">${icon('download')}Als JSON exportieren</button>
          <button type="button" class="btn btn-soft" data-action="import">${icon('upload')}Backup importieren</button>
          <input type="file" id="import-file" class="file-input" accept="application/json,.json" tabindex="-1" aria-hidden="true">
        </div>
        <p class="small backup-meta ${days === null || days > 14 ? 'warm-note' : 'muted'}">${status}${days === null || days > 14 ? ' Ein kurzer Klick genügt.' : ''}</p>
      </div>
    </section>`;
}

function renderSettings() {
  const s = storage.peek('settings');
  const themes = [{ value: 'auto', label: 'Nach Uhrzeit' }, { value: 'light', label: 'Hell' }, { value: 'dark', label: 'Dunkel' }];
  const motions = [{ value: 'auto', label: 'Normal' }, { value: 'reduced', label: 'Reduziert' }];
  return html`
    <section class="section" aria-labelledby="settings-h">
      <div class="section-head"><h2 id="settings-h">Einstellungen</h2></div>
      <div class="card settings-list">
        <div class="setting field">
          <label class="setting-title" for="setting-name">Dein Name</label>
          <input class="input" id="setting-name" value="${s.name || ''}" maxlength="40" placeholder="Für die Begrüßung (optional)" autocomplete="given-name">
        </div>
        <div class="setting">
          <span class="setting-title" id="set-theme">Stimmung</span>
          <div class="segmented" role="group" aria-labelledby="set-theme">
            ${themes.map((t) => html`<button type="button" data-action="theme" data-value="${t.value}" aria-pressed="${(s.theme || 'auto') === t.value}">${t.label}</button>`)}
          </div>
          <span class="hint">„Nach Uhrzeit" wird abends dunkel und morgens wieder hell.</span>
        </div>
        <div class="setting">
          <span class="setting-title" id="set-motion">Bewegung</span>
          <div class="segmented" role="group" aria-labelledby="set-motion">
            ${motions.map((t) => html`<button type="button" data-action="motion" data-value="${t.value}" aria-pressed="${(s.motion || 'auto') === t.value}">${t.label}</button>`)}
          </div>
          <span class="hint">Reduziert schaltet Nebel, Parallax und Übergänge ab.</span>
        </div>
        <div class="setting">
          <span class="setting-title" id="set-tags">Themen im Logbuch</span>
          <div class="chips" role="group" aria-labelledby="set-tags">
            ${allTags().map((t) => html`<span class="chip">${t}<button type="button" class="chip-x" data-action="remove-tag" data-tag="${t}" aria-label="Thema ${t} entfernen">${icon('x')}</button></span>`)}
          </div>
          <span class="hint">Neue Themen legst du direkt beim Schreiben an.</span>
        </div>
      </div>
      <div class="card danger-zone" style="margin-top: var(--space-4)">
        <div class="row-between" style="flex-wrap: wrap">
          <div>
            <p class="setting-title">Alle Daten löschen</p>
            <p class="small soft">Setzt Weitblick auf diesem Gerät vollständig zurück.</p>
          </div>
          <button type="button" class="btn btn-danger" data-action="reset">${icon('trash')}Alles löschen</button>
        </div>
      </div>
    </section>`;
}

function streakCard(title, hint, streak, history) {
  return html`
    <div class="card streak-card">
      <div class="row-between">
        <h3 class="streak-title">${title}</h3>
        <span class="ember ${streak.current ? '' : 'is-cold'}">${icon('ember')}</span>
      </div>
      <p class="streak-value"><span class="num">${streak.current}</span> <span class="streak-unit">${streak.current === 1 ? 'Tag' : 'Tage'}</span></p>
      <p class="small muted">${hint} Bestwert: ${plural(streak.best, 'Tag', 'Tage')}.</p>
      ${history ? historyDots(history) : ''}
    </div>`;
}

const STATE_LABEL = { done: 'erledigt', skipped: 'ausgesetzt', missed: 'verpasst', open: 'heute offen', none: 'nicht geplant' };

function historyDots(history) {
  return html`
    <ol class="history-dots" role="list" aria-label="Letzte ${history.length} Tage">
      ${history.map((h) => html`<li class="hd hd-${h.state}" title="${WEEKDAYS_SHORT[isoWeekday(h.iso) - 1]} ${formatDE(h.iso)}: ${STATE_LABEL[h.state]}"><span class="sr-only">${formatDE(h.iso)}: ${STATE_LABEL[h.state]}</span></li>`)}
    </ol>`;
}

/** Höhenprofil: Stationen der Stufen rund um die aktuelle. */
function ascent(info) {
  const from = Math.max(1, info.level - 3);
  const to = from + 6;
  const W = 640, H = 170;
  const rand = seededRandom('aufstieg');
  const stations = [];
  for (let l = from; l <= to; l++) {
    const i = l - from;
    const x = 40 + i * ((W - 80) / 6);
    const y = H - 30 - i * 18 - (rand() * 10);
    stations.push({ level: l, x, y });
  }
  // Weiche Linie durch alle Stationen
  const curve = (pts) => {
    let d = `M${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const mx = (a.x + b.x) / 2;
      d += ` C${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}`;
    }
    return d;
  };
  const cur = stations.find((s) => s.level === info.level);
  const next = stations.find((s) => s.level === info.level + 1);
  const px = cur.x + (next.x - cur.x) * info.progress;
  const py = cur.y + (next.y - cur.y) * info.progress;
  const walked = stations.filter((s) => s.level <= info.level);
  const walkedPath = curve([...walked, { x: px, y: py }]);
  const ridge = `M0 ${H} L0 ${stations[0].y + 20} ${curve(stations).replace(/^M[^C]+/, `L${stations[0].x} ${stations[0].y}`)} L${W} ${stations[6].y - 10} L${W} ${H} Z`;

  return html`
    <svg class="ascent" viewBox="0 0 ${W} ${H}" role="img" aria-label="Stufe ${info.level} von ${info.level + 1}: ${Math.round(info.progress * 100)} Prozent des Weges">
      <path d="${ridge}" class="ascent-ridge"/>
      <path d="${curve(stations)}" class="ascent-rest"/>
      <path d="${walkedPath}" class="ascent-done" pathLength="1"/>
      ${raw(stations.map((s) => `
        <g class="ascent-station ${s.level <= info.level ? 'is-reached' : ''} ${s.level === info.level ? 'is-current' : ''}" transform="translate(${s.x} ${s.y})">
          <circle r="${s.level === info.level ? 6 : 4.5}"/>
          <text y="-14" text-anchor="middle">${toRoman(s.level)}</text>
        </g>`).join(''))}
      <g class="ascent-climber" transform="translate(${px.toFixed(1)} ${py.toFixed(1)})"><circle r="10" class="glow"/><circle r="4"/></g>
    </svg>`;
}

export { delegate };
