/**
 * Ruhige Naturgeräusche, direkt im Browser erzeugt (Web Audio, keine Dateien).
 * Wind und Regen entstehen aus gefiltertem Rauschen; bei Sturm grollt es selten.
 */

/* Lautstärken je Wetter (0–1, werden mit der Gesamtlautstärke multipliziert) */
const MIX = {
  clear: { wind: 0.22, windFreq: 380, rain: 0 },
  clouds: { wind: 0.3, windFreq: 420, rain: 0 },
  mist: { wind: 0.14, windFreq: 300, rain: 0 },
  rain: { wind: 0.16, windFreq: 420, rain: 0.55 },
  snow: { wind: 0.26, windFreq: 260, rain: 0 },
  storm: { wind: 0.55, windFreq: 650, rain: 0.75, rumble: true },
};

let ctx = null;
let master, windGain, windFilter, rainGain, lfo, lfoGain;
let rumbleTimer = 0;
let current = { weather: 'clear', volume: 0.4, on: false };

function noise(type, seconds = 4) {
  const len = ctx.sampleRate * seconds;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    if (type === 'brown') {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    } else {
      data[i] = white;
    }
  }
  return buf;
}

function loop(buffer) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.start();
  return src;
}

function build() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);

  // Wind: braunes Rauschen, Tiefpass, langsam atmende Lautstärke
  windFilter = ctx.createBiquadFilter();
  windFilter.type = 'lowpass';
  windFilter.frequency.value = 400;
  windFilter.Q.value = 0.7;
  windGain = ctx.createGain();
  windGain.gain.value = 0;
  loop(noise('brown')).connect(windFilter).connect(windGain).connect(master);
  lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.08;
  lfo.connect(lfoGain).connect(windGain.gain);
  lfo.start();

  // Regen: weißes Rauschen, Band zwischen Hoch- und Tiefpass
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 700;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 5200;
  rainGain = ctx.createGain();
  rainGain.gain.value = 0;
  loop(noise('white')).connect(hp).connect(lp).connect(rainGain).connect(master);
  return true;
}

function rumble() {
  clearTimeout(rumbleTimer);
  if (!ctx || !current.on || !MIX[current.weather]?.rumble) return;
  rumbleTimer = setTimeout(() => {
    if (!current.on || !MIX[current.weather]?.rumble) return;
    const src = ctx.createBufferSource();
    src.buffer = noise('brown', 5);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 140;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.9, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.001, t + 4.5);
    src.connect(f).connect(g).connect(master);
    src.start(t);
    src.stop(t + 5);
    rumble();
  }, 20000 + Math.random() * 30000);
}

function applyMix(fade = 2.5) {
  if (!ctx) return;
  const m = MIX[current.weather] || MIX.clear;
  const t = ctx.currentTime;
  const ramp = (param, value) => {
    param.cancelScheduledValues(t);
    param.setValueAtTime(param.value, t);
    param.linearRampToValueAtTime(value, t + fade);
  };
  ramp(master.gain, current.on ? current.volume * 0.9 : 0);
  ramp(windGain.gain, m.wind);
  ramp(windFilter.frequency, m.windFreq);
  ramp(rainGain.gain, m.rain * 0.5);
  rumble();
}

/** Geräusche ein-/ausschalten bzw. anpassen. Muss für den ersten Start aus einer Nutzeraktion kommen. */
export function updateSound({ on, weather, volume }) {
  current = { on: !!on, weather: weather || 'clear', volume: Math.max(0, Math.min(1, volume ?? 0.4)) };
  if (!current.on && !ctx) return;
  if (!ctx && !build()) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  applyMix(current.on ? 2.5 : 1.2);
}

/** Startet Geräusche nach der ersten Berührung/Taste, falls sie eingeschaltet sind. */
export function armSound(getSettings) {
  const startOnGesture = () => {
    const s = getSettings();
    if (s.sound) updateSound({ on: true, weather: s.weather, volume: s.volume });
    window.removeEventListener('pointerdown', startOnGesture);
    window.removeEventListener('keydown', startOnGesture);
  };
  window.addEventListener('pointerdown', startOnGesture);
  window.addEventListener('keydown', startOnGesture);
}

export function soundSupported() {
  return !!(window.AudioContext || window.webkitAudioContext);
}
