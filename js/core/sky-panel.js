/**
 * Himmels-Fenster: Tageszeit, Wetter, Jahreszeit, Oberfläche, Geräusche
 * und Bewegung einstellen. Änderungen wirken sofort (Live-Vorschau).
 */
import { html, qs } from './dom.js';
import { icon, moodIcon } from './icons.js';
import { openSheet } from './ui.js';
import { storage } from './storage.js';
import { TIMES, WEATHERS, SEASONS, skySettings, seasonFor } from './ambience.js';
import { soundSupported } from './sound.js';

const WEATHER_ICONS = {
  clear: () => moodIcon(5),
  clouds: () => moodIcon(4),
  mist: () => moodIcon(3),
  rain: () => moodIcon(2),
  snow: () => icon('snow'),
  storm: () => moodIcon(1),
};

const THEMES = { auto: 'Nach Tageszeit', light: 'Hell', dark: 'Dunkel' };
const MOTIONS = { auto: 'Normal', reduced: 'Reduziert' };

function chips(group, options, current, renderIcon) {
  return html`${Object.entries(options).map(([id, opt]) => html`
    <button type="button" class="chip ${renderIcon ? 'chip-icon' : ''}" data-group="${group}" data-value="${id}" aria-pressed="${current === id}">
      ${renderIcon ? renderIcon(id) : ''}${typeof opt === 'string' ? opt : opt.label}
    </button>`)}`;
}

export function openSkyPanel() {
  const draw = () => {
    const sky = skySettings();
    const s = storage.peek('settings');
    const seasonNow = SEASONS[seasonFor()].label;
    return html`
      <div class="sky-panel">
        <div class="sky-group">
          <h3 class="sky-label" id="sky-time">Tageszeit</h3>
          <div class="chips" role="group" aria-labelledby="sky-time">${chips('time', TIMES, sky.time)}</div>
        </div>
        <div class="sky-group">
          <h3 class="sky-label" id="sky-weather">Wetter</h3>
          <div class="chips" role="group" aria-labelledby="sky-weather">${chips('weather', WEATHERS, sky.weather, (id) => WEATHER_ICONS[id]())}</div>
        </div>
        <div class="sky-group">
          <h3 class="sky-label" id="sky-season">Jahreszeit <span class="muted">(automatisch: ${seasonNow})</span></h3>
          <div class="chips" role="group" aria-labelledby="sky-season">${chips('season', SEASONS, sky.season)}</div>
        </div>
        <div class="sky-group">
          <h3 class="sky-label" id="sky-theme">Oberfläche</h3>
          <div class="chips" role="group" aria-labelledby="sky-theme">${chips('theme', THEMES, s.theme || 'auto')}</div>
        </div>
        ${soundSupported() ? html`
          <div class="sky-group">
            <h3 class="sky-label" id="sky-sound">Naturgeräusche</h3>
            <div class="sky-sound-row">
              <button type="button" class="chip" data-group="sound" data-value="${sky.sound ? 'off' : 'on'}" aria-pressed="${sky.sound}">${icon('sound')}${sky.sound ? 'An' : 'Aus'}</button>
              <label class="sr-only" for="sky-volume">Lautstärke</label>
              <input type="range" id="sky-volume" class="range" min="0" max="1" step="0.05" value="${sky.volume}" ${sky.sound ? '' : 'disabled'} aria-describedby="sky-sound">
            </div>
            <p class="hint">Wind, Regen oder Sturm – passend zum gewählten Wetter, direkt im Browser erzeugt.</p>
          </div>` : ''}
        <div class="sky-group">
          <h3 class="sky-label" id="sky-motion">Bewegung</h3>
          <div class="chips" role="group" aria-labelledby="sky-motion">${chips('motion', MOTIONS, s.motion || 'auto')}</div>
        </div>
      </div>`;
  };

  openSheet({
    title: 'Himmel & Stimmung',
    className: 'sheet-sky',
    body: draw(),
    foot: html`<button type="button" class="btn btn-ghost" data-reset>Alles automatisch</button><span class="spacer"></span><button type="button" class="btn btn-primary" data-close>Fertig</button>`,
    onMount(dialog) {
      const body = qs('.sheet-body', dialog);
      const rerender = () => {
        const focused = document.activeElement?.dataset;
        const key = focused ? `${focused.group}|${focused.value}` : null;
        body.innerHTML = draw().value;
        if (key) {
          const [g] = key.split('|');
          (qs(`[data-group="${g}"][aria-pressed="true"]`, body) || qs(`[data-group="${g}"]`, body))?.focus();
        }
      };
      const setSky = (patch) => storage.update('settings', (s) => { s.sky = { ...skySettings(), ...patch }; });

      body.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-group]');
        if (!btn) return;
        const { group, value } = btn.dataset;
        if (group === 'time' || group === 'weather' || group === 'season') setSky({ [group]: value });
        else if (group === 'sound') setSky({ sound: value === 'on' });
        else if (group === 'theme') storage.update('settings', (s) => { s.theme = value; });
        else if (group === 'motion') storage.update('settings', (s) => { s.motion = value; });
        rerender();
      });
      body.addEventListener('input', (e) => {
        if (e.target.id === 'sky-volume') setSky({ volume: Number(e.target.value) });
      });
      qs('[data-reset]', dialog).addEventListener('click', () => {
        storage.update('settings', (s) => {
          s.theme = 'auto';
          s.sky = { ...skySettings(), time: 'auto', weather: 'clear', season: 'auto' };
        });
        rerender();
      });
    },
  });
}
