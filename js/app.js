/**
 * Weitblick – Einstiegspunkt: Stimmung, Navigation, Router, Offline-Modus.
 */
import { initAmbience } from './core/ambience.js';
import { openSkyPanel } from './core/sky-panel.js';
import { addRoute, startRouter, refresh } from './core/router.js';
import { bus } from './core/bus.js';
import { storage } from './core/storage.js';
import { todayISO } from './core/dates.js';
import { toast } from './core/ui.js';
import { html, render } from './core/dom.js';
import { icon } from './core/icons.js';

import { homeView } from './home/home-view.js';
import { todoView } from './todo/todo-view.js';
import { goalsView, goalDetailView } from './goals/goals-view.js';
import { journalView } from './journal/journal-view.js';
import { pathView } from './path/path-view.js';
import { bucketView } from './bucket/bucket-view.js';
import { initXP } from './xp/xp.js';

const NAV = [
  { href: '#/heute', label: 'Heute', icon: 'today' },
  { href: '#/aufgaben', label: 'Aufgaben', icon: 'tasks' },
  { href: '#/ziele', label: 'Ziele', icon: 'goals' },
  { href: '#/logbuch', label: 'Logbuch', icon: 'journal' },
  { href: '#/weg', label: 'Weg', icon: 'path' },
];

function renderNav() {
  render(document.getElementById('nav'), html`
    <ul role="list">
      ${NAV.map((item) => html`<li><a href="${item.href}">${icon(item.icon)}<span>${item.label}</span></a></li>`)}
    </ul>`);
}

/** Um Mitternacht beginnt ein neuer Tag: Ansicht neu aufbauen. */
function watchDayChange() {
  let day = todayISO();
  const check = () => {
    const now = todayISO();
    if (now !== day) {
      day = now;
      bus.emit('day:changed', now);
      refresh();
    }
  };
  setInterval(check, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}

function watchStorageErrors() {
  let warned = false;
  bus.on('storage:error', ({ kind }) => {
    if (kind === 'write' && !warned) {
      warned = true;
      toast('Speichern ist gerade nicht möglich. Bitte erstelle ein Backup unter „Weg".', { duration: 8000 });
    }
  });
  if (!storage.persistent) {
    setTimeout(() => toast('Dein Browser erlaubt kein dauerhaftes Speichern. Änderungen gehen beim Schließen verloren.', { duration: 9000 }), 1200);
  }
  // Daten von außen geändert (Import, anderer Tab) → Ansicht neu aufbauen
  bus.on('data:changed', ({ key, source }) => {
    if (key === '*' || source === 'other-tab') refresh();
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol === 'file:') return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('[sw] Registrierung fehlgeschlagen', err));
  });
}

function boot() {
  initAmbience();
  renderNav();
  document.getElementById('sky-btn')?.addEventListener('click', () => openSkyPanel());

  addRoute('/heute', homeView);
  addRoute('/aufgaben', todoView);
  addRoute('/aufgaben/:date', todoView);
  addRoute('/ziele', goalsView);
  addRoute('/ziele/bucketliste', bucketView);
  addRoute('/ziele/:id', goalDetailView);
  addRoute('/logbuch', journalView);
  addRoute('/logbuch/:tab', journalView);
  addRoute('/weg', pathView);

  initXP();
  watchStorageErrors();
  watchDayChange();
  startRouter(document.getElementById('main'));
  registerServiceWorker();
}

boot();
