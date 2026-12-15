import { MARBLE_ORDER, MARBLES } from '../physics/marbles';
import { Storage } from '../save/Storage';
import { h, icon } from './dom';
import { I } from './icons';

export interface MenuCallbacks {
  puzzle(): void;
  sandbox(): void;
  load(): void;
  importCode(): void;
  settings(): void;
  marbles(): void;
}

/** Hauptmenü im Bento-Layout. */
export function createMenu(parent: HTMLElement, totalLevels: number, cb: MenuCallbacks): HTMLElement {
  const stars = Storage.totalStars();
  const max = totalLevels * 3;
  const progress = Storage.progress();
  const solved = Object.values(progress).filter((p) => p.goal).length;
  const slots = Storage.slots().length;
  const tile = (cls: string, delay: number, onclick: () => void, ...kids: (HTMLElement | string | null)[]) =>
    h(`button.tile.glass${cls}`, { onclick, style: `animation-delay:${delay}ms` }, ...kids);

  const el = h('div.menu', {},
    h('div.menu-head', {},
      h('div.brand', {},
        h('div.brand-studio', {}, 'Fast-Shift_J Studios'),
        h('div.brand-title', { html: 'Marble<span>.</span>Lab' }),
      ),
    ),
    h('div.bento', {},
      tile('.hero', 0, cb.puzzle,
        h('div', {},
          h('div.tile-ico', {}, icon(I.puzzle, 24)),
        ),
        h('div', {},
          h('h3', {}, 'Puzzle'),
          h('p', {}, `${totalLevels} Level. Bring die Murmel ins Ziel – mit begrenzten Bauteilen. Sammle alle Kristalle für drei Sterne.`),
        ),
        h('div', { style: 'display:grid;gap:10px' },
          h('div.meta', {}, icon(I.starFill, 16), `${stars} / ${max} Sterne · ${solved} gelöst`),
          h('div.progress', {}, h('i', { style: `width:${(stars / max) * 100}%` })),
          h('div.cta', {}, h('span.pill', {}, solved ? 'Weiterspielen' : 'Loslegen')),
        ),
      ),
      tile('.wide', 60, cb.sandbox,
        h('div.tile-ico', {}, icon(I.sandbox, 24)),
        h('div', {}, h('h3', {}, 'Sandbox'), h('p', {}, 'Freies Bauen ohne Limits. Speichern, laden und als Code teilen.')),
      ),
      tile('', 120, cb.marbles,
        h('div.marble-row', {}, ...MARBLE_ORDER.map((t) => h('div.marble-dot', { style: `background:${MARBLES[t].color}` }))),
        h('div', {}, h('h3', {}, 'Murmeln'), h('p', {}, 'Glas, Stahl, Gummi, Holz')),
      ),
      tile('', 180, cb.importCode,
        h('div.tile-ico', {}, icon(I.import, 22)),
        h('div', {}, h('h3', {}, 'Code'), h('p', {}, 'Geteilte Bahn importieren')),
      ),
      tile('', 240, cb.load,
        h('div.tile-ico', {}, icon(I.folder, 22)),
        h('div', {}, h('h3', {}, 'Meine Bahnen'), h('p', {}, slots ? `${slots} gespeichert` : 'Noch keine gespeichert')),
      ),
      tile('', 300, cb.settings,
        h('div.tile-ico', {}, icon(I.gear, 22)),
        h('div', {}, h('h3', {}, 'Einstellungen'), h('p', {}, 'Grafik, Ton, Kamera')),
      ),
      tile('.wide', 360, cb.sandbox,
        h('div.tile-ico', {}, icon(I.info, 22)),
        h('div', {},
          h('h3', {}, 'So geht’s'),
          h('p', {}, 'Bauteil wählen, aufs Raster tippen, mit ⟳ drehen. Ebene mit ▲▼ wechseln. ▶ startet die Murmel.'),
        ),
      ),
    ),
    h('div.foot', {}, h('span', {}, '© Fast-Shift_J Studios'), h('span', {}, 'Fortschritt wird lokal gespeichert')),
  );
  parent.append(el);
  return el;
}
