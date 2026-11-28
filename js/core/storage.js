/**
 * Zentrales Storage-Modul.
 *
 * Alle Bereiche (Aufgaben, Ziele, Journal, XP, Einstellungen) lesen und
 * schreiben ausschließlich über dieses Modul. Der eigentliche Speicherort
 * steckt hinter einem Adapter – heute localStorage, später z. B. ein
 * Cloud-Sync-Adapter mit derselben Schnittstelle (read/write/remove/keys).
 */
import { bus } from './bus.js';

const PREFIX = 'weitblick:';
export const SCHEMA_VERSION = 1;

/** Alle bekannten Datenbereiche mit ihren Standardwerten. */
export const DEFAULTS = {
  tasks: () => ({ items: [], completions: {}, skips: {} }),
  goals: () => ({ items: [] }),
  journal: () => ({ entries: {}, weekly: {}, tags: ['Disziplin', 'Gesundheit', 'Geld', 'Beziehungen', 'Kreativität', 'Arbeit', 'Innerer Frieden'] }),
  xp: () => ({ seenLevel: 1, bonus: [] }),
  settings: () => ({
    theme: 'auto', motion: 'auto', name: '', lastBackup: null,
    sky: { time: 'auto', weather: 'clear', season: 'auto', sound: false, volume: 0.4 },
  }),
  bucket: () => ({ items: [], categories: ['Reisen', 'Erlebnisse', 'Lernen', 'Abenteuer', 'Kreativ', 'Menschen'] }),
  meta: () => ({ schema: SCHEMA_VERSION, createdAt: new Date().toISOString() }),
};
export const DATA_KEYS = Object.keys(DEFAULTS);

/* ------------------------------------------------------------------ */
/* Adapter: localStorage mit Fallback auf Arbeitsspeicher              */
/* ------------------------------------------------------------------ */
function createLocalAdapter() {
  const memory = new Map();
  let available = false;
  try {
    const probe = PREFIX + '__probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    available = true;
  } catch (err) {
    console.warn('[storage] localStorage nicht verfügbar – Daten nur im Arbeitsspeicher.', err);
  }

  return {
    name: 'local',
    get available() { return available; },
    read(key) {
      if (available) {
        try { return window.localStorage.getItem(PREFIX + key); }
        catch (err) { console.warn('[storage] Lesen fehlgeschlagen', key, err); }
      }
      return memory.has(key) ? memory.get(key) : null;
    },
    write(key, text) {
      memory.set(key, text);
      if (!available) return true;
      try { window.localStorage.setItem(PREFIX + key, text); return true; }
      catch (err) { console.warn('[storage] Schreiben fehlgeschlagen', key, err); return false; }
    },
    remove(key) {
      memory.delete(key);
      if (!available) return;
      try { window.localStorage.removeItem(PREFIX + key); }
      catch (err) { console.warn('[storage] Löschen fehlgeschlagen', key, err); }
    },
  };
}

/* ------------------------------------------------------------------ */
/* Kern                                                               */
/* ------------------------------------------------------------------ */
let adapter = createLocalAdapter();
const cache = new Map();

const clone = (value) => (typeof structuredClone === 'function'
  ? structuredClone(value)
  : JSON.parse(JSON.stringify(value)));

function load(key) {
  if (cache.has(key)) return cache.get(key);
  const fallback = DEFAULTS[key] ? DEFAULTS[key]() : null;
  let value = fallback;
  const text = adapter.read(key);
  if (text != null) {
    try {
      const parsed = JSON.parse(text);
      // Fehlende Felder aus den Standardwerten ergänzen
      value = (fallback && typeof fallback === 'object' && !Array.isArray(fallback))
        ? { ...fallback, ...parsed }
        : parsed;
    } catch (err) {
      console.warn('[storage] Defekte Daten in', key, err);
      bus.emit('storage:error', { key, error: err, kind: 'parse' });
    }
  }
  cache.set(key, value);
  return value;
}

function persist(key, value, meta = {}) {
  cache.set(key, value);
  let ok = false;
  try {
    ok = adapter.write(key, JSON.stringify(value));
  } catch (err) {
    console.warn('[storage] Serialisierung fehlgeschlagen', key, err);
  }
  if (!ok) bus.emit('storage:error', { key, kind: 'write' });
  bus.emit('data:changed', { key, ...meta });
  bus.emit(`data:${key}`, { key, ...meta });
  return ok;
}

export const storage = {
  /** Liefert eine Kopie der Daten eines Bereichs. */
  get(key) {
    return clone(load(key));
  },

  /** Nur-Lese-Zugriff ohne Kopie (schnell, nicht verändern!). */
  peek(key) {
    return load(key);
  },

  /** Ersetzt die Daten eines Bereichs vollständig. */
  set(key, value, meta) {
    return persist(key, clone(value), meta);
  },

  /**
   * Verändert die Daten eines Bereichs über eine Funktion.
   * Die Funktion bekommt eine Kopie und darf sie direkt verändern
   * oder einen neuen Wert zurückgeben.
   */
  update(key, fn, meta) {
    const draft = clone(load(key));
    const result = fn(draft);
    persist(key, result === undefined ? draft : result, meta);
    return result === undefined ? draft : result;
  },

  /** Ist dauerhaftes Speichern möglich? */
  get persistent() { return adapter.available; },

  /** Tauscht den Speicher-Adapter aus (z. B. für späteren Cloud-Sync). */
  useAdapter(next) {
    adapter = next;
    cache.clear();
    bus.emit('data:changed', { key: '*' });
  },

  /** Alle Daten als ein Objekt (für Backup). */
  exportAll() {
    const data = {};
    for (const key of DATA_KEYS) data[key] = clone(load(key));
    return {
      app: 'weitblick',
      schema: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      data,
    };
  },

  /** Prüft und übernimmt ein Backup-Objekt. Wirft bei ungültigem Format. */
  importAll(payload) {
    if (!payload || typeof payload !== 'object' || payload.app !== 'weitblick' || typeof payload.data !== 'object') {
      throw new Error('Diese Datei ist kein Weitblick-Backup.');
    }
    if (typeof payload.schema !== 'number' || payload.schema > SCHEMA_VERSION) {
      throw new Error('Das Backup stammt aus einer neueren Version.');
    }
    const migrated = migrate(payload.data, payload.schema);
    for (const key of DATA_KEYS) {
      const value = migrated[key] != null ? { ...DEFAULTS[key](), ...migrated[key] } : DEFAULTS[key]();
      cache.set(key, value);
      adapter.write(key, JSON.stringify(value));
    }
    bus.emit('data:changed', { key: '*', source: 'import' });
  },

  /** Löscht alle Daten (nur nach ausdrücklicher Bestätigung aufrufen). */
  resetAll() {
    for (const key of DATA_KEYS) {
      adapter.remove(key);
      cache.delete(key);
    }
    bus.emit('data:changed', { key: '*', source: 'reset' });
  },
};

/** Schema-Migrationen für ältere Datenstände. */
function migrate(data, fromVersion) {
  const out = { ...data };
  // Platz für zukünftige Migrationen: if (fromVersion < 2) { ... }
  out.meta = { ...(out.meta || {}), schema: SCHEMA_VERSION };
  return out;
}

/* Änderungen aus anderen Tabs übernehmen */
try {
  window.addEventListener('storage', (event) => {
    if (!event.key || !event.key.startsWith(PREFIX)) return;
    const key = event.key.slice(PREFIX.length);
    cache.delete(key);
    bus.emit('data:changed', { key, source: 'other-tab' });
    bus.emit(`data:${key}`, { key, source: 'other-tab' });
  });
} catch { /* ohne window (z. B. Tests) ignorieren */ }

/* Beim ersten Start Metadaten anlegen */
(function ensureMeta() {
  const meta = load('meta');
  if (!adapter.read('meta')) {
    try { adapter.write('meta', JSON.stringify(meta)); } catch { /* egal */ }
  }
})();
