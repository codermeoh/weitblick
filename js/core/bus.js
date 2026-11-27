/**
 * Kleiner Ereignis-Bus, damit die Bereiche lose gekoppelt bleiben.
 */
const listeners = new Map();

export const bus = {
  on(event, handler) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(handler);
    return () => listeners.get(event)?.delete(handler);
  },
  emit(event, payload) {
    const set = listeners.get(event);
    if (!set) return;
    for (const handler of [...set]) {
      try { handler(payload); }
      catch (err) { console.error(`[bus] Fehler in Handler für "${event}"`, err); }
    }
  },
};
