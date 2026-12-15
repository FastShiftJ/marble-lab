import * as THREE from 'three';

export type Action =
  | 'rotate' | 'delete' | 'toggleSim' | 'undo' | 'redo' | 'levelUp' | 'levelDown'
  | 'cycle' | 'escape' | 'follow' | 'tool';

export interface InputHandlers {
  hover(ndc: THREE.Vector2 | null): void;
  tap(ndc: THREE.Vector2): void;
  action(a: Action, arg?: number): void;
}

/**
 * Übersetzt Maus, Touch und Tastatur in semantische Aktionen.
 * Ein Tap/Klick zählt nur, wenn sich der Zeiger kaum bewegt hat und kein zweiter Finger beteiligt war.
 */
export class Input {
  private pointers = new Map<number, { x: number; y: number; t: number }>();
  private multi = false;
  enabled = true;

  constructor(private el: HTMLElement, private h: InputHandlers) {
    el.addEventListener('pointerdown', this.down);
    el.addEventListener('pointermove', this.move);
    el.addEventListener('pointerup', this.up);
    el.addEventListener('pointercancel', this.cancel);
    el.addEventListener('pointerleave', () => this.h.hover(null));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', this.key);
  }

  private ndc(e: PointerEvent): THREE.Vector2 {
    const r = this.el.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }

  private down = (e: PointerEvent): void => {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
    if (this.pointers.size > 1) this.multi = true;
    if (e.pointerType !== 'mouse' && this.pointers.size === 1 && this.enabled) this.h.hover(this.ndc(e));
  };

  private move = (e: PointerEvent): void => {
    if (!this.enabled) return;
    if (e.pointerType === 'mouse') {
      if (e.buttons === 0 || e.buttons === 1) this.h.hover(this.ndc(e));
    }
  };

  private up = (e: PointerEvent): void => {
    const p = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (!p) return;
    const wasMulti = this.multi;
    if (this.pointers.size === 0) this.multi = false;
    if (!this.enabled || wasMulti) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const dist = Math.hypot(e.clientX - p.x, e.clientY - p.y);
    const dur = performance.now() - p.t;
    const slop = e.pointerType === 'mouse' ? 5 : 12;
    if (dist < slop && dur < 600) this.h.tap(this.ndc(e));
  };

  private cancel = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 0) this.multi = false;
  };

  private key = (e: KeyboardEvent): void => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (!this.enabled) {
      if (e.key === 'Escape') this.h.action('escape');
      return;
    }
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    let a: Action | null = null;
    let arg: number | undefined;
    if (mod && k === 'z' && !e.shiftKey) a = 'undo';
    else if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) a = 'redo';
    else if (mod) return;
    else if (k === 'r') a = 'rotate';
    else if (k === 'delete' || k === 'backspace') a = 'delete';
    else if (k === ' ') a = 'toggleSim';
    else if (k === 'e' || k === 'pageup') a = 'levelUp';
    else if (k === 'q' || k === 'pagedown') a = 'levelDown';
    else if (k === 't') a = 'cycle';
    else if (k === 'f') a = 'follow';
    else if (k === 'escape') a = 'escape';
    else if (/^[0-9]$/.test(k)) {
      a = 'tool';
      arg = k === '0' ? 9 : Number(k) - 1;
    }
    if (a) {
      e.preventDefault();
      this.h.action(a, arg);
    }
  };
}
