/**
 * Logbuch: Rahmen mit Bereichen (Schreiben, Zeitleiste, Archiv, Kompass, Rückblick).
 */
import { html, render } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { mountWrite } from './journal-write.js';
import { mountTimeline } from './journal-timeline.js';
import { mountArchive } from './journal-archive.js';
import { mountCompass } from './journal-compass.js';
import { mountReview } from './journal-review.js';

const TABS = [
  { id: 'schreiben', label: 'Schreiben', icon: 'feather', mount: mountWrite },
  { id: 'zeitleiste', label: 'Zeitleiste', icon: 'timeline', mount: mountTimeline },
  { id: 'archiv', label: 'Archiv', icon: 'search', mount: mountArchive },
  { id: 'kompass', label: 'Kompass', icon: 'compass', mount: mountCompass },
  { id: 'rueckblick', label: 'Rückblick', icon: 'review', mount: mountReview },
];

export const journalView = {
  title: (params) => {
    const tab = TABS.find((t) => t.id === params.tab);
    return tab && tab.id !== 'schreiben' ? `Logbuch · ${tab.label}` : 'Logbuch';
  },
  mount(el, params) {
    const tab = TABS.find((t) => t.id === params.tab) || TABS[0];
    render(el, html`
      <nav class="journal-tabs" aria-label="Bereiche des Logbuchs">
        <ul role="list">
          ${TABS.map((t) => html`<li><a href="#/logbuch/${t.id}" ${t.id === tab.id ? html`aria-current="page"` : ''}>${icon(t.icon)}<span>${t.label}</span></a></li>`)}
        </ul>
      </nav>
      <div class="journal-body"></div>`);
    const body = el.querySelector('.journal-body');
    return tab.mount(body, params.query || {});
  },
};
