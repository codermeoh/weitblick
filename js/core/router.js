/**
 * Schlanker Hash-Router: #/heute, #/ziele/abc …
 * Eine Ansicht ist ein Objekt { title, wide?, mount(el, params) → cleanup? }.
 */
import { bus } from './bus.js';

const routes = [];
let mainEl;
let current = { cleanup: null, path: null, view: null, params: null };

export function addRoute(pattern, view) {
  const keys = [];
  const regex = new RegExp('^' + pattern.replace(/\/:([^/]+)/g, (_, key) => { keys.push(key); return '/([^/]+)'; }) + '/?$');
  routes.push({ regex, keys, view, pattern });
}

export function navigate(path, { replace = false } = {}) {
  const hash = '#' + path;
  if (replace) history.replaceState(null, '', hash);
  else if (location.hash !== hash) { location.hash = hash; return; }
  handle();
}

export function currentPath() {
  return (location.hash || '#/heute').slice(1);
}

function match(path) {
  const [clean, query = ''] = path.split('?');
  for (const r of routes) {
    const m = clean.match(r.regex);
    if (m) {
      const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      params.query = Object.fromEntries(new URLSearchParams(query));
      return { route: r, params };
    }
  }
  return null;
}

/** Aktuelle Ansicht neu aufbauen (z. B. nach Datenimport oder Tageswechsel). */
export function refresh() {
  handle({ keepScroll: true, keepFocus: true });
}

function handle({ keepScroll = false, keepFocus = false } = {}) {
  const path = currentPath();
  const found = match(path);
  if (!found) { navigate('/heute', { replace: true }); return; }

  const scroll = window.scrollY;
  try { current.cleanup?.(); } catch (err) { console.error(err); }

  const { route, params } = found;
  mainEl.classList.toggle('is-wide', !!route.view.wide);
  mainEl.innerHTML = '';
  const container = document.createElement('div');
  container.className = 'view';
  if (keepScroll) container.style.animation = 'none';
  mainEl.append(container);

  let cleanup = null;
  try {
    cleanup = route.view.mount(container, params) || null;
  } catch (err) {
    console.error('[router] Ansicht konnte nicht geladen werden', err);
    container.innerHTML = '<div class="empty"><p class="serif">Hier ist etwas schiefgelaufen.</p><p>Lade die Seite bitte neu.</p></div>';
  }
  current = { cleanup, path, view: route.view, params };

  const title = typeof route.view.title === 'function' ? route.view.title(params) : route.view.title;
  document.title = title ? `${title} · Weitblick` : 'Weitblick';

  // Navigation markieren
  const section = '/' + (path.split('/')[1] || 'heute').split('?')[0];
  document.querySelectorAll('.nav a').forEach((a) => {
    if (a.getAttribute('href') === '#' + section) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  window.scrollTo({ top: keepScroll ? scroll : 0, behavior: 'instant' });

  if (!keepFocus) {
    // Fokus für Screenreader auf die Überschrift setzen
    const heading = container.querySelector('h1');
    if (heading && document.body.dataset.navigated) {
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
    document.body.dataset.navigated = '1';
  }
  bus.emit('route:changed', { path, params });
}

export function startRouter(el) {
  mainEl = el;
  window.addEventListener('hashchange', () => handle());
  handle();
}
