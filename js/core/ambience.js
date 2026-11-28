/**
 * Stimmung: aquarellartige Berglandschaft im Hintergrund, deren Licht sich
 * über den Tag verändert (Morgen, Tag, Dämmerung, Nacht), ziehender Nebel
 * und sanftes Parallax.
 */
import { seededRandom, prefersReducedMotion } from './dom.js';
import { storage } from './storage.js';
import { bus } from './bus.js';
import { initWeather, setWeather } from './weather.js';
import { updateSound, armSound } from './sound.js';

/* ------------------------------------------------------------------ */
/* Lichtstimmungen als Stützpunkte über 24 Stunden                    */
/* ------------------------------------------------------------------ */
const KEYFRAMES = [
  { h: 0,    sky: ['#0e1823', '#1a2836', '#2b3a47'], mtn: ['#2a3846', '#1f2c38', '#18232c'], mist: '#4a5866', glow: '#c9d3dc' },
  { h: 4.5,  sky: ['#1c2a3a', '#36455a', '#5b6274'], mtn: ['#3d4a5b', '#303c4a', '#252f37'], mist: '#6c7584', glow: '#d8c7c0' },
  { h: 6.2,  sky: ['#6f8399', '#b7a9a7', '#e2c3a3'], mtn: ['#8a8f9d', '#6f7785', '#55604f'], mist: '#e6dccf', glow: '#ffe1b8' },
  { h: 8.5,  sky: ['#93aabd', '#cfd0c6', '#ead9bd'], mtn: ['#a3afba', '#82919d', '#66745c'], mist: '#efebe2', glow: '#fff0d4' },
  { h: 12,   sky: ['#97afc1', '#c8d4d8', '#e7e5db'], mtn: ['#a9b7c2', '#8797a3', '#6c7b63'], mist: '#f0f1ec', glow: '#fff6e2' },
  { h: 16.5, sky: ['#98aab9', '#cfd0c7', '#e8d8ba'], mtn: ['#a3adb5', '#84909a', '#66725a'], mist: '#ede8dc', glow: '#ffeccc' },
  { h: 18.8, sky: ['#5f6f88', '#a7949a', '#d8ad89'], mtn: ['#7d7d8d', '#5f6575', '#4a5244'], mist: '#d9c7bb', glow: '#ffcf9f' },
  { h: 20.3, sky: ['#2c3a52', '#555b72', '#8a7681'], mtn: ['#4b5165', '#3a4152', '#2c3339'], mist: '#7d7987', glow: '#e9c7b0' },
  { h: 21.8, sky: ['#121e2b', '#20303f', '#33414f'], mtn: ['#2e3b4a', '#222f3b', '#1a242d'], mist: '#4e5b69', glow: '#cdd6df' },
  { h: 24,   sky: ['#0e1823', '#1a2836', '#2b3a47'], mtn: ['#2a3846', '#1f2c38', '#18232c'], mist: '#4a5866', glow: '#c9d3dc' },
];

/** Grobe Phase für Texte und Logik */
export function phaseOf(hours) {
  if (hours >= 5 && hours < 10) return 'morning';
  if (hours >= 10 && hours < 17) return 'day';
  if (hours >= 17 && hours < 21) return 'dusk';
  return 'night';
}

const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v + (B[i] - v) * t));
};
const smooth = (t) => t * t * (3 - 2 * t);

function paletteAt(hours) {
  let i = 0;
  while (i < KEYFRAMES.length - 2 && KEYFRAMES[i + 1].h <= hours) i++;
  const a = KEYFRAMES[i], b = KEYFRAMES[i + 1];
  const t = smooth(Math.min(1, Math.max(0, (hours - a.h) / (b.h - a.h))));
  return {
    sky: a.sky.map((c, k) => mix(c, b.sky[k], t)),
    mtn: a.mtn.map((c, k) => mix(c, b.mtn[k], t)),
    mist: mix(a.mist, b.mist, t),
    glow: mix(a.glow, b.glow, t),
  };
}

/* ------------------------------------------------------------------ */
/* Landschaft erzeugen                                                */
/* ------------------------------------------------------------------ */
const W = 1600;
const H = 1000;

/** Bergkamm per Mittelpunkt-Verschiebung → weiche Pfadkurve */
function ridge(rand, { base, amp, rough, peaks = [] }) {
  const n = 64;
  const pts = new Array(n + 1).fill(0).map((_, i) => ({ x: (i / n) * W, y: base }));
  // Grundform: einzelne markante Gipfel
  for (const p of peaks) {
    for (const pt of pts) {
      const d = (pt.x - p.x) / p.w;
      pt.y -= p.h * Math.exp(-d * d * 2.2);
    }
  }
  // Zufällige Verschiebung in mehreren Stufen
  let step = n;
  let scale = amp;
  while (step > 1) {
    const half = step / 2;
    for (let i = half; i < n; i += step) {
      pts[i].y += (rand() - 0.5) * scale;
    }
    step = half;
    scale *= rough;
  }
  // Glätten
  let d = `M -20 ${H + 20} L -20 ${pts[0].y.toFixed(1)} `;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[i + 1];
    const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
    d += `Q ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)} `;
  }
  d += `L ${W + 20} ${pts[n].y.toFixed(1)} L ${W + 20} ${H + 20} Z`;
  return d;
}

/** Nebelbänder als weiche Ellipsen, zweimal nebeneinander für endloses Ziehen */
function mistBand(rand, y, count, spread) {
  let out = '';
  for (let copy = 0; copy < 2; copy++) {
    const r2 = seededRandom(Math.floor(y * 13 + count));
    for (let i = 0; i < count; i++) {
      const cx = copy * W + (i / count) * W + r2() * 120;
      const cy = y + (r2() - 0.5) * spread;
      const rx = 180 + r2() * 260;
      const ry = 18 + r2() * 26;
      out += `<ellipse cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" rx="${rx.toFixed(0)}" ry="${ry.toFixed(0)}" />`;
    }
  }
  return out;
}

/** Wolkenbänder am Himmel (zweimal nebeneinander für endloses Ziehen) */
function cloudBand() {
  let out = '';
  for (let copy = 0; copy < 2; copy++) {
    // Gleiche Saat für beide Kopien, damit der Übergang nahtlos ist
    const r2 = seededRandom('wolkenband');
    for (let i = 0; i < 9; i++) {
      const cx = copy * W + (i / 9) * W + r2() * 140;
      const cy = 90 + r2() * 300;
      out += `<ellipse cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" rx="${(160 + r2() * 220).toFixed(0)}" ry="${(30 + r2() * 40).toFixed(0)}"/>`;
    }
  }
  return out;
}

/** Ackerfurchen und ein einzelner Baum im Vordergrund (stille Farm) */
function fieldLines(rand) {
  let out = '';
  for (let i = 0; i < 9; i++) {
    const y = 905 + i * 11;
    const x1 = 860 + i * 18 + rand() * 10;
    const x2 = 1560 - i * 8;
    out += `<path d="M ${x1} ${y} Q ${(x1 + x2) / 2} ${y - 10 - i} ${x2} ${y + 4}" />`;
  }
  return out;
}

function tree(x, y, s) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M0 0 L0 -38" stroke-width="3" stroke-linecap="round"/>
    <path d="M0 -20 L-9 -30 M0 -26 L8 -35" stroke-width="2" stroke-linecap="round"/>
    <ellipse cx="0" cy="-52" rx="20" ry="24" />
    <ellipse cx="-12" cy="-40" rx="13" ry="12" />
    <ellipse cx="13" cy="-42" rx="12" ry="13" />
  </g>`;
}

function buildLandscape() {
  const rand = seededRandom('weitblick-vinland');
  const far = ridge(rand, {
    base: 620, amp: 120, rough: 0.52,
    peaks: [{ x: 420, w: 180, h: 210 }, { x: 1080, w: 140, h: 330 }, { x: 1350, w: 160, h: 170 }],
  });
  const mid = ridge(rand, {
    base: 720, amp: 80, rough: 0.5,
    peaks: [{ x: 230, w: 260, h: 110 }, { x: 780, w: 300, h: 70 }, { x: 1500, w: 220, h: 120 }],
  });
  const near = ridge(rand, { base: 860, amp: 60, rough: 0.45, peaks: [{ x: 300, w: 380, h: 60 }, { x: 1250, w: 500, h: 40 }] });
  const front = ridge(rand, { base: 935, amp: 26, rough: 0.4, peaks: [{ x: 1100, w: 400, h: 30 }] });

  // Sterne
  const starRand = seededRandom('sterne');
  let stars = '';
  for (let i = 0; i < 90; i++) {
    const x = starRand() * W, y = starRand() * 520, r = 0.6 + starRand() * 1.3;
    stars += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${r.toFixed(2)}" opacity="${(0.3 + starRand() * 0.6).toFixed(2)}"/>`;
  }

  return `
<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="wc-edge" x="-5%" y="-10%" width="110%" height="130%">
      <feTurbulence type="fractalNoise" baseFrequency="0.012 0.03" numOctaves="3" seed="7" result="noise"/>
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="18" xChannelSelector="R" yChannelSelector="G" result="disp"/>
      <feGaussianBlur in="disp" stdDeviation="1.2" result="soft"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.004 0.012" numOctaves="2" seed="3" result="pigment"/>
      <feColorMatrix in="pigment" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -1.4 1.15" result="pigmentAlpha"/>
      <feComposite in="soft" in2="pigmentAlpha" operator="in" result="washed"/>
      <feMerge><feMergeNode in="soft" /><feMergeNode in="washed" /></feMerge>
    </filter>
    <filter id="wc-blur" x="-20%" y="-50%" width="140%" height="200%">
      <feGaussianBlur stdDeviation="22"/>
    </filter>
    <filter id="glow-blur" x="-100%" y="-100%" width="300%" height="300%">
      <feGaussianBlur stdDeviation="40"/>
    </filter>
    <linearGradient id="fade-far" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="var(--mtn-far)" stop-opacity="0.92"/>
      <stop offset="1" stop-color="var(--mtn-far)" stop-opacity="0.55"/>
    </linearGradient>
    <linearGradient id="fade-mid" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="var(--mtn-mid)" stop-opacity="0.95"/>
      <stop offset="1" stop-color="var(--mtn-mid)" stop-opacity="0.7"/>
    </linearGradient>
    <linearGradient id="fade-near" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="var(--mtn-near)" stop-opacity="0.96"/>
      <stop offset="1" stop-color="var(--mtn-near)" stop-opacity="1"/>
    </linearGradient>
    <!-- Schneegrenze: weiß = Schnee sichtbar; die Höhe wird je nach Jahreszeit verschoben -->
    <linearGradient id="snowline-grad" x1="0" y1="0" x2="0" y2="${H}" gradientUnits="userSpaceOnUse">
      <stop class="snow-stop-a" offset="0.42" stop-color="#fff"/>
      <stop class="snow-stop-b" offset="0.47" stop-color="#000"/>
    </linearGradient>
    <mask id="snow-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" fill="url(#snowline-grad)"/>
    </mask>
    <filter id="cloud-blur" x="-30%" y="-100%" width="160%" height="300%">
      <feGaussianBlur stdDeviation="28"/>
    </filter>
  </defs>

  <g class="stars" fill="#f4efe2" style="opacity:0">${stars}</g>

  <g class="celestial">
    <circle class="celestial-glow" cx="0" cy="0" r="160" fill="var(--glow)" opacity="0.55" filter="url(#glow-blur)"/>
    <circle class="celestial-disc" cx="0" cy="0" r="34" fill="var(--glow)" opacity="0.9"/>
  </g>

  <g class="layer clouds" data-depth="0.008">
    <g class="mist-drift slow"><g fill="var(--cloud)" filter="url(#cloud-blur)">${cloudBand()}</g></g>
  </g>

  <g class="layer" data-depth="0.015">
    <path d="${far}" fill="url(#fade-far)" filter="url(#wc-edge)"/>
    <path class="snowcap" d="${far}" fill="var(--snowcap)" mask="url(#snow-mask)" filter="url(#wc-edge)"/>
  </g>
  <g class="layer" data-depth="0.03">
    <g class="mist-drift slow"><g class="mist-breathe" fill="var(--mist)" opacity="0.7" filter="url(#wc-blur)">${mistBand(rand, 640, 7, 40)}</g></g>
  </g>
  <g class="layer" data-depth="0.045">
    <path d="${mid}" fill="url(#fade-mid)" filter="url(#wc-edge)"/>
  </g>
  <g class="layer" data-depth="0.06">
    <g class="mist-drift"><g class="mist-breathe" fill="var(--mist)" opacity="0.75" filter="url(#wc-blur)">${mistBand(rand, 770, 8, 50)}</g></g>
  </g>
  <g class="layer mist-extra" data-depth="0.07">
    <g class="mist-drift slow"><g fill="var(--mist)" filter="url(#wc-blur)">${mistBand(rand, 720, 10, 120)}</g></g>
  </g>
  <g class="layer" data-depth="0.08">
    <path d="${near}" fill="url(#fade-near)" filter="url(#wc-edge)"/>
    <g fill="var(--mtn-near)" stroke="var(--mtn-near)" opacity="0.95">${tree(1210, 846, 1)}${tree(1262, 851, 0.7)}</g>
  </g>
  <g class="layer" data-depth="0.11">
    <path d="${front}" fill="var(--mtn-near)" filter="url(#wc-edge)"/>
    <path d="${front}" fill="#0b1015" opacity="0.14" filter="url(#wc-edge)"/>
    <g fill="none" stroke="var(--mist)" stroke-width="1.4" opacity="0.18" stroke-linecap="round">${fieldLines(rand)}</g>
  </g>
</svg>`;
}

/* ------------------------------------------------------------------ */
/* Licht anwenden                                                     */
/* ------------------------------------------------------------------ */
let root;
let landscapeEl;
let lastPhase = null;
let lastTheme = null;

function currentHours(date = new Date()) {
  return date.getHours() + date.getMinutes() / 60;
}

/* Feste Tageszeiten, wenn sie manuell gewählt wurden */
export const TIMES = {
  auto: { label: 'Automatisch' },
  morning: { label: 'Morgen', hours: 7.4 },
  day: { label: 'Tag', hours: 12.5 },
  dusk: { label: 'Dämmerung', hours: 19.3 },
  night: { label: 'Nacht', hours: 23 },
};

/* Wetter: Grauton, mit dem Himmel und Berge überzogen werden */
export const WEATHERS = {
  clear: { label: 'Klar', gray: null, amt: 0, clouds: 0.08, mist: 0 },
  clouds: { label: 'Wolken', gray: '#a9b1b7', amt: 0.26, clouds: 0.85, mist: 0.05 },
  mist: { label: 'Nebel', gray: '#cfd3d2', amt: 0.38, clouds: 0.35, mist: 0.5 },
  rain: { label: 'Regen', gray: '#86909a', amt: 0.4, clouds: 0.95, mist: 0.15 },
  snow: { label: 'Schnee', gray: '#d6dadd', amt: 0.38, clouds: 0.75, mist: 0.2 },
  storm: { label: 'Sturm', gray: '#6c7781', amt: 0.48, clouds: 1, mist: 0.1 },
};

/* Jahreszeiten: Farbe der Wiesen und Höhe der Schneegrenze (Anteil der Bildhöhe) */
export const SEASONS = {
  auto: { label: 'Automatisch' },
  spring: { label: 'Frühling', near: '#7a925c', amt: 0.32, snowline: 0.445 },
  summer: { label: 'Sommer', near: '#6b8652', amt: 0.28, snowline: 0.38 },
  autumn: { label: 'Herbst', near: '#957f50', amt: 0.4, snowline: 0.425 },
  winter: { label: 'Winter', near: '#dde2e4', nearDark: '#5c6871', amt: 0.6, snowline: 0.53 },
};

export function skySettings() {
  const sky = storage.peek('settings').sky || {};
  return {
    time: TIMES[sky.time] ? sky.time : 'auto',
    weather: WEATHERS[sky.weather] ? sky.weather : 'clear',
    season: SEASONS[sky.season] ? sky.season : 'auto',
    sound: !!sky.sound,
    volume: typeof sky.volume === 'number' ? sky.volume : 0.4,
  };
}

/** Jahreszeit nach Monat (Nordhalbkugel). */
export function seasonFor(date = new Date()) {
  const m = date.getMonth();
  if (m === 11 || m <= 1) return 'winter';
  if (m <= 4) return 'spring';
  if (m <= 7) return 'summer';
  return 'autumn';
}

const isNight = (hours) => hours >= 20.6 || hours < 6.3;

/** Relative Helligkeit einer Farbe (0 = schwarz, 1 = weiß) */
function luminance(hex) {
  return hexToRgb(hex)
    .map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
}

function themeFor(hours) {
  const pref = storage.peek('settings').theme || 'auto';
  if (pref === 'light' || pref === 'dark') return pref;
  return isNight(hours) ? 'dark' : 'light';
}

export function applyLight(date = new Date()) {
  const sky = skySettings();
  const realHours = currentHours(date);
  const baseHours = sky.time === 'auto' ? realHours : TIMES[sky.time].hours;
  let theme = themeFor(baseHours);
  // Feste Wahl (hell/dunkel) gegen die Tageszeit: passendes Licht wählen, damit Text lesbar bleibt
  let hours = baseHours;
  if (theme === 'dark' && !isNight(baseHours)) hours = 22.5;
  if (theme === 'light' && isNight(baseHours)) hours = 9;
  const p = paletteAt(hours);

  const w = WEATHERS[sky.weather];
  // Automatisch: wird der Himmel durch das Wetter (z. B. Sturm in der Dämmerung) zu dunkel,
  // wechselt die Oberfläche auf dunkel, damit Schrift lesbar bleibt
  if ((storage.peek('settings').theme || 'auto') === 'auto' && theme === 'light' && w.gray) {
    const top = mix(p.sky[0], w.gray, w.amt);
    const mid = mix(p.sky[1], w.gray, w.amt);
    if ((luminance(top) + luminance(mid)) / 2 < 0.2) theme = 'dark';
  }

  // Wetter: Himmel und Berge mit einem passenden Grau überziehen
  if (w.gray) {
    const gray = theme === 'dark' ? mix(w.gray, '#0b1219', 0.72) : w.gray;
    p.sky = p.sky.map((c) => mix(c, gray, w.amt));
    p.mtn = p.mtn.map((c, i) => mix(c, gray, w.amt * (0.7 - i * 0.18)));
    p.glow = mix(p.glow, gray, w.amt * 0.8);
  }
  if (w.mist) {
    p.mtn = p.mtn.map((c, i) => mix(c, p.mist, w.mist * (0.85 - i * 0.25)));
  }

  // Jahreszeit: Wiesen färben, Schneegrenze verschieben
  const seasonId = sky.season === 'auto' ? seasonFor(date) : sky.season;
  const season = SEASONS[seasonId];
  const nearTarget = theme === 'dark' ? (season.nearDark || mix(season.near, '#0b1219', 0.6)) : season.near;
  p.mtn[2] = mix(p.mtn[2], nearTarget, season.amt);
  const snowcap = mix('#f4f3ef', p.mtn[0], theme === 'dark' ? 0.55 : 0.1);
  const cloud = theme === 'dark' ? mix(p.sky[1], '#c9d0d6', 0.25) : mix(p.sky[2], '#ffffff', 0.35);

  const s = root.style;
  s.setProperty('--snowcap', snowcap);
  s.setProperty('--cloud', cloud);
  s.setProperty('--cloud-opacity', String(w.clouds));
  s.setProperty('--mist-boost', String(w.mist));
  root.dataset.weather = sky.weather;
  root.dataset.season = seasonId;
  if (landscapeEl) {
    const a = landscapeEl.querySelector('.snow-stop-a');
    const b = landscapeEl.querySelector('.snow-stop-b');
    const line = season.snowline + (sky.weather === 'snow' ? 0.04 : 0);
    a?.setAttribute('offset', (line - 0.05).toFixed(3));
    b?.setAttribute('offset', line.toFixed(3));
  }
  bus.emit('ambience:sky', { ...sky, season: seasonId, theme });

  s.setProperty('--sky-top', p.sky[0]);
  s.setProperty('--sky-mid', p.sky[1]);
  s.setProperty('--sky-horizon', p.sky[2]);
  s.setProperty('--mtn-far', p.mtn[0]);
  s.setProperty('--mtn-mid', p.mtn[1]);
  s.setProperty('--mtn-near', p.mtn[2]);
  s.setProperty('--mist', p.mist);
  s.setProperty('--glow', p.glow);

  if (theme !== lastTheme) {
    root.dataset.theme = theme;
    lastTheme = theme;
  }
  const phase = phaseOf(sky.time === 'auto' ? realHours : baseHours);
  root.dataset.phase = phase;
  if (phase !== lastPhase) {
    lastPhase = phase;
    bus.emit('ambience:phase', phase);
  }

  const meta = document.getElementById('meta-theme-color');
  if (meta) meta.setAttribute('content', p.sky[0]);

  // Sonne von 6 bis 20 Uhr, Mond in der Nacht – jeweils auf einem flachen Bogen
  if (!landscapeEl) return;
  const cel = landscapeEl.querySelector('.celestial');
  const stars = landscapeEl.querySelector('.stars');
  const disc = landscapeEl.querySelector('.celestial-disc');
  let t;
  let isSun = hours >= 6 && hours < 20.5;
  if (isSun) t = (hours - 6) / 14.5;
  else t = ((hours >= 20.5 ? hours - 20.5 : hours + 3.5) / 9.5);
  const x = 180 + t * (W - 360);
  const y = 600 - Math.sin(t * Math.PI) * 430;
  cel.setAttribute('transform', `translate(${x.toFixed(0)} ${y.toFixed(0)})`);
  disc.setAttribute('r', isSun ? '34' : '22');
  // Hinter Wolken verblassen Sonne, Mond und Sterne
  const veil = 1 - w.clouds * 0.85;
  disc.setAttribute('opacity', ((isSun ? 0.85 : 0.95) * veil).toFixed(2));
  cel.style.opacity = String(Math.max(0.15, veil));
  const starOpacity = theme === 'dark' ? 0.9 : (hours < 6.5 || hours > 20) ? 0.3 : 0;
  stars.style.opacity = String(starOpacity * veil);
}

/* ------------------------------------------------------------------ */
/* Parallax: Scrollen + (am Desktop) Mausbewegung                     */
/* ------------------------------------------------------------------ */
function setupParallax() {
  const layers = [...landscapeEl.querySelectorAll('.layer')];
  let scrollY = window.scrollY;
  let px = 0;
  let ticking = false;

  const apply = () => {
    ticking = false;
    if (prefersReducedMotion()) {
      layers.forEach((l) => l.style.transform = '');
      return;
    }
    const limitedScroll = Math.min(scrollY, 1400);
    for (const layer of layers) {
      const depth = Number(layer.dataset.depth);
      const ty = limitedScroll * depth * 1.6;
      const tx = px * depth * 260;
      layer.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px)`;
    }
  };
  const request = () => { if (!ticking) { ticking = true; requestAnimationFrame(apply); } };

  window.addEventListener('scroll', () => { scrollY = window.scrollY; request(); }, { passive: true });
  if (window.matchMedia('(pointer: fine)').matches) {
    window.addEventListener('pointermove', (e) => {
      px = (e.clientX / window.innerWidth - 0.5);
      request();
    }, { passive: true });
  }
  apply();
}

/* ------------------------------------------------------------------ */
/* Start                                                              */
/* ------------------------------------------------------------------ */
export function initAmbience() {
  root = document.documentElement;
  landscapeEl = document.getElementById('landscape');
  if (landscapeEl) {
    landscapeEl.innerHTML = buildLandscape();
    setupParallax();
    initWeather(landscapeEl);
  }
  // Wetter-Partikel und Geräusche folgen den Himmels-Einstellungen
  bus.on('ambience:sky', (s) => {
    setWeather(s.weather, { isDark: s.theme === 'dark' });
    updateSound({ on: s.sound, weather: s.weather, volume: s.volume });
  });
  armSound(skySettings);
  applyMotionSetting();
  applyInstant('none');
  // Licht alle zwei Minuten nachführen (sehr langsamer Übergang)
  setInterval(() => applyLight(), 120000);
  // Nach längerer Pause oder geänderter Einstellung zügig angleichen, damit Text lesbar bleibt
  document.addEventListener('visibilitychange', () => { if (!document.hidden) applyInstant('fast'); });
  bus.on('data:settings', () => { applyMotionSetting(); applyInstant('fast'); });
}

/** Licht sofort (Seitenstart) oder in kurzer Blende (Einstellungswechsel) setzen. */
function applyInstant(mode) {
  if (!landscapeEl) { applyLight(); return; }
  landscapeEl.classList.remove('is-instant', 'is-fast');
  landscapeEl.classList.add(mode === 'none' ? 'is-instant' : 'is-fast');
  applyLight();
  setTimeout(() => landscapeEl.classList.remove('is-instant', 'is-fast'), mode === 'none' ? 100 : 1800);
}

function applyMotionSetting() {
  const pref = storage.peek('settings').motion || 'auto';
  if (pref === 'reduced') root.dataset.motion = 'reduced';
  else delete root.dataset.motion;
}
