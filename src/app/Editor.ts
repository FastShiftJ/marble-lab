import * as THREE from 'three';
import type { CameraRig } from '../core/CameraRig';
import type { Stage } from '../core/Stage';
import type { TrackView } from '../core/TrackView';
import type { History } from '../model/History';
import type { Track } from '../model/Track';
import { getMaterials } from '../parts/materials';
import { getPart } from '../parts/registry';
import { LEVEL_H, type PartInstance, type PartProps, type Rot } from '../parts/types';
import { partQuat } from '../physics/Simulation';

export interface EditorHooks {
  canAdd(type: string): boolean;
  initialProps(type: string): PartProps | undefined;
  changed(): void;
  selection(part: PartInstance | null): void;
  toast(msg: string): void;
  sound(name: 'place' | 'remove' | 'rotate' | 'error' | 'select' | 'toggle'): void;
}

const NAMES: Record<string, string> = { bounds: 'Passt nicht ins Baufeld', occupied: 'Hier ist schon etwas' };

/**
 * Bau-Logik: Werkzeug, Vorschau ("Ghost"), Platzieren, Auswählen, Drehen, Löschen, Umschalten, Ebenen.
 */
export class Editor {
  tool: string | null = null;
  rot: Rot = 0;
  level = 0;
  selected: number | null = null;
  active = true;
  private ghost: THREE.Group | null = null;
  private ghostValid = false;
  private ghostCell: [number, number] | null = null;
  private guide: THREE.Line;
  private hoverPart: number | null = null;
  private ray = new THREE.Raycaster();
  private lastNdc: THREE.Vector2 | null = null;

  constructor(
    private rig: CameraRig,
    private stage: Stage,
    private track: Track,
    private history: History,
    private view: TrackView,
    private hooks: EditorHooks,
  ) {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, -1, 0)]);
    this.guide = new THREE.Line(g, new THREE.LineDashedMaterial({ color: 0xff7a1a, dashSize: 0.08, gapSize: 0.06, transparent: true, opacity: 0.8 }));
    this.guide.visible = false;
    stage.scene.add(this.guide);
  }

  dispose(): void {
    this.removeGhost();
    this.stage.scene.remove(this.guide);
  }

  setActive(on: boolean): void {
    this.active = on;
    if (!on) {
      this.removeGhost();
      this.view.setHover(null);
    } else if (this.lastNdc) this.hover(this.lastNdc);
  }

  setTool(type: string | null): void {
    this.tool = type;
    if (type) this.select(null);
    this.rebuildGhost();
    if (this.lastNdc) this.hover(this.lastNdc);
  }

  setLevel(l: number): void {
    this.level = Math.max(0, Math.min(this.track.grid.h - 1, l));
    this.stage.setLevel(this.level);
    if (this.lastNdc) this.hover(this.lastNdc);
    this.hooks.changed();
  }

  select(id: number | null): void {
    this.selected = id;
    this.view.setSelected(id);
    this.hooks.selection(id !== null ? this.track.get(id) ?? null : null);
  }

  private removeGhost(): void {
    if (this.ghost) {
      this.stage.scene.remove(this.ghost);
      this.ghost.traverse((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.dispose());
      this.ghost = null;
    }
    this.guide.visible = false;
  }

  private rebuildGhost(): void {
    this.removeGhost();
    if (!this.tool || !this.active) return;
    const def = getPart(this.tool);
    const obj = def.buildVisual({ ...(def.defaultProps ?? {}), ...(this.hooks.initialProps(this.tool) ?? {}) }, getMaterials());
    const g = new THREE.Group();
    g.add(obj);
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = false;
        m.receiveShadow = false;
        m.renderOrder = 5;
      }
    });
    g.visible = false;
    this.ghost = g;
    this.stage.scene.add(g);
    this.applyGhostMaterial();
  }

  private applyGhostMaterial(): void {
    const mats = getMaterials();
    const mat = this.ghostValid ? mats.ghostOk : mats.ghostBad;
    this.ghost?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.material = mat;
    });
  }

  hover(ndc: THREE.Vector2 | null): void {
    this.lastNdc = ndc;
    if (!this.active) return;
    if (!ndc) {
      if (this.ghost) this.ghost.visible = false;
      this.guide.visible = false;
      this.view.setHover(null);
      this.hoverPart = null;
      return;
    }
    this.ray.setFromCamera(ndc, this.rig.camera);
    const hits = this.ray.intersectObjects(this.view.pickables, true);
    this.hoverPart = hits.length ? (hits[0].object.userData.partId as number) : null;
    this.view.setHover(this.tool ? null : this.hoverPart);

    if (!this.tool || !this.ghost) return;
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.level * LEVEL_H);
    const pt = new THREE.Vector3();
    if (!this.ray.ray.intersectPlane(plane, pt)) {
      this.ghost.visible = false;
      this.ghostCell = null;
      return;
    }
    const x = Math.round(pt.x);
    const z = Math.round(pt.z);
    const g = this.track.grid;
    if (x < -1 || z < -1 || x > g.w || z > g.d) {
      this.ghost.visible = false;
      this.guide.visible = false;
      this.ghostCell = null;
      return;
    }
    this.ghostCell = [x, z];
    const valid = this.track.check(this.tool, x, this.level, z, this.rot).ok && this.hooks.canAdd(this.tool);
    if (valid !== this.ghostValid) {
      this.ghostValid = valid;
      this.applyGhostMaterial();
    }
    this.ghost.visible = true;
    this.ghost.position.set(x, this.level * LEVEL_H, z);
    this.ghost.quaternion.copy(partQuat(this.rot));
    if (this.level > 0) {
      this.guide.visible = true;
      this.guide.position.set(x, this.level * LEVEL_H - 0.05, z);
      this.guide.scale.y = this.level * LEVEL_H;
      this.guide.computeLineDistances();
    } else this.guide.visible = false;
  }

  tap(ndc: THREE.Vector2): void {
    if (!this.active) return;
    this.hover(ndc);
    if (this.tool && this.ghostCell) {
      const [x, z] = this.ghostCell;
      const chk = this.track.check(this.tool, x, this.level, z, this.rot);
      if (chk.ok) {
        if (!this.hooks.canAdd(this.tool)) {
          this.hooks.toast(`Keine „${getPart(this.tool).name}“ mehr übrig`);
          this.hooks.sound('error');
          return;
        }
        this.history.record();
        this.track.add(this.tool, x, this.level, z, this.rot, this.hooks.initialProps(this.tool));
        this.hooks.sound('place');
        this.hooks.changed();
        this.hover(ndc);
        return;
      }
      if (this.hoverPart !== null) {
        this.setTool(null);
        this.select(this.hoverPart);
        this.hooks.sound('select');
        this.hooks.changed();
        return;
      }
      this.hooks.toast(NAMES[chk.reason]);
      this.hooks.sound('error');
      return;
    }
    if (this.hoverPart !== null) {
      if (this.selected === this.hoverPart) {
        // Zweites Antippen eines ausgewählten Teils schaltet um (Weiche, Ton, Kanal …)
        if (getPart(this.track.get(this.hoverPart)!.type).cycleProp) {
          this.cycle();
          return;
        }
      }
      this.select(this.hoverPart);
      this.hooks.sound('select');
    } else this.select(null);
    this.hooks.changed();
  }

  /** R: Vorschau drehen oder ausgewähltes Teil drehen (nächste passende Rotation). */
  rotate(): void {
    if (this.tool) {
      this.rot = ((this.rot + 1) % 4) as Rot;
      this.hooks.sound('rotate');
      if (this.lastNdc) this.hover(this.lastNdc);
      return;
    }
    const p = this.selected !== null ? this.track.get(this.selected) : undefined;
    if (!p) return;
    if (p.locked) {
      this.hooks.toast('Dieses Teil ist fest eingebaut');
      this.hooks.sound('error');
      return;
    }
    for (let i = 1; i < 4; i++) {
      const r = ((p.rot + i) % 4) as Rot;
      if (this.track.check(p.type, p.x, p.y, p.z, r, p.id).ok) {
        this.history.record();
        this.track.update(p.id, { rot: r });
        this.view.setSelected(p.id);
        this.hooks.sound('rotate');
        this.hooks.changed();
        return;
      }
    }
    this.hooks.toast('Kein Platz zum Drehen');
    this.hooks.sound('error');
  }

  /** Entf: ausgewähltes (oder überfahrenes) Teil löschen. */
  delete(): void {
    const id = this.selected ?? this.hoverPart;
    const p = id !== null ? this.track.get(id) : undefined;
    if (!p) return;
    if (p.locked) {
      this.hooks.toast('Dieses Teil ist fest eingebaut');
      this.hooks.sound('error');
      return;
    }
    this.history.record();
    this.track.remove(p.id);
    if (this.selected === p.id) this.select(null);
    this.hoverPart = null;
    this.view.setHover(null);
    this.hooks.sound('remove');
    this.hooks.changed();
  }

  /** T / zweites Antippen: Eigenschaft weiterschalten. */
  cycle(): void {
    const p = this.selected !== null ? this.track.get(this.selected) : undefined;
    if (!p) return;
    const def = getPart(p.type);
    if (!def.cycleProp) return;
    if (p.locked && !def.toggleable) {
      this.hooks.toast('Dieses Teil ist fest eingebaut');
      this.hooks.sound('error');
      return;
    }
    this.history.record();
    this.track.update(p.id, { props: def.cycleProp(p.props) });
    this.view.setSelected(p.id);
    this.hooks.sound('toggle');
    this.hooks.selection(this.track.get(p.id) ?? null);
    this.hooks.changed();
  }

  /** Hover/Ghost nach Kamerabewegung aktualisieren. */
  refresh(): void {
    if (this.lastNdc && this.active && this.tool) this.hover(this.lastNdc);
  }
}
