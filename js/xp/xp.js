/**
 * Erfahrung (XP) und Stufen.
 *
 * XP werden nicht gesammelt, sondern immer aus den vorhandenen Daten
 * berechnet. So bleiben sie nach Import/Rückgängig stets stimmig und
 * lassen sich nicht durch Hin-und-her-Klicken vermehren.
 */
import { html, render, prefersReducedMotion } from '../core/dom.js';
import { storage } from '../core/storage.js';
import { bus } from '../core/bus.js';
import { totalCompletions } from '../todo/todo-store.js';
import { journalXPStats } from '../journal/journal-store.js';
import { goalXPStats } from '../goals/goals-store.js';
import { bucketXPStats } from '../bucket/bucket-store.js';

/** Wie viel Erfahrung eine Handlung bringt. */
export const XP_RULES = {
  task: 10,
  journal: 20,
  goalEntry: 5,
  milestone: 40,
  goalDone: 120,
  weeklyReview: 30,
  stage: 25,
  bucket: 50,
};

/** Namen der Stufen – ein Weg vom Aufbruch bis zum Weitblick. */
export const LEVEL_TITLES = [
  'Aufbruch', 'Erste Schritte', 'Feldarbeit', 'Ruhige Hände', 'Pfadfinder',
  'Morgenlicht', 'Steiler Hang', 'Klarer Atem', 'Über dem Nebel', 'Weite Sicht',
  'Stiller Grat', 'Eigener Wille', 'Windstille', 'Fester Tritt', 'Hoher Pass',
  'Wolkenmeer', 'Freies Land', 'Ruhender Fels', 'Gipfelnähe', 'Weitblick',
];

const LEVEL_TEXTS = [
  'Jeder Weg beginnt mit dem ersten Schritt.',
  'Du hast angefangen. Das ist mehr, als die meisten tun.',
  'Stille Arbeit, Tag für Tag. Hier wächst etwas.',
  'Was du tust, tust du mit Ruhe.',
  'Du findest deinen eigenen Pfad.',
  'Das Licht wird klarer.',
  'Es wird steiler. Du gehst weiter.',
  'Dein Atem ist ruhig, auch wenn der Weg es nicht ist.',
  'Unter dir liegt der Nebel. Vor dir die Weite.',
  'Du siehst, wie weit du gekommen bist.',
];

/** XP, die man insgesamt braucht, um eine Stufe zu erreichen. */
export function xpForLevel(level) {
  // Schritt von Stufe L zu L+1: 150 + (L − 1) · 50
  let total = 0;
  for (let l = 1; l < level; l++) total += 150 + (l - 1) * 50;
  return total;
}

export function levelTitle(level) {
  if (level <= LEVEL_TITLES.length) return LEVEL_TITLES[level - 1];
  return `${LEVEL_TITLES[LEVEL_TITLES.length - 1]} ${toRoman(level - LEVEL_TITLES.length + 1)}`;
}

export function levelText(level) {
  return LEVEL_TEXTS[(level - 1) % LEVEL_TEXTS.length];
}

export function toRoman(n) {
  const map = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [v, s] of map) { while (n >= v) { out += s; n -= v; } }
  return out;
}

/** Aufschlüsselung aller XP. */
export function xpBreakdown() {
  const tasks = totalCompletions();
  const j = journalXPStats();
  const g = goalXPStats();
  const b = bucketXPStats();
  const parts = [
    { id: 'task', label: 'Erledigte Aufgaben', count: tasks, xp: tasks * XP_RULES.task },
    { id: 'journal', label: 'Logbuch-Einträge', count: j.entries, xp: j.entries * XP_RULES.journal },
    { id: 'weekly', label: 'Wochenrückblicke', count: j.weekly, xp: j.weekly * XP_RULES.weeklyReview },
    { id: 'goalEntry', label: 'Schritte zu Zielen', count: g.entries, xp: g.entries * XP_RULES.goalEntry },
    { id: 'milestone', label: 'Erreichte Meilensteine', count: g.milestones, xp: g.milestones * XP_RULES.milestone },
    { id: 'goalDone', label: 'Erreichte Gipfel', count: g.completed, xp: g.completed * XP_RULES.goalDone },
    { id: 'stage', label: 'Erreichte Etappen', count: g.stages, xp: g.stages * XP_RULES.stage },
    { id: 'bucket', label: 'Erlebtes (Bucket List)', count: b.done, xp: b.done * XP_RULES.bucket },
  ];
  return { parts, total: parts.reduce((s, p) => s + p.xp, 0) };
}

export function totalXP() {
  return xpBreakdown().total;
}

/** Stufe und Fortschritt zur nächsten. */
export function levelInfo(xp = totalXP()) {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const base = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return {
    xp,
    level,
    title: levelTitle(level),
    roman: toRoman(level),
    inLevel: xp - base,
    needed: next - base,
    toNext: next - xp,
    progress: (xp - base) / (next - base),
  };
}

/* ------------------------------------------------------------------ */
/* Anzeige oben rechts & Stufenaufstieg                               */
/* ------------------------------------------------------------------ */
function ring(progress) {
  const r = 12.5;
  const c = 2 * Math.PI * r;
  return html`<svg class="lvl-ring" viewBox="0 0 30 30" aria-hidden="true">
    <circle cx="15" cy="15" r="${r}" fill="none" stroke="currentColor" stroke-opacity="0.15" stroke-width="2"/>
    <circle cx="15" cy="15" r="${r}" fill="none" stroke="var(--warm)" stroke-width="2" stroke-linecap="round"
      stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - progress)).toFixed(2)}" transform="rotate(-90 15 15)" class="lvl-ring-fg"/>
  </svg>`;
}

function renderChip(info) {
  const chip = document.getElementById('level-chip');
  if (!chip) return;
  chip.setAttribute('aria-label', `Stufe ${info.level}, ${info.title}. ${info.xp} XP, noch ${info.toNext} bis zur nächsten Stufe. Zu deinem Weg.`);
  chip.title = `${info.xp} XP · noch ${info.toNext} XP bis Stufe ${info.level + 1}`;
  render(chip, html`
    <span class="lvl-badge">${ring(info.progress)}<span class="lvl-num">${info.roman}</span></span>
    <span class="lvl-title">${info.title}</span>`);
}

let lastInfo = null;

function update({ source } = {}) {
  const info = levelInfo();
  renderChip(info);
  const xpState = storage.peek('xp');
  const seen = xpState.seenLevel || 1;

  if (info.level > seen) {
    storage.update('xp', (d) => { d.seenLevel = info.level; });
    // Nach Import oder beim ersten Laden still übernehmen
    if (source !== 'import' && source !== 'other-tab' && lastInfo) {
      setTimeout(() => celebrate({
        eyebrow: 'Neue Stufe',
        roman: info.roman,
        title: info.title,
        text: levelText(info.level),
      }), 900);
    }
  }
  lastInfo = info;
}

export function initXP() {
  update({ source: 'init' });
  bus.on('data:changed', ({ key, source }) => {
    if (key === 'xp' || key === 'settings' || key === 'meta') return;
    update({ source });
  });
}

/**
 * Ruhiger Vollbild-Moment (Stufenaufstieg, Gipfel erreicht).
 * Schließt per Klick, Escape oder nach einigen Sekunden.
 */
export function celebrate({ eyebrow, title, text, roman, xp }) {
  document.querySelector('.levelup')?.remove();
  const el = document.createElement('div');
  el.className = 'levelup';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', `${eyebrow}: ${title}`);
  render(el, html`
    <div>
      <p class="eyebrow">${eyebrow}</p>
      ${roman ? html`<div class="roman" aria-hidden="true">${roman}</div>` : ''}
      <h2>${title}</h2>
      ${text ? html`<p>${text}</p>` : ''}
      ${xp ? html`<p class="levelup-xp">+${xp} XP</p>` : ''}
      <button type="button" class="btn btn-soft levelup-close">Weiter</button>
    </div>`);
  document.body.append(el);
  const opener = document.activeElement;
  el.querySelector('.levelup-close').focus({ preventScroll: true });

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    el.classList.add('is-leaving');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => { el.remove(); opener?.focus?.({ preventScroll: true }); }, prefersReducedMotion() ? 0 : 1100);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  el.addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  setTimeout(close, 7000);
}
