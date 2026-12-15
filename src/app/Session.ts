import * as THREE from 'three';
import type { AudioEngine } from '../core/Audio';
import type { CameraRig } from '../core/CameraRig';
import type { Effects } from '../core/Effects';
import type { Action } from '../core/Input';
import type { Loop } from '../core/Loop';
import { createMarbleMesh } from '../core/MarbleView';
import type { Stage } from '../core/Stage';
import { TrackView } from '../core/TrackView';
import type { LevelDef } from '../levels/types';
import { History } from '../model/History';
import { Track } from '../model/Track';
import { getPart, PART_LIST } from '../parts/registry';
import { LEVEL_H, type PartInstance, type PartProps } from '../parts/types';
import { Simulation } from '../physics/Simulation';
import type { Dialogs } from '../ui/Dialogs';
import { Hud } from '../ui/Hud';
import { Storage } from '../save/Storage';
import { Editor } from './Editor';

export type SessionMode =
  | { kind: 'puzzle'; level: LevelDef }
  | { kind: 'sandbox'; parts?: PartInstance[]; name?: string; slotId?: string };

export interface SessionDeps {
  stage: Stage;
  rig: CameraRig;
  audio: AudioEngine;
  effects: Effects;
  loop: Loop;
  ui: HTMLElement;
  dialogs: Dialogs;
  exit(): void;
  openSettings(): void;
  startLevel(id: number): void;
  hasLevel(id: number): boolean;
  follow(): boolean;
  setFollow(on: boolean): void;
}

const CRYSTAL_COLOR = 0x46e6ff;
const SPEEDS = [1, 0.5, 0.25];

/**
 * Eine laufende Spielsitzung (Puzzle-Level oder Sandbox):
 * Modell, Ansicht, Editor, HUD und – während der Simulation – die Physik.
 */
export class Session {
  readonly track: Track;
  readonly history: History;
  readonly view: TrackView;
  readonly editor: Editor;
  readonly hud: Hud;
  sim: Simulation | null = null;
  private marbleObjs: THREE.Object3D[] = [];
  private crystalObjs: THREE.Object3D[] = [];
  private crystalTaken = new Set<number>();
  private settledTimer = 0;
  private time = 0;
  private speedIdx = 0;
  private finished = false;
  slotId: string | undefined;
  name: string;

  constructor(private deps: SessionDeps, readonly mode: SessionMode) {
    const { stage } = deps;
    const grid = mode.kind === 'puzzle' ? mode.level.grid : { w: 16, d: 16, h: 16 };
    stage.setGrid(grid);
    this.track = new Track(grid);
    this.history = new History(this.track);
    this.view = new TrackView(this.track, stage.root);
    this.name = mode.kind === 'sandbox' ? mode.name ?? 'Meine Bahn' : mode.level.name;
    this.slotId = mode.kind === 'sandbox' ? mode.slotId : undefined;

    if (mode.kind === 'puzzle') {
      const L = mode.level;
      const fixed: PartInstance[] = L.parts.map((p, i) => ({
        id: i + 1, type: p.type, x: p.x, y: p.y, z: p.z, rot: p.rot ?? 0,
        props: { ...(getPart(p.type).defaultProps ?? {}), ...(p.props ?? {}) }, locked: true,
      }));
      const draft = Storage.puzzleDraft(L.id) ?? [];
      const own = draft.filter((p) => !p.locked).map((p, i) => ({ ...p, id: 1000 + i }));
      this.track.load([...fixed, ...own]);
      // Entwurf nur übernehmen, wenn er noch gültig ist (Inventar & Platz)
      if (own.length && !this.draftValid()) this.track.load(fixed);
    } else if (mode.parts) {
      this.track.load(mode.parts);
    }

    const dockParts = mode.kind === 'puzzle' ? PART_LIST.filter((d) => (mode.level.inventory[d.type] ?? 0) > 0) : PART_LIST;
    this.hud = new Hud(deps.ui, {
      title: mode.kind === 'puzzle' ? mode.level.name : this.name,
      subtitle: mode.kind === 'puzzle' ? `Level ${mode.level.id} · ${mode.level.hint}` : 'Sandbox · freies Bauen',
      mode: mode.kind,
      parts: dockParts,
      inventory: mode.kind === 'puzzle' ? mode.level.inventory : undefined,
    }, {
      back: () => deps.exit(),
      tool: (t) => { this.editor.setTool(t); this.hud.setTool(t); },
      play: () => this.toggleSim(),
      undo: () => this.action('undo'),
      redo: () => this.action('redo'),
      rotate: () => this.action('rotate'),
      remove: () => this.action('delete'),
      cycle: () => this.action('cycle'),
      level: (d) => this.action(d > 0 ? 'levelUp' : 'levelDown'),
      follow: () => this.action('follow'),
      speed: () => this.cycleSpeed(),
      extra: (a) => this.extra(a),
    });

    this.editor = new Editor(deps.rig, stage, this.track, this.history, this.view, {
      canAdd: (type) => this.remaining(type) > 0,
      initialProps: (type) => this.initialProps(type),
      changed: () => this.changed(),
      selection: (p) => this.hud.setSelection(p),
      toast: (m) => this.hud.toast(m),
      sound: (n) => deps.audio.sfx(n),
    });
    this.history.onChange = () => this.hud.setUndoRedo(this.history.canUndo, this.history.canRedo);
    this.history.onChange();

    this.buildCrystals();
    const startLevel = this.suggestedLevel();
    this.editor.setLevel(startLevel);
    deps.rig.setAutoRotate(0);
    if (mode.kind === 'sandbox' && this.track.parts.length) this.frameTrack();
    else deps.rig.frame(stage.center.setY(startLevel * LEVEL_H * 0.5), Math.max(grid.w, grid.d));
    this.hud.setFollow(deps.follow());
    this.changed();
  }

  /** Kamera auf die aktuelle Bahn ausrichten (nach Laden/Import). */
  private frameTrack(): void {
    const parts = this.track.parts;
    if (!parts.length) return;
    const box = new THREE.Box3();
    for (const p of parts) box.expandByPoint(new THREE.Vector3(p.x, p.y * LEVEL_H, p.z));
    box.expandByScalar(1);
    const size = box.getSize(new THREE.Vector3());
    this.deps.rig.frame(box.getCenter(new THREE.Vector3()), Math.max(size.x, size.z, size.y * 1.4));
    this.editor.setLevel(this.suggestedLevel());
  }

  private draftValid(): boolean {
    if (this.mode.kind !== 'puzzle') return true;
    const counts = this.track.countByType();
    for (const [t, n] of Object.entries(counts)) if (n > (this.mode.level.inventory[t] ?? 0)) return false;
    // Überlappungen prüfen
    for (const p of this.track.parts) if (!this.track.check(p.type, p.x, p.y, p.z, p.rot, p.id).ok) return false;
    return true;
  }

  /** Startebene: Höhe des Starts (Puzzle) bzw. 0. */
  private suggestedLevel(): number {
    const start = this.track.parts.find((p) => p.type === 'start');
    return start ? start.y : 0;
  }

  private remaining(type: string): number {
    if (this.mode.kind !== 'puzzle') return Infinity;
    return (this.mode.level.inventory[type] ?? 0) - (this.track.countByType()[type] ?? 0);
  }

  private initialProps(type: string): PartProps | undefined {
    if (type === 'teleporter') {
      // Kanal mit freiem Partner wählen
      const counts = new Map<number, number>();
      for (const p of this.track.parts) if (p.type === 'teleporter') counts.set(Number(p.props.channel ?? 0), (counts.get(Number(p.props.channel ?? 0)) ?? 0) + 1);
      for (let c = 0; c < 4; c++) if ((counts.get(c) ?? 0) === 1) return { channel: c };
      for (let c = 0; c < 4; c++) if (!counts.has(c)) return { channel: c };
      return { channel: 0 };
    }
    if (type === 'start' && this.mode.kind === 'sandbox') {
      const last = [...this.track.parts].reverse().find((p) => p.type === 'start');
      if (last) return { marble: last.props.marble };
    }
    return undefined;
  }

  private changed(): void {
    this.hud.setLevel(this.editor.level);
    if (this.mode.kind === 'puzzle') {
      const rem: Record<string, number> = {};
      for (const t of Object.keys(this.mode.level.inventory)) rem[t] = this.remaining(t);
      this.hud.setRemaining(rem);
      this.updateGoals(false);
      Storage.savePuzzleDraft(this.mode.level.id, this.track.parts.filter((p) => !p.locked));
    } else {
      Storage.saveAutosave(this.track.parts);
    }
  }

  private updateGoals(reached: boolean): void {
    if (this.mode.kind !== 'puzzle') return;
    this.hud.setGoals({
      reached,
      partsUsed: this.track.placedCount,
      par: this.mode.level.par,
      crystals: this.crystalTaken.size,
      crystalsTotal: this.mode.level.crystals.length,
    });
  }

  // ---------- Kristalle ----------
  private buildCrystals(): void {
    if (this.mode.kind !== 'puzzle') return;
    const geo = new THREE.OctahedronGeometry(0.14, 0);
    const mat = new THREE.MeshStandardMaterial({ color: CRYSTAL_COLOR, emissive: CRYSTAL_COLOR, emissiveIntensity: 3.2, roughness: 0.15, metalness: 0.2, flatShading: true });
    for (const [x, y, z] of this.mode.level.crystals) {
      const m = new THREE.Mesh(geo, mat);
      m.scale.set(1, 1.5, 1);
      m.position.set(x, y * LEVEL_H + 0.25, z);
      m.castShadow = true;
      this.deps.stage.scene.add(m);
      this.crystalObjs.push(m);
    }
  }

  // ---------- Simulation ----------
  toggleSim(): void {
    if (this.sim) this.stopSim();
    else this.startSim();
  }

  startSim(): void {
    if (this.sim) return;
    if (!this.track.parts.some((p) => p.type === 'start')) {
      this.hud.toast('Platziere zuerst einen Start');
      this.deps.audio.sfx('error');
      return;
    }
    this.sim = new Simulation(this.track.parts, { crystals: this.mode.kind === 'puzzle' ? this.mode.level.crystals : [] });
    this.view.states.clear();
    for (const p of this.track.parts) {
      const st = this.sim.getState(p.id);
      if (st) this.view.states.set(p.id, st);
    }
    for (const m of this.sim.marbles) {
      const o = createMarbleMesh(m.type);
      o.position.copy(m.curP);
      this.deps.stage.scene.add(o);
      this.marbleObjs.push(o);
    }
    this.crystalTaken.clear();
    this.crystalObjs.forEach((c) => (c.visible = true));
    this.time = 0;
    this.settledTimer = 0;
    this.finished = false;
    this.editor.setActive(false);
    this.view.setHelpersVisible(false);
    this.deps.stage.setBuildHelpersVisible(false);
    this.hud.setRunning(true);
    this.deps.loop.reset();
    this.applySpeed();
    this.deps.audio.sfx('start');
    this.updateGoals(false);
    if (this.deps.follow() && this.sim.marbles[0]) this.deps.rig.follow(this.sim.marbles[0].curP.clone());
  }

  stopSim(): void {
    if (!this.sim) return;
    this.sim.dispose();
    this.sim = null;
    for (const o of this.marbleObjs) this.deps.stage.scene.remove(o);
    this.marbleObjs = [];
    this.view.states.clear();
    this.crystalObjs.forEach((c) => (c.visible = true));
    this.crystalTaken.clear();
    this.deps.rig.follow(null);
    this.deps.loop.timeScale = 1;
    this.editor.setActive(true);
    this.view.setHelpersVisible(true);
    this.deps.stage.setBuildHelpersVisible(true);
    this.deps.stage.setLevel(this.editor.level);
    this.hud.setRunning(false);
    this.deps.audio.setRolling(0);
    this.deps.audio.sfx('stop');
    this.updateGoals(false);
    this.view.sync();
  }

  private cycleSpeed(): void {
    this.speedIdx = (this.speedIdx + 1) % SPEEDS.length;
    this.applySpeed();
  }

  private applySpeed(): void {
    this.deps.loop.timeScale = this.sim ? SPEEDS[this.speedIdx] : 1;
    this.hud.setSpeed(SPEEDS[this.speedIdx]);
  }

  fixedUpdate(): void {
    const sim = this.sim;
    if (!sim) return;
    sim.step();
    this.time += 1 / 60;
    for (const ev of sim.takeEvents()) this.handleEvent(ev);
    if (sim && this.sim === sim && sim.allSettled && !this.finished) {
      this.settledTimer += 1 / 60;
      if (sim.allDone && this.settledTimer > 0.9) this.finish(true);
      else if (!sim.allDone && this.settledTimer > 1.4) this.finish(false);
    }
  }

  private handleEvent(ev: ReturnType<Simulation['takeEvents']>[number]): void {
    const { audio, effects, rig } = this.deps;
    const sim = this.sim!;
    switch (ev.type) {
      case 'goal': {
        audio.goal();
        const m = sim.marbles.find((mm) => mm.id === ev.marble);
        if (m) effects.burst(m.curP.clone().add(new THREE.Vector3(0, 0.2, 0)), { count: 70, speed: 4, size: 0.13 });
        rig.shake(0.07);
        if (this.mode.kind === 'puzzle') this.updateGoals(true);
        else this.hud.toast('Ziel erreicht!');
        break;
      }
      case 'crystal': {
        this.crystalTaken.add(ev.index);
        const c = this.crystalObjs[ev.index];
        if (c) {
          c.visible = false;
          effects.burst(c.position.clone(), { count: 30, colors: [CRYSTAL_COLOR, 0xffffff], speed: 2.5, life: 0.8, gravity: 2 });
        }
        audio.crystal();
        this.updateGoals(false);
        break;
      }
      case 'bell':
        audio.bell(ev.note, ev.volume);
        break;
      case 'boost':
        audio.boost(ev.volume);
        break;
      case 'teleport': {
        audio.teleport();
        for (const id of [ev.from, ev.to]) {
          const o = this.view.objectOf(id);
          if (o) effects.burst(o.position.clone().add(new THREE.Vector3(0, 0.25, 0)), { count: 26, colors: [0xb57bff, 0x46e6ff, 0xffffff], speed: 2, life: 0.6, gravity: 0 });
        }
        break;
      }
      case 'bounce':
        audio.bounce(ev.volume);
        break;
      case 'switch':
        audio.sfx('toggle');
        this.view.sync();
        break;
      case 'impact':
        audio.impact(ev.volume);
        break;
      case 'fail': {
        const m = sim.marbles.find((mm) => mm.id === ev.marble);
        this.hud.toast(ev.reason === 'fell' ? 'Murmel ist abgestürzt' : 'Murmel steckt fest');
        if (m && ev.reason === 'fell') this.marbleObjs[sim.marbles.indexOf(m)].visible = false;
        break;
      }
    }
  }

  private finish(success: boolean): void {
    this.finished = true;
    const { audio } = this.deps;
    if (this.mode.kind === 'sandbox') {
      if (success) this.hud.toast('Alle Murmeln im Ziel!', 2200);
      return;
    }
    if (!success) {
      audio.fail();
      this.hud.toast('Nicht geschafft – passe die Bahn an', 2400);
      setTimeout(() => { if (this.sim && this.finished) this.stopSim(); }, 900);
      return;
    }
    const L = this.mode.level;
    const used = this.track.placedCount;
    const res = {
      goal: true,
      par: used <= L.par,
      crystals: this.crystalTaken.size >= L.crystals.length,
    };
    const stars = 1 + (res.par ? 1 : 0) + (res.crystals ? 1 : 0);
    const improved = Storage.saveResult(L.id, { stars, ...res, bestParts: used });
    audio.win();
    setTimeout(() => {
      if (!this.sim) return;
      this.deps.dialogs.result({
        title: stars === 3 ? 'Perfekt!' : 'Geschafft!',
        stars,
        criteria: [
          { ok: true, text: 'Ziel erreicht' },
          { ok: res.par, text: `Höchstens ${L.par} ${L.par === 1 ? "Teil" : "Teile"} (${used} verwendet)` },
          { ok: res.crystals, text: L.crystals.length ? `Alle Kristalle (${this.crystalTaken.size}/${L.crystals.length})` : 'Keine Kristalle in diesem Level' },
        ],
        improved,
        hasNext: this.deps.hasLevel(L.id + 1),
        onStar: (i) => audio.star(i),
        onNext: () => this.deps.startLevel(L.id + 1),
        onRetry: () => this.stopSim(),
        onMenu: () => this.deps.exit(),
      });
    }, 700);
  }

  frame(dt: number, alpha: number, time: number): void {
    const sim = this.sim;
    if (sim) {
      let roll = 0;
      sim.marbles.forEach((m, i) => {
        const o = this.marbleObjs[i];
        o.position.lerpVectors(m.prevP, m.curP, alpha);
        o.quaternion.slerpQuaternions(m.prevQ, m.curQ, alpha);
        roll = Math.max(roll, m.rolling);
      });
      this.deps.audio.setRolling(roll * this.deps.loop.timeScale);
      if (this.deps.follow()) {
        const target = sim.marbles.find((m) => !m.done && !m.failed) ?? sim.marbles.find((m) => m.done) ?? sim.marbles[0];
        if (target) {
          const idx = sim.marbles.indexOf(target);
          this.deps.rig.follow(this.marbleObjs[idx].position.clone());
        }
      }
      const done = sim.marbles.filter((m) => m.done).length;
      this.hud.setRunStat(this.time, sim.marbles.length > 1 ? ` · ${done}/${sim.marbles.length}` : '');
    }
    for (const c of this.crystalObjs) {
      c.rotation.y = time * 1.6;
      c.position.y += Math.sin(time * 2.2 + c.position.x) * 0.0006;
    }
    this.view.animate(time);
    void dt;
  }

  action(a: Action, arg?: number): void {
    const running = !!this.sim;
    switch (a) {
      case 'toggleSim': this.toggleSim(); return;
      case 'follow': {
        const on = !this.deps.follow();
        this.deps.setFollow(on);
        this.hud.setFollow(on);
        if (!on) this.deps.rig.follow(null);
        this.hud.toast(on ? 'Kamera folgt der Murmel' : 'Freie Kamera');
        return;
      }
      case 'escape':
        if (running) return;
        if (this.editor.tool) { this.editor.setTool(null); this.hud.setTool(null); }
        else this.editor.select(null);
        return;
      case 'cycle':
        if (running) {
          // Weichen dürfen auch live umgeschaltet werden
          const sel = this.editor.selected !== null ? this.track.get(this.editor.selected) : undefined;
          if (sel && getPart(sel.type).toggleable) this.sim!.cyclePart(sel.id);
          return;
        }
        this.editor.cycle();
        return;
    }
    if (running) return;
    switch (a) {
      case 'rotate': this.editor.rotate(); break;
      case 'delete': this.editor.delete(); break;
      case 'undo':
        if (this.history.undo()) { this.editor.select(null); this.deps.audio.sfx('click'); this.changed(); }
        break;
      case 'redo':
        if (this.history.redo()) { this.editor.select(null); this.deps.audio.sfx('click'); this.changed(); }
        break;
      case 'levelUp': this.editor.setLevel(this.editor.level + 1); this.deps.audio.sfx('click'); break;
      case 'levelDown': this.editor.setLevel(this.editor.level - 1); this.deps.audio.sfx('click'); break;
      case 'tool': {
        const btnParts = this.mode.kind === 'puzzle' ? PART_LIST.filter((d) => (this.mode.kind === 'puzzle' && (this.mode.level.inventory[d.type] ?? 0) > 0)) : PART_LIST;
        const def = btnParts[arg ?? 0];
        if (def) {
          const t = this.editor.tool === def.type ? null : def.type;
          this.editor.setTool(t);
          this.hud.setTool(t);
        }
        break;
      }
    }
  }

  /** Tap während der Simulation: Weichen live umschalten. */
  tapDuringSim(ndc: THREE.Vector2): void {
    if (!this.sim) return;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.deps.rig.camera);
    const hit = ray.intersectObjects(this.view.pickables, true)[0];
    const id = hit?.object.userData.partId as number | undefined;
    if (id === undefined) return;
    const p = this.track.get(id);
    if (p && getPart(p.type).toggleable) this.sim.cyclePart(id);
  }

  private async extra(a: 'save' | 'load' | 'share' | 'import' | 'clear' | 'settings' | 'reset'): Promise<void> {
    const d = this.deps.dialogs;
    switch (a) {
      case 'settings':
        this.deps.openSettings();
        break;
      case 'reset':
        if (this.track.placedCount === 0) return;
        if (await d.confirm('Neu anfangen?', 'Alle selbst platzierten Teile werden entfernt.', 'Entfernen')) {
          this.history.record();
          this.track.clear(true);
          this.editor.select(null);
          this.changed();
        }
        break;
      case 'clear':
        if (!this.track.parts.length) return;
        if (await d.confirm('Alles löschen?', 'Die ganze Bahn wird entfernt. Mit Rückgängig holst du sie zurück.', 'Löschen')) {
          this.history.record();
          this.track.clear(false);
          this.editor.select(null);
          this.changed();
        }
        break;
      case 'save': {
        const name = await d.prompt('Bahn speichern', 'Name der Bahn', this.name);
        if (!name) return;
        this.name = name;
        this.slotId = await d.saveSlot(this.slotId, name, this.track.parts);
        this.hud.toast('Gespeichert');
        break;
      }
      case 'load': {
        const slot = await d.loadSlot();
        if (!slot) return;
        this.history.record();
        this.track.load(slot.parts);
        this.name = slot.name;
        this.slotId = slot.id;
        this.editor.select(null);
        this.changed();
        this.hud.toast(`„${slot.name}“ geladen`);
        this.frameTrack();
        break;
      }
      case 'share':
        await d.share(this.name, this.track.parts);
        break;
      case 'import': {
        const res = await d.importCode();
        if (!res) return;
        this.history.record();
        this.track.load(res.parts);
        this.name = res.name;
        this.slotId = undefined;
        this.editor.select(null);
        this.changed();
        this.hud.toast(`„${res.name}“ importiert`);
        this.frameTrack();
        break;
      }
    }
  }

  dispose(): void {
    if (this.sim) {
      this.sim.dispose();
      this.sim = null;
    }
    for (const o of this.marbleObjs) this.deps.stage.scene.remove(o);
    for (const c of this.crystalObjs) this.deps.stage.scene.remove(c);
    this.deps.audio.setRolling(0);
    this.deps.loop.timeScale = 1;
    this.deps.rig.follow(null);
    this.editor.dispose();
    this.deps.stage.root.remove(this.view.group);
    this.view.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
    });
    this.hud.dispose();
    this.deps.effects.clear();
  }
}
