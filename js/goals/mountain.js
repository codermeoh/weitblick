/**
 * Gipfel-Visualisierung: Jedes Ziel bekommt seinen eigenen Berg (aus der
 * Ziel-ID erzeugt). Ein Serpentinenpfad führt zum Gipfel; der gegangene
 * Teil wird gezeichnet, Meilensteine stehen als Steinmännchen am Weg.
 */
import { raw, seededRandom, escapeHTML } from '../core/dom.js';

const W = 400;
const H = 260;
const BASE = 248;

const lerp = (a, b, t) => a + (b - a) * t;
const cache = new Map();

/** Geometrie eines Berges (gecacht pro Saat). */
export function mountainGeometry(seed, minLegs = 0) {
  const cacheKey = `${seed}|${minLegs}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);
  const rand = seededRandom(`berg-${seed}`);

  const peak = { x: 200 + (rand() - 0.5) * 80, y: 30 + rand() * 18 };
  const left = { x: 14 + rand() * 24, y: BASE };
  const right = { x: 386 - rand() * 24, y: BASE };

  // Flanken mit leicht zerklüfteter Kontur
  const flank = (from, to, n) => {
    const pts = [];
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const bulge = Math.sin(t * Math.PI) * (rand() - 0.35) * 22;
      pts.push({ x: lerp(from.x, to.x, t) + (rand() - 0.5) * 8, y: lerp(from.y, to.y, t) - bulge * 0.6 + (rand() - 0.5) * 6 });
    }
    return pts;
  };
  const leftFlank = flank(left, peak, 9);
  const rightFlank = flank(peak, right, 9);
  const outline = [left, ...leftFlank, peak, ...rightFlank, right];

  // Schattenseite: Grat vom Gipfel nach unten
  const ridgeBottom = { x: peak.x + 30 + rand() * 50, y: BASE };
  const ridge = [];
  for (let i = 1; i < 7; i++) {
    const t = i / 7;
    ridge.push({ x: lerp(peak.x, ridgeBottom.x, t) + (rand() - 0.5) * 14, y: lerp(peak.y, ridgeBottom.y, t) });
  }
  const shade = [peak, ...ridge, ridgeBottom, right, ...[...rightFlank].reverse()];

  // Schneekappe
  const snowDepth = 26 + rand() * 12;
  const snowY = peak.y + snowDepth;
  const edgeX = (side, y) => {
    const t = (y - peak.y) / (BASE - peak.y);
    return side < 0 ? lerp(peak.x, left.x, t) : lerp(peak.x, right.x, t);
  };
  const snow = [peak];
  const sx1 = edgeX(1, snowY), sx0 = edgeX(-1, snowY);
  const teeth = 6;
  for (let i = 0; i <= teeth; i++) {
    const t = i / teeth;
    const x = lerp(sx1, sx0, t);
    const y = snowY + (i % 2 === 0 ? 0 : -8 - rand() * 8) + (rand() - 0.5) * 4;
    snow.push({ x, y });
  }

  // Hintere, blasse Bergkette
  const back = [];
  let x = -10;
  back.push({ x: -10, y: BASE });
  while (x < W + 10) {
    back.push({ x, y: 120 + rand() * 70 });
    x += 30 + rand() * 40;
  }
  back.push({ x: W + 10, y: BASE });

  // Serpentinenpfad
  // Mehr Etappen ergeben mehr Serpentinen und damit einen längeren Weg
  const legs = Math.max(5 + Math.floor(rand() * 2), Math.min(minLegs, 14));
  const waypoints = [];
  const bottomY = BASE - 6;
  const topY = peak.y + 2;
  for (let i = 0; i <= legs; i++) {
    const t = i / legs;
    const y = lerp(bottomY, topY, Math.pow(t, 0.92));
    const l = edgeX(-1, y), r = edgeX(1, y);
    const center = (l + r) / 2;
    const half = (r - l) / 2;
    const xx = i === legs ? peak.x : center + (i % 2 === 0 ? -1 : 1) * half * (0.55 - t * 0.12);
    waypoints.push({ x: xx, y });
  }
  const trail = catmullRom(waypoints, 24);

  // Kumulierte Längen für exakte Positionierung
  const lengths = [0];
  for (let i = 1; i < trail.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(trail[i].x - trail[i - 1].x, trail[i].y - trail[i - 1].y));
  }

  const geo = { peak, outline, shade, snow, back, trail, lengths, total: lengths[lengths.length - 1] };
  cache.set(cacheKey, geo);
  return geo;
}

function catmullRom(points, steps) {
  const out = [];
  const p = [points[0], ...points, points[points.length - 1]];
  for (let i = 1; i < p.length - 2; i++) {
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p[i - 1].x, p[i].x, p[i + 1].x, p[i + 2].x), y: f(p[i - 1].y, p[i].y, p[i + 1].y, p[i + 2].y) });
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/** Punkt auf dem Pfad bei Anteil f (0…1). */
export function pointAt(geo, f) {
  const target = Math.max(0, Math.min(1, f)) * geo.total;
  let i = 1;
  while (i < geo.lengths.length && geo.lengths[i] < target) i++;
  if (i >= geo.trail.length) return { ...geo.trail[geo.trail.length - 1], index: geo.trail.length - 1 };
  const seg = geo.lengths[i] - geo.lengths[i - 1] || 1;
  const t = (target - geo.lengths[i - 1]) / seg;
  return {
    x: lerp(geo.trail[i - 1].x, geo.trail[i].x, t),
    y: lerp(geo.trail[i - 1].y, geo.trail[i].y, t),
    index: i,
  };
}

const toPath = (pts, close = false) => 'M' + pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L') + (close ? ' Z' : '');

/** Weiche Kurve durch Punkte (für Silhouetten) */
const toSmoothPath = (pts) => {
  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
    d += ` Q${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  return d + ` L${last.x.toFixed(1)} ${last.y.toFixed(1)} Z`;
};

/** Steinmännchen als Meilenstein */
function cairn(x, y, reached, label, hero) {
  const s = hero ? 1 : 0.8;
  return `<g class="m-cairn ${reached ? 'is-reached' : ''}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s})">
    ${label ? `<title>${escapeHTML(label)}</title>` : ''}
    <ellipse cx="0" cy="-2" rx="5.2" ry="2.2"/>
    <ellipse cx="0" cy="-6" rx="3.8" ry="1.9"/>
    <ellipse cx="0" cy="-9.6" rx="2.5" ry="1.6"/>
  </g>`;
}

/** Kleines Zeltlager als Etappe */
function tent(x, y, reached, label, hero) {
  const s = hero ? 1 : 0.8;
  return `<g class="m-tent ${reached ? 'is-reached' : ''}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s})">
    ${label ? `<title>${escapeHTML(label)}</title>` : ''}
    <path d="M-6.5 0 L0 -10 L6.5 0 Z"/>
    <path class="m-tent-door" d="M-1.6 0 L0 -3.6 L1.6 0"/>
  </g>`;
}

/**
 * SVG für ein Ziel.
 * opts: { hero, value, from (Anteil vorher, für Animation), milestones, complete, label }
 */
export function mountainSVG({ id, fraction: f, from = 0, milestones = [], complete = false, hero = false, label = '', legs = 0, marker = 'cairn' }) {
  const geo = mountainGeometry(id, legs);
  const uidp = `${id}-${hero ? 'h' : 'c'}`;
  const pos = pointAt(geo, f);
  const done = [...geo.trail.slice(0, pos.index), { x: pos.x, y: pos.y }];
  const fromRatio = f > 0 ? Math.min(1, Math.max(0, from / f)) : 0;

  const markers = milestones.map((m) => {
    const p = pointAt(geo, m.fraction);
    return marker === 'tent' ? tent(p.x, p.y, m.reached, m.label, hero) : cairn(p.x, p.y, m.reached, m.label, hero);
  }).join('');

  const mistRand = seededRandom(`nebel-${id}`);
  let mist = '';
  for (let i = 0; i < 4; i++) {
    mist += `<ellipse cx="${(mistRand() * W).toFixed(0)}" cy="${(150 + mistRand() * 80).toFixed(0)}" rx="${(80 + mistRand() * 90).toFixed(0)}" ry="${(8 + mistRand() * 10).toFixed(0)}"/>`;
  }

  return raw(`
<svg class="mountain ${hero ? 'is-hero' : ''} ${complete ? 'is-complete' : ''}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${escapeHTML(label)}">
  <defs>
    <filter id="wc-${uidp}" x="-5%" y="-5%" width="110%" height="115%">
      <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="4"/>
    </filter>
    <filter id="mist-${uidp}" x="-30%" y="-100%" width="160%" height="300%"><feGaussianBlur stdDeviation="9"/></filter>
    <radialGradient id="glow-${uidp}" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="var(--g-glow)" stop-opacity="0.9"/>
      <stop offset="1" stop-color="var(--g-glow)" stop-opacity="0"/>
    </radialGradient>
  </defs>
  ${complete ? `<circle class="m-summit-glow" cx="${geo.peak.x.toFixed(1)}" cy="${geo.peak.y.toFixed(1)}" r="90" fill="url(#glow-${uidp})"/>` : ''}
  <path class="m-back" d="${toSmoothPath(geo.back)}"/>
  <g filter="url(#wc-${uidp})">
    <path class="m-face" d="${toPath(geo.outline, true)}"/>
    <path class="m-shade" d="${toPath(geo.shade, true)}"/>
    <path class="m-snow" d="${toPath(geo.snow, true)}"/>
  </g>
  <g class="m-mist" filter="url(#mist-${uidp})">${mist}</g>
  <path class="m-trail-rest" d="${toPath(geo.trail)}"/>
  ${f > 0.001 ? `<path class="m-trail-done" d="${toPath(done)}" pathLength="1" style="--from:${fromRatio.toFixed(3)}"/>` : ''}
  ${markers}
  <g class="m-flag ${complete ? 'is-planted' : ''}" transform="translate(${geo.peak.x.toFixed(1)} ${geo.peak.y.toFixed(1)})">
    <path class="m-flag-pole" d="M0 0 V-22"/>
    <path class="m-flag-cloth" d="M0 -22 L13 -18 L0 -13 Z"/>
  </g>
  <g class="m-climber" transform="translate(${pos.x.toFixed(1)} ${pos.y.toFixed(1)})">
    <circle class="m-climber-glow" r="${hero ? 11 : 9}"/>
    <circle class="m-climber-dot" r="${hero ? 4.2 : 3.6}"/>
  </g>
</svg>`);
}
