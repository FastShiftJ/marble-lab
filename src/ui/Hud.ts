import type { PartDef, PartInstance } from '../parts/types';
import { getPart } from '../parts/registry';
import { h, icon } from './dom';
import { I } from './icons';

export interface HudCallbacks {
  back(): void;
  tool(type: string | null): void;
  play(): void;
  undo(): void;
  redo(): void;
  rotate(): void;
  remove(): void;
  cycle(): void;
  level(delta: number): void;
  follow(): void;
  speed(): void;
  extra(action: 'save' | 'load' | 'share' | 'import' | 'clear' | 'settings' | 'reset'): void;
}

export interface HudOptions {
  title: string;
  subtitle: string;
  mode: 'puzzle' | 'sandbox';
  parts: PartDef[];
  /** Nur Puzzle: verfügbare Anzahl je Typ. */
  inventory?: Record<string, number>;
}

export interface GoalState { reached: boolean; partsUsed: number; par: number; crystals: number; crystalsTotal: number }

const isTouch = () => matchMedia('(pointer: coarse)').matches;

/** In-Game-Oberfläche: Titel, Ziele, Bauleiste, Aktionsleiste, Auswahl, Toasts. */
export class Hud {
  readonly el: HTMLDivElement;
  private partBtns = new Map<string, HTMLButtonElement>();
  private dockWrap: HTMLDivElement;
  private side: HTMLDivElement;
  private playBtn: HTMLButtonElement;
  private undoBtn: HTMLButtonElement;
  private redoBtn: HTMLButtonElement;
  private rotBtn: HTMLButtonElement;
  private delBtn: HTMLButtonElement;
  private levelLbl: HTMLDivElement;
  private selSlot: HTMLDivElement;
  private toastEl: HTMLDivElement;
  private toastTimer = 0;
  private goalsEl: HTMLDivElement | null = null;
  private runBar: HTMLDivElement;
  private runStat: HTMLDivElement;
  private followBtn: HTMLButtonElement;
  private speedBtn: HTMLButtonElement;
  private buildOnly: HTMLElement[] = [];
  private tool: string | null = null;

  constructor(parent: HTMLElement, opts: HudOptions, private cb: HudCallbacks) {
    const B = (cls: string, ic: string, title: string, fn: () => void, label?: string) =>
      h<'button'>(`button.btn.${cls}`, { title, 'aria-label': title, onclick: () => fn() }, icon(ic), label ? h('span.lbl', {}, label) : null);

    // Oben links: Zurück + Titel
    const titleCard = h('div.title-card.glass', {},
      B('icon', I.back, 'Zurück zum Menü', () => cb.back()),
      h('div.t', {}, h('b', {}, opts.title), h('span', {}, opts.subtitle)),
    );
    const right = h('div.top-right');
    if (opts.mode === 'puzzle') {
      this.goalsEl = h('div.goals.glass');
      right.append(this.goalsEl);
      right.append(h('div.toolbar-top.glass', {},
        B('icon.ghost', I.retry, 'Eigene Teile entfernen', () => cb.extra('reset')),
        B('icon.ghost', I.gear, 'Einstellungen', () => cb.extra('settings')),
      ));
    } else {
      const tb = h('div.toolbar-top.glass', {},
        B('ghost', I.save, 'Speichern', () => cb.extra('save'), 'Speichern'),
        B('icon.ghost', I.folder, 'Laden', () => cb.extra('load')),
        B('icon.ghost', I.share, 'Als Code teilen', () => cb.extra('share')),
        B('icon.ghost', I.import, 'Code importieren', () => cb.extra('import')),
        B('icon.ghost', I.clear, 'Alles löschen', () => cb.extra('clear')),
        B('icon.ghost', I.gear, 'Einstellungen', () => cb.extra('settings')),
      );
      right.append(tb);
      this.buildOnly.push(tb);
    }
    const top = h('div.hud-top', {}, titleCard, right);

    // Seitenleiste
    this.playBtn = h<'button'>('button.btn.primary.play-btn', { title: 'Start/Stopp (Leertaste)', 'aria-label': 'Simulation starten', onclick: () => cb.play() }, icon(I.play, 26));
    this.undoBtn = B('icon.ghost', I.undo, 'Rückgängig (Strg+Z)', () => cb.undo());
    this.redoBtn = B('icon.ghost', I.redo, 'Wiederholen (Strg+Y)', () => cb.redo());
    this.rotBtn = B('icon.ghost', I.rotate, 'Drehen (R)', () => cb.rotate());
    this.delBtn = B('icon.ghost', I.trash, 'Löschen (Entf)', () => cb.remove());
    this.levelLbl = h('div.lv', {}, 'Ebene', h('b', {}, '0'));
    const levelCtl = h('div.level-ctl', {},
      B('ghost', I.up, 'Ebene hoch (E)', () => cb.level(1)),
      this.levelLbl,
      B('ghost', I.down, 'Ebene runter (Q)', () => cb.level(-1)),
    );
    this.followBtn = B('icon.ghost', I.target, 'Murmel verfolgen (F)', () => cb.follow());
    this.speedBtn = h<'button'>('button.btn.ghost', { title: 'Zeitlupe', onclick: () => cb.speed() }, '1×');
    const sep1 = h('div.sep');
    const sep2 = h('div.sep');
    this.side = h('div.side.glass', {}, this.playBtn, sep1, this.undoBtn, this.redoBtn, this.rotBtn, this.delBtn, sep2, levelCtl);
    this.buildOnly.push(sep1, this.undoBtn, this.redoBtn, this.rotBtn, this.delBtn, sep2, levelCtl);

    // Bauleiste
    const dock = h('div.dock.glass');
    opts.parts.forEach((def, i) => {
      const btn = h<'button'>('button.part-btn', { title: `${def.name} – ${def.description}`, onclick: () => cb.tool(this.tool === def.type ? null : def.type) },
        i < 10 && !isTouch() ? h('span.key', {}, String((i + 1) % 10)) : null,
        icon(def.icon, 26),
        h('span.lbl', {}, def.name),
      );
      if (opts.inventory) btn.append(h('span.cnt', {}, String(opts.inventory[def.type] ?? 0)));
      this.partBtns.set(def.type, btn);
      dock.append(btn);
    });
    this.selSlot = h('div');
    // Mausrad scrollt die Bauleiste horizontal (statt die Kamera zu zoomen)
    dock.addEventListener('wheel', (e) => {
      if (dock.scrollWidth <= dock.clientWidth) return;
      e.preventDefault();
      dock.scrollLeft += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    }, { passive: false });
    // Ausblend-Kanten zeigen, dass die Leiste scrollbar ist
    const edges = () => {
      dock.classList.toggle('scroll-l', dock.scrollLeft > 4);
      dock.classList.toggle('scroll-r', dock.scrollLeft + dock.clientWidth < dock.scrollWidth - 4);
    };
    dock.addEventListener('scroll', edges, { passive: true });
    window.addEventListener('resize', edges);
    this.offResize = () => window.removeEventListener('resize', edges);
    requestAnimationFrame(edges);
    this.dockWrap = h('div.dock-wrap', {}, this.selSlot, dock);

    // Laufleiste (während der Simulation)
    this.runStat = h('div.stat', {}, '0,0 s');
    this.runBar = h('div.run-bar.glass', {}, this.followBtn, this.runStat, this.speedBtn);

    this.toastEl = h('div.toast.glass');

    this.el = h('div.hud', {}, top, this.side, this.dockWrap, this.runBar, this.toastEl);
    if (!isTouch()) this.el.append(this.helpCard());
    parent.append(this.el);
    this.setSelection(null);
  }

  private helpCard(): HTMLElement {
    if (localStorage.getItem('marblelab.v1.helpHidden')) return h('div');
    const rows: [string, string][] = [
      ['Klick', 'Platzieren / Auswählen'], ['R', 'Drehen'], ['Entf', 'Löschen'], ['T', 'Umschalten'],
      ['Q / E', 'Ebene runter / hoch'], ['Leertaste', 'Start / Stopp'], ['Rechte Maus', 'Kamera drehen'], ['Strg+Z / Y', 'Rückgängig / Wiederholen'],
    ];
    const card = h('div.help-card.glass');
    for (const [k, v] of rows) card.append(h('div', {}, h('kbd', {}, k)), h('div', {}, v));
    card.append(h('div.x', { onclick: () => { card.remove(); localStorage.setItem('marblelab.v1.helpHidden', '1'); } }, 'Ausblenden'));
    return card;
  }

  setTool(type: string | null): void {
    this.tool = type;
    for (const [t, b] of this.partBtns) b.classList.toggle('active', t === type);
    if (type) this.partBtns.get(type)?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    this.refreshHint();
  }

  setRemaining(rem: Record<string, number>): void {
    for (const [t, b] of this.partBtns) {
      const c = b.querySelector('.cnt');
      if (c) c.textContent = String(rem[t] ?? 0);
      b.classList.toggle('empty', (rem[t] ?? 0) <= 0);
    }
  }

  private selPart: PartInstance | null = null;

  setSelection(p: PartInstance | null): void {
    this.selPart = p;
    this.selSlot.innerHTML = '';
    this.delBtn.disabled = !p || !!p.locked;
    this.rotBtn.disabled = !this.tool && (!p || !!p.locked);
    if (!p) {
      this.refreshHint();
      return;
    }
    const def = getPart(p.type);
    const label = def.propLabel?.(p.props);
    const chip = h('div.sel-chip.glass', {}, h('div.t', {}, def.name, label ? h('span', {}, label) : null));
    if (def.cycleProp && (!p.locked || def.toggleable)) {
      chip.append(h('button.btn.ghost', { onclick: () => this.cb.cycle() }, icon(I.toggle, 18), 'Umschalten'));
    }
    if (!p.locked) {
      chip.append(h('button.btn.ghost', { onclick: () => this.cb.rotate(), 'aria-label': 'Drehen' }, icon(I.rotate, 18)));
      chip.append(h('button.btn.ghost.danger', { onclick: () => this.cb.remove(), 'aria-label': 'Löschen' }, icon(I.trash, 18)));
    } else {
      chip.append(h('span.hint', {}, icon(I.lock, 14), ' fest'));
    }
    this.selSlot.append(chip);
  }

  private refreshHint(): void {
    this.rotBtn.disabled = !this.tool && (!this.selPart || !!this.selPart.locked);
    if (this.selPart) return;
    this.selSlot.innerHTML = '';
    const touch = isTouch();
    let text = '';
    if (this.tool) text = touch ? 'Tippe aufs Raster zum Platzieren · ⟳ dreht' : 'Klicken zum Platzieren · R dreht · Esc beendet';
    else text = touch ? 'Wähle ein Bauteil · zwei Finger bewegen die Kamera' : 'Wähle ein Bauteil (1–0) oder klicke ein Teil an';
    this.selSlot.append(h('div.hint.glass', {}, text));
  }

  setUndoRedo(u: boolean, r: boolean): void {
    this.undoBtn.disabled = !u;
    this.redoBtn.disabled = !r;
  }

  setLevel(l: number): void {
    this.levelLbl.innerHTML = '';
    this.levelLbl.append('Ebene', h('b', {}, String(l)));
  }

  setRunning(on: boolean): void {
    this.playBtn.innerHTML = '';
    this.playBtn.append(icon(on ? I.stop : I.play, 26));
    this.playBtn.setAttribute('aria-label', on ? 'Simulation stoppen' : 'Simulation starten');
    this.dockWrap.classList.toggle('hidden', on);
    this.runBar.classList.toggle('show', on);
    this.side.classList.toggle('running', on);
    for (const el of this.buildOnly) el.style.display = on ? 'none' : '';
  }

  setRunStat(time: number, extra = ''): void {
    this.runStat.textContent = `${time.toFixed(1).replace('.', ',')} s${extra}`;
  }

  setFollow(on: boolean): void {
    this.followBtn.classList.toggle('on', on);
  }

  setSpeed(s: number): void {
    this.speedBtn.textContent = s === 1 ? '1×' : `${String(s).replace('.', ',')}×`;
    this.speedBtn.classList.toggle('on', s !== 1);
  }

  setGoals(g: GoalState): void {
    if (!this.goalsEl) return;
    this.goalsEl.innerHTML = '';
    const chip = (ok: boolean, txt: string, long: string, bad = false) =>
      h(`div.goal-chip${ok ? '.ok' : ''}${bad ? '.bad' : ''}`, {}, icon(ok ? I.starFill : I.star, 16), h('span', {}, txt), h('span.lbl-long', {}, long));
    this.goalsEl.append(
      chip(g.reached, 'Ziel', ''),
      chip(g.partsUsed <= g.par, `${g.partsUsed}/${g.par}`, ' Teile', g.partsUsed > g.par),
      chip(g.crystalsTotal === 0 || g.crystals >= g.crystalsTotal, `${g.crystals}/${g.crystalsTotal}`, ' Kristalle'),
    );
  }

  toast(msg: string, ms = 1800): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }

  private offResize: () => void = () => {};

  dispose(): void {
    this.offResize();
    clearTimeout(this.toastTimer);
    this.el.remove();
  }
}
