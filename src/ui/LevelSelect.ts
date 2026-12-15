import type { LevelDef } from '../levels/types';
import { Storage } from '../save/Storage';
import { h, icon, svgIcon } from './dom';
import { I } from './icons';

/** Levelauswahl: 20 Kacheln mit Sternen; ein Level ist offen, wenn das vorherige gelöst wurde. */
export function createLevelSelect(parent: HTMLElement, levels: LevelDef[], onPick: (id: number) => void, onBack: () => void): HTMLElement {
  const progress = Storage.progress();
  const stars = Storage.totalStars();
  const grid = h('div.levels-grid');
  levels.forEach((L, i) => {
    const p = progress[L.id];
    const unlocked = i === 0 || !!progress[levels[i - 1].id]?.goal || !!p;
    const starRow = h('div.stars');
    for (let s = 0; s < 3; s++) starRow.append(h(`span${p && s < p.stars ? '.on' : ''}`, { html: svgIcon(p && s < p.stars ? I.starFill : I.star, 18) }));
    grid.append(h(`button.lvl.glass${unlocked ? '' : '.locked'}${p?.goal ? '.done' : ''}`, {
      style: `animation-delay:${i * 25}ms`,
      'aria-label': `Level ${L.id}: ${L.name}${unlocked ? '' : ' (gesperrt)'}`,
      onclick: () => unlocked && onPick(L.id),
    },
      h('div.num', {}, `LEVEL ${String(L.id).padStart(2, '0')}`),
      h('div.name', {}, L.name),
      unlocked ? starRow : h('div.stars', {}, icon(I.lock, 18)),
    ));
  });
  const el = h('div.levels', {},
    h('div.levels-head', {},
      h('button.btn.icon.ghost.glass', { onclick: onBack, 'aria-label': 'Zurück' }, icon(I.back)),
      h('h2', {}, 'Puzzle'),
      h('div.goal-chip.ok.glass', { style: 'border-radius:14px;padding:10px 14px' }, icon(I.starFill, 16), `${stars} / ${levels.length * 3}`),
    ),
    grid,
  );
  parent.append(el);
  return el;
}
