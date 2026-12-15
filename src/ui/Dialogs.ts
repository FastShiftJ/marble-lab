import type { Quality } from '../core/Renderer';
import type { PartInstance } from '../parts/types';
import { decodeTrack, encodeTrack } from '../save/ShareCode';
import { Storage, type SandboxSlot, type Settings } from '../save/Storage';
import { h, icon } from './dom';
import { I } from './icons';

export interface ResultOptions {
  title: string;
  stars: number;
  criteria: { ok: boolean; text: string }[];
  improved: boolean;
  hasNext: boolean;
  onStar(i: number): void;
  onNext(): void;
  onRetry(): void;
  onMenu(): void;
}

/** Modale Dialoge im Liquid-Glass-Stil. */
export class Dialogs {
  private current: HTMLElement | null = null;
  onOpenChange: ((open: boolean) => void) | null = null;

  constructor(private root: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.current) {
        e.stopPropagation();
        this.close();
      }
    }, true);
  }

  get isOpen(): boolean {
    return this.current !== null;
  }

  private open(content: HTMLElement, wide = false, dismissable = true): HTMLElement {
    this.close();
    const modal = h(`div.modal.glass${wide ? '.wide' : ''}`, { role: 'dialog', 'aria-modal': 'true' }, content);
    const back = h('div.modal-back', {}, modal);
    if (dismissable) back.addEventListener('pointerdown', (e) => { if (e.target === back) this.close(); });
    this.root.append(back);
    this.current = back;
    this.onOpenChange?.(true);
    return modal;
  }

  close(): void {
    if (!this.current) return;
    this.current.remove();
    this.current = null;
    this.onOpenChange?.(false);
  }

  /** Öffnet einen Dialog als Promise; Schließen von außen liefert den Fallback-Wert. */
  private modal<T>(fallback: T, build: (finish: (v: T) => void) => HTMLElement, wide = false): Promise<T> {
    return new Promise((resolve) => {
      let done = false;
      let back: HTMLElement | null = null;
      const finish = (v: T) => {
        if (done) return;
        done = true;
        resolve(v);
        if (back && this.current === back) this.close();
      };
      this.open(build(finish), wide);
      back = this.current;
      const obs = new MutationObserver(() => {
        if (back && !back.isConnected) {
          obs.disconnect();
          finish(fallback);
        }
      });
      obs.observe(this.root, { childList: true });
    });
  }

  confirm(title: string, text: string, ok = 'OK'): Promise<boolean> {
    return this.modal(false, (finish) => h('div', {},
      h('h2', {}, title),
      h('p', {}, text),
      h('div.row', {},
        h('button.btn.ghost', { onclick: () => finish(false) }, 'Abbrechen'),
        h('button.btn.primary', { onclick: () => finish(true) }, ok),
      ),
    ));
  }

  prompt(title: string, label: string, value: string): Promise<string | null> {
    const input = h<'input'>('input', { type: 'text', value, maxlength: 60, 'aria-label': label, placeholder: label });
    setTimeout(() => { input.focus(); input.select(); }, 50);
    return this.modal<string | null>(null, (finish) => {
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') finish(input.value.trim() || null); });
      return h('div', {},
        h('h2', {}, title),
        h('p', {}, label),
        input,
        h('div.row', {},
          h('button.btn.ghost', { onclick: () => finish(null) }, 'Abbrechen'),
          h('button.btn.primary', { onclick: () => finish(input.value.trim() || null) }, 'Speichern'),
        ),
      );
    });
  }

  async saveSlot(id: string | undefined, name: string, parts: PartInstance[]): Promise<string> {
    const slotId = id ?? `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    Storage.saveSlot({ id: slotId, name, updated: Date.now(), parts });
    return slotId;
  }

  loadSlot(): Promise<SandboxSlot | null> {
    return this.modal<SandboxSlot | null>(null, (finish) => {
      const list = h('div.slots');
      const render = () => {
        list.innerHTML = '';
        const slots = Storage.slots();
        if (!slots.length) list.append(h('div.empty-note', {}, 'Noch keine gespeicherten Bahnen.'));
        for (const s of slots) {
          const date = new Date(s.updated).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
          list.append(h('div.slot', {},
            h('div.n', {}, h('b', {}, s.name), h('span', {}, `${s.parts.length} Teile · ${date}`)),
            h('button.btn.icon.ghost.danger', {
              title: 'Löschen', 'aria-label': `${s.name} löschen`,
              onclick: () => { Storage.deleteSlot(s.id); render(); },
            }, icon(I.trash, 18)),
            h('button.btn.white', { onclick: () => finish(s) }, 'Laden'),
          ));
        }
      };
      render();
      return h('div', {},
        h('h2', {}, 'Bahn laden'),
        h('p', {}, 'Deine gespeicherten Bahnen auf diesem Gerät.'),
        list,
        h('div.row', {}, h('button.btn.ghost', { onclick: () => finish(null) }, 'Schließen')),
      );
    });
  }

  share(name: string, parts: PartInstance[]): Promise<void> {
    const code = encodeTrack(name, parts);
    const ta = h<'textarea'>('textarea', { readonly: true, 'aria-label': 'Bahn-Code' });
    ta.value = code;
    setTimeout(() => ta.select(), 50);
    return this.modal<void>(undefined, (finish) => {
      const copyBtn = h<'button'>('button.btn.primary', {
        onclick: async () => {
          try {
            await navigator.clipboard.writeText(code);
          } catch {
            ta.select();
            document.execCommand('copy');
          }
          copyBtn.innerHTML = '';
          copyBtn.append(icon(I.check, 18), 'Kopiert');
        },
      }, icon(I.copy, 18), 'Kopieren');
      return h('div', {},
        h('h2', {}, 'Bahn teilen'),
        h('p', {}, `Kopiere diesen Code (${code.length} Zeichen) und schicke ihn an Freunde. Über „Code importieren“ laden sie deine Bahn.`),
        ta,
        h('div.row', {}, h('button.btn.ghost', { onclick: () => finish() }, 'Fertig'), copyBtn),
      );
    }, true);
  }

  importCode(): Promise<{ name: string; parts: PartInstance[] } | null> {
    const ta = h<'textarea'>('textarea', { placeholder: 'ML1.…', 'aria-label': 'Bahn-Code' });
    setTimeout(() => ta.focus(), 50);
    return this.modal<{ name: string; parts: PartInstance[] } | null>(null, (finish) => {
      const err = h('p', { style: 'color:var(--danger);margin:10px 0 0;min-height:1.4em' });
      const go = () => {
        try {
          const res = decodeTrack(ta.value);
          if (!res.parts.length) throw new Error('Der Code enthält keine Bauteile.');
          finish(res);
        } catch (e) {
          err.textContent = (e as Error).message;
        }
      };
      return h('div', {},
        h('h2', {}, 'Code importieren'),
        h('p', {}, 'Füge einen geteilten Bahn-Code ein. Die aktuelle Bahn wird ersetzt (Rückgängig möglich).'),
        ta, err,
        h('div.row', {},
          h('button.btn.ghost', { onclick: () => finish(null) }, 'Abbrechen'),
          h('button.btn.primary', { onclick: go }, icon(I.import, 18), 'Importieren'),
        ),
      );
    });
  }

  result(o: ResultOptions): void {
    const stars = h('div.result-stars');
    for (let i = 0; i < 3; i++) {
      const s = h(`div.s${i < o.stars ? '.on' : ''}`, { style: `animation-delay:${0.15 + i * 0.25}s`, html: `<svg viewBox="0 0 24 24" width="64" height="64"><path fill="currentColor" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>` });
      stars.append(s);
      if (i < o.stars) setTimeout(() => o.onStar(i), 150 + i * 250);
    }
    const crit = h('div.crit');
    for (const c of o.criteria) crit.append(h(`div${c.ok ? '.ok' : ''}`, {}, icon(c.ok ? I.check : I.close, 18), c.text));
    const row = h('div.row', {},
      h('button.btn.ghost', { onclick: () => { this.close(); o.onMenu(); } }, 'Menü'),
      h('button.btn.ghost', { onclick: () => { this.close(); o.onRetry(); } }, icon(I.retry, 18), 'Nochmal'),
    );
    if (o.hasNext) row.append(h('button.btn.primary', { onclick: () => { this.close(); o.onNext(); } }, 'Weiter', icon(I.next, 18)));
    this.open(h('div', { style: 'text-align:center' },
      h('h2', {}, o.title),
      h('p', {}, o.improved ? 'Neuer Bestwert gespeichert.' : 'Ergebnis'),
      stars, crit, row,
    ), false, false);
  }

  settings(s: Settings, apply: (s: Settings) => void, extra: { onResetProgress(): void }): void {
    const cur = { ...s };
    const update = () => apply({ ...cur });
    const seg = <T extends string>(opts: [T, string][], get: () => T, set: (v: T) => void) => {
      const el = h('div.seg');
      const render = () => {
        el.innerHTML = '';
        for (const [v, label] of opts) el.append(h(`button${get() === v ? '.on' : ''}`, { onclick: () => { set(v); render(); update(); } }, label));
      };
      render();
      return el;
    };
    const sw = (get: () => boolean, set: (v: boolean) => void, label: string) => {
      const b = h<'button'>(`button.switch${get() ? '.on' : ''}`, { role: 'switch', 'aria-label': label, 'aria-checked': String(get()) });
      b.addEventListener('click', () => { set(!get()); b.classList.toggle('on', get()); b.setAttribute('aria-checked', String(get())); update(); });
      return b;
    };
    const vol = h<'input'>('input', { type: 'range', min: 0, max: 1, step: 0.05, 'aria-label': 'Lautstärke' });
    vol.value = String(cur.volume);
    vol.addEventListener('input', () => { cur.volume = Number(vol.value); update(); });
    const row = (label: string, sub: string, ctrl: HTMLElement) => h('div.setting', {}, h('div', {}, label, sub ? h('small', {}, sub) : null), ctrl);
    this.open(h('div', {},
      h('h2', {}, 'Einstellungen'),
      h('div.settings-list', {},
        row('Lautstärke', '', vol),
        row('Grafik', 'Auto passt sich deinem Gerät an', seg<Quality>([['auto', 'Auto'], ['high', 'Hoch'], ['medium', 'Mittel'], ['low', 'Niedrig']], () => cur.quality, (v) => (cur.quality = v))),
        row('Leuchteffekte', 'Bloom auf Boostern & Portalen', sw(() => cur.bloom, (v) => (cur.bloom = v), 'Leuchteffekte')),
        row('Schatten', '', sw(() => cur.shadows, (v) => (cur.shadows = v), 'Schatten')),
        row('Murmel verfolgen', 'Kamera folgt beim Start automatisch', sw(() => cur.follow, (v) => (cur.follow = v), 'Murmel verfolgen')),
        row('FPS anzeigen', '', sw(() => cur.showFps, (v) => (cur.showFps = v), 'FPS anzeigen')),
      ),
      h('div.row', {},
        h('button.btn.ghost.danger', {
          onclick: async () => {
            if (await this.confirm('Fortschritt zurücksetzen?', 'Alle Sterne und Puzzle-Zwischenstände werden gelöscht. Sandbox-Bahnen bleiben erhalten.', 'Zurücksetzen')) extra.onResetProgress();
          },
        }, 'Fortschritt zurücksetzen'),
        h('button.btn.primary', { onclick: () => this.close() }, 'Fertig'),
      ),
    ));
  }
}
