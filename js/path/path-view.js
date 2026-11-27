/**
 * Weg: Stufe, Erfahrung, Serien – und (ab Meilenstein 6) Backup & Einstellungen.
 */
import { html, render, raw, delegate, formatNumber, plural, seededRandom } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { formatDE, WEEKDAYS_SHORT, isoWeekday } from '../core/dates.js';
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

        <div class="path-more"></div>
      `);
    };

    draw();
    return null;
  },
};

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
