/**
 * Wetter-Partikel im Hintergrund: Regen, Schnee und Sturm (mit seltenem,
 * weichem Wetterleuchten). Läuft auf einem Canvas hinter dem Inhalt und
 * pausiert, wenn die Seite nicht sichtbar ist oder Bewegung reduziert ist.
 */
import { prefersReducedMotion } from './dom.js';

const PROFILES = {
  rain: { kind: 'rain', density: 1 / 7000, speed: [11, 16], length: [14, 24], wind: 1.6, alpha: 0.32 },
  storm: { kind: 'rain', density: 1 / 3600, speed: [16, 23], length: [18, 32], wind: 4.5, alpha: 0.38, flash: true },
  snow: { kind: 'snow', density: 1 / 9000, speed: [0.5, 1.3], size: [1.1, 2.8], wind: 0.35, alpha: 0.85 },
};

let canvas, ctx, flashEl;
let profile = null;
let particles = [];
let raf = 0;
let last = 0;
let dark = false;
let flashTimer = 0;

export function initWeather(container) {
  canvas = document.createElement('canvas');
  canvas.className = 'weather-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  flashEl = document.createElement('div');
  flashEl.className = 'weather-flash';
  flashEl.setAttribute('aria-hidden', 'true');
  container.append(flashEl, canvas);
  ctx = canvas.getContext('2d');
  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  resize();
}

/** Wetter setzen: 'rain' | 'storm' | 'snow' | alles andere = keine Partikel. */
export function setWeather(weather, { isDark = false } = {}) {
  dark = isDark;
  const next = PROFILES[weather] || null;
  if (next === profile) return;
  profile = next;
  spawnAll();
  scheduleFlash();
  start();
}

function resize() {
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  spawnAll();
}

const rnd = ([a, b]) => a + Math.random() * (b - a);

function makeParticle(anywhere) {
  const w = window.innerWidth, h = window.innerHeight;
  const p = {
    x: Math.random() * (w + 200) - 100,
    y: anywhere ? Math.random() * h : -30 - Math.random() * 60,
    v: rnd(profile.speed),
    phase: Math.random() * Math.PI * 2,
  };
  if (profile.kind === 'rain') p.len = rnd(profile.length);
  else p.r = rnd(profile.size);
  return p;
}

function spawnAll() {
  particles = [];
  if (!profile || !canvas) return;
  const count = Math.round(window.innerWidth * window.innerHeight * profile.density);
  for (let i = 0; i < count; i++) particles.push(makeParticle(true));
}

function start() {
  if (raf || !profile || document.hidden) { if (!profile) clear(); return; }
  if (prefersReducedMotion()) { clear(); return; }
  last = performance.now();
  raf = requestAnimationFrame(frame);
}

function stop() {
  cancelAnimationFrame(raf);
  raf = 0;
}

function clear() {
  stop();
  ctx?.clearRect(0, 0, canvas.width, canvas.height);
}

function frame(now) {
  raf = 0;
  if (!profile) { clear(); return; }
  if (prefersReducedMotion()) { clear(); return; }
  const dt = Math.min(3, (now - last) / 16.67);
  last = now;
  const w = window.innerWidth, h = window.innerHeight;
  ctx.clearRect(0, 0, w, h);

  if (profile.kind === 'rain') {
    ctx.strokeStyle = dark ? `rgba(190, 205, 220, ${profile.alpha * 0.8})` : `rgba(255, 255, 255, ${profile.alpha})`;
    ctx.lineWidth = 1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const p of particles) {
      p.y += p.v * dt;
      p.x += profile.wind * dt;
      if (p.y > h + 30 || p.x > w + 100) Object.assign(p, makeParticle(false));
      const k = p.len / p.v;
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - profile.wind * k, p.y - p.len);
    }
    ctx.stroke();
  } else {
    ctx.fillStyle = dark ? 'rgba(225, 232, 240, 0.75)' : `rgba(255, 255, 255, ${profile.alpha})`;
    ctx.beginPath();
    for (const p of particles) {
      p.phase += 0.012 * dt;
      p.y += p.v * dt;
      p.x += (Math.sin(p.phase) * 0.45 + profile.wind) * dt;
      if (p.y > h + 10) Object.assign(p, makeParticle(false));
      ctx.moveTo(p.x + p.r, p.y);
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  raf = requestAnimationFrame(frame);
}

/** Seltenes, weiches Wetterleuchten bei Sturm */
function scheduleFlash() {
  clearTimeout(flashTimer);
  if (!profile?.flash) return;
  flashTimer = setTimeout(() => {
    if (profile?.flash && !document.hidden && !prefersReducedMotion()) {
      flashEl.classList.remove('is-on');
      void flashEl.offsetWidth;
      flashEl.classList.add('is-on');
    }
    scheduleFlash();
  }, 18000 + Math.random() * 30000);
}
