/**
 * Eigene Linien-Icons (24×24, Strichstärke 1.6). Alle dekorativ (aria-hidden),
 * die Beschriftung kommt immer vom umgebenden Element.
 */
import { raw } from './dom.js';

const PATHS = {
  logo: '<path d="M2.5 19.5 9 9l3.2 5 2.3-3.4 7 8.9z"/><path d="M7.6 11.4 9 9l1.6 2.5" /><circle cx="17.5" cy="5.5" r="1.6"/>',
  today: '<path d="M3 17h18"/><path d="M6.5 17a5.5 5.5 0 0 1 11 0"/><path d="M12 5.5v2.2M5.3 8.6l1.5 1.5M18.7 8.6l-1.5 1.5M2.8 13.5h1.6M19.6 13.5h1.6"/><path d="M8 20.5h8"/>',
  tasks: '<path d="M4.5 6.5l1.6 1.6L9 5.2"/><path d="M12 7h7.5"/><path d="M4.5 12.5l1.6 1.6L9 11.2"/><path d="M12 13h7.5"/><circle cx="6.5" cy="18.5" r="1.4"/><path d="M12 18.5h7.5"/>',
  goals: '<path d="M2.5 20 9.5 8.5l3.4 5.3 2.4-3.3L21.5 20z"/><path d="M9.5 8.5V3.5l3.5 1.4-3.5 1.4"/>',
  journal: '<path d="M5.5 3.5h10a3 3 0 0 1 3 3v14h-10a3 3 0 0 1-3-3z"/><path d="M5.5 17.5a3 3 0 0 1 3-3h10"/><path d="M9.5 7.5h5M9.5 10.5h3"/>',
  path: '<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8z"/><circle cx="12" cy="12" r="0.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  chevronLeft: '<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',
  chevronRight: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
  chevronDown: '<path d="m5.5 9.5 6.5 6.5 6.5-6.5"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/>',
  repeat: '<path d="M4 11V9.5a3 3 0 0 1 3-3h12l-3-3"/><path d="M20 13v1.5a3 3 0 0 1-3 3H5l3 3"/>',
  trash: '<path d="M4.5 7h15M10 4h4M6.5 7l.9 12.2a1.5 1.5 0 0 0 1.5 1.3h6.2a1.5 1.5 0 0 0 1.5-1.3L17.5 7"/>',
  edit: '<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z"/><path d="m14.5 7.5 3 3"/>',
  star: '<path d="m12 3.8 2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z"/>',
  compass: '<circle cx="12" cy="12" r="8.5"/><path d="m12 5.5 2 6.5-2 6.5-2-6.5z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  ember: '<path d="M12 21c3.6 0 6-2.4 6-5.8 0-3.7-3-5.6-3.6-9.2-1.9 1.3-3 3-3.1 5-1-1-1.4-2.2-1.4-3.4C7.6 9.3 6 11.6 6 15.2 6 18.6 8.4 21 12 21z"/>',
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M4.5 19.5h15"/>',
  upload: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4.5 19.5h15"/>',
  more: '<circle cx="5.5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18.5" cy="12" r="1.2"/>',
  flag: '<path d="M5.5 21V4"/><path d="M5.5 4.5h11l-2.5 3.5 2.5 3.5h-11"/>',
  skip: '<path d="M6 6.5v11l8-5.5z"/><path d="M18 6.5v11"/>',
  arrowRight: '<path d="M4.5 12h15M14 6.5l5.5 5.5-5.5 5.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  sunrise: '<path d="M3 18h18"/><path d="M7 18a5 5 0 0 1 10 0"/><path d="M12 9V4.5M9.5 7 12 4.5 14.5 7"/>',
  moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>',
  feather: '<path d="M20 4c-7 0-12 4.5-13 12l-2.5 4"/><path d="M20 4c-.5 6-4 10.5-11 12"/><path d="M9.5 11.5h6"/>',
  random: '<path d="M4 7h3.5c4.5 0 4.5 10 9 10H20"/><path d="M4 17h3.5c1.6 0 2.6-1.3 3.3-3M13.2 10c.7-1.7 1.7-3 3.3-3H20"/><path d="m18 5 2 2-2 2M18 15l2 2-2 2"/>',
  cairn: '<ellipse cx="12" cy="18.5" rx="6.5" ry="2.2"/><ellipse cx="12" cy="13.5" rx="4.6" ry="1.9"/><ellipse cx="12" cy="9" rx="3" ry="1.6"/><ellipse cx="12" cy="5.3" rx="1.7" ry="1.2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z"/>',
  week: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4M8.5 13v4M12 13v4M15.5 13v4"/>',
  list: '<path d="M8.5 6.5h11M8.5 12h11M8.5 17.5h11"/><circle cx="4.5" cy="6.5" r=".8"/><circle cx="4.5" cy="12" r=".8"/><circle cx="4.5" cy="17.5" r=".8"/>',
  timeline: '<path d="M7 3.5v17"/><circle cx="7" cy="7" r="1.8"/><circle cx="7" cy="14" r="1.8"/><path d="M11 7h8.5M11 14h6"/>',
  archive: '<rect x="3.5" y="4" width="17" height="4.5" rx="1.2"/><path d="M5 8.5v10a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5v-10M10 12.5h4"/>',
  review: '<path d="M4 19.5h16"/><path d="M6 16l3.5-4 3 2.5L18 8"/><circle cx="18" cy="8" r="1.2"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/>',
  sky: '<circle cx="9" cy="8.5" r="3"/><path d="M9 3v1M3.5 8.5h1M5.1 4.6l.7.7M12.9 4.6l-.7.7"/><path d="M9.5 18.5h8a3.2 3.2 0 0 0 .3-6.4 4.4 4.4 0 0 0-8.3 1.3 2.6 2.6 0 0 0 0 5.1z"/>',
  snow: '<path d="M12 3.5v17M4.6 7.75l14.8 8.5M4.6 16.25l14.8-8.5"/><path d="m9.8 4.5 2.2 2 2.2-2M9.8 19.5l2.2-2 2.2 2"/>',
  sound: '<path d="M4 9.5h3l4.5-4v13l-4.5-4H4z"/><path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11"/>',
  leaf: '<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z"/><path d="M5 19 13 11"/>',
  tent: '<path d="M3 19.5 12 5l9 14.5z"/><path d="M12 5v14.5M9 19.5l3-5 3 5"/>',
  bucket: '<path d="M5 7.5h14l-1.6 11.2a2 2 0 0 1-2 1.8H8.6a2 2 0 0 1-2-1.8z"/><path d="M5 7.5a7 3 0 0 1 14 0"/><path d="M9.5 12.5l1.8 1.8 3.2-3.3"/>',
};

/* Stimmungen als Wetter: Sturm, Regen, Nebel, aufklarend, klarer Himmel */
const MOODS = {
  1: '<path d="M7 14.5h9.5a3.8 3.8 0 0 0 .4-7.6A5.2 5.2 0 0 0 7 7.8 3.4 3.4 0 0 0 7 14.5z"/><path d="m12.5 15.5-2 3.5h3l-2 3.5"/>',
  2: '<path d="M7 13.5h9.5a3.8 3.8 0 0 0 .4-7.6A5.2 5.2 0 0 0 7 6.8 3.4 3.4 0 0 0 7 13.5z"/><path d="M8.5 16.5 7.5 19M12.5 16.5l-1 2.5M16.5 16.5l-1 2.5"/>',
  3: '<path d="M4 9h12M6.5 12.5h13.5M4 16h11M8 19.5h9"/>',
  4: '<circle cx="9" cy="8.5" r="3"/><path d="M9 3v1M3.5 8.5h1M5.1 4.6l.7.7M12.9 4.6l-.7.7"/><path d="M9.5 18.5h8a3.2 3.2 0 0 0 .3-6.4 4.4 4.4 0 0 0-8.3 1.3 2.6 2.6 0 0 0 0 5.1z"/>',
  5: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
};

export const MOOD_LABELS = {
  1: 'Sturm',
  2: 'Regen',
  3: 'Nebel',
  4: 'Aufklarend',
  5: 'Klarer Himmel',
};

export function icon(name, { size, cls = '' } = {}) {
  const body = PATHS[name] || PATHS.info;
  const dim = size ? ` width="${size}" height="${size}"` : '';
  return raw(`<svg class="icon ${cls}" viewBox="0 0 24 24"${dim} fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`);
}

export function moodIcon(level, { size } = {}) {
  const body = MOODS[level] || MOODS[3];
  const dim = size ? ` width="${size}" height="${size}"` : '';
  return raw(`<svg class="icon mood-icon" viewBox="0 0 24 24"${dim} fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`);
}
