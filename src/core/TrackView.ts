import * as THREE from 'three';
import { getMaterials } from '../parts/materials';
import { getPart } from '../parts/registry';
import { LEVEL_H, partCells, type PartInstance } from '../parts/types';
import { partQuat, partWorldPos } from '../physics/Simulation';
import type { Track } from '../model/Track';

interface Entry { sig: string; obj: THREE.Object3D; part: PartInstance }

const pillarGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 10, 1).translate(0, 0.5, 0);
pillarGeo.userData.shared = true;
const footGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.03, 20).translate(0, 0.015, 0);
footGeo.userData.shared = true;

/**
 * Synchronisiert das Bahnmodell mit der Three.js-Szene: ein Object3D pro Bauteil,
 * Stützen, Hover-/Auswahlrahmen und Bauteil-Animationen.
 */
export class TrackView {
  readonly group = new THREE.Group();
  private entries = new Map<number, Entry>();
  private pillars = new THREE.Group();
  private hoverBox = new THREE.Box3Helper(new THREE.Box3(), 0xffffff);
  private selectBox = new THREE.Box3Helper(new THREE.Box3(), 0xff7a1a);
  private hoverId: number | null = null;
  private selectId: number | null = null;
  states = new Map<number, Record<string, number>>();

  constructor(private track: Track, parent: THREE.Object3D) {
    parent.add(this.group);
    this.group.add(this.pillars);
    (this.hoverBox.material as THREE.LineBasicMaterial).transparent = true;
    (this.hoverBox.material as THREE.LineBasicMaterial).opacity = 0.7;
    (this.selectBox.material as THREE.LineBasicMaterial).depthTest = false;
    this.selectBox.renderOrder = 10;
    this.hoverBox.visible = this.selectBox.visible = false;
    this.group.add(this.hoverBox, this.selectBox);
    track.onChange(() => this.sync());
    this.sync();
  }

  sync(): void {
    const mats = getMaterials();
    const alive = new Set<number>();
    for (const p of this.track.parts) {
      alive.add(p.id);
      const sig = `${p.type}|${p.x}|${p.y}|${p.z}|${p.rot}|${JSON.stringify(p.props)}`;
      const e = this.entries.get(p.id);
      if (e && e.sig === sig) {
        e.part = p;
        continue;
      }
      if (e) this.disposeObj(e.obj);
      const obj = getPart(p.type).buildVisual(p.props, mats);
      obj.position.copy(partWorldPos(p));
      obj.quaternion.copy(partQuat(p.rot));
      obj.userData.partId = p.id;
      obj.traverse((o) => {
        o.userData.partId = p.id;
        if ((o as THREE.Mesh).isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      this.group.add(obj);
      this.entries.set(p.id, { sig, obj, part: p });
    }
    for (const [id, e] of this.entries) {
      if (!alive.has(id)) {
        this.disposeObj(e.obj);
        this.entries.delete(id);
      }
    }
    this.buildPillars();
    this.updateBoxes();
  }

  private disposeObj(obj: THREE.Object3D): void {
    this.group.remove(obj);
    // Geometrien sind pro Teil erzeugt → freigeben; Materialien sind geteilt.
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry !== pillarGeo && m.geometry !== footGeo) m.geometry.dispose();
    });
  }

  private buildPillars(): void {
    this.pillars.clear();
    const mats = getMaterials();
    // Höchste belegte Ebene je Spalte (unterhalb eines bestimmten Niveaus) bestimmen
    const columns = new Map<string, number[]>();
    for (const p of this.track.parts) {
      for (const [x, y, z] of partCells(getPart(p.type), p)) {
        const k = `${x},${z}`;
        const list = columns.get(k) ?? [];
        list.push(y);
        columns.set(k, list);
      }
    }
    for (const p of this.track.parts) {
      const cells = partCells(getPart(p.type), p).filter(([x, , z]) => x === p.x && z === p.z);
      if (!cells.length) continue;
      const minY = Math.min(...cells.map((c) => c[1]));
      if (minY <= 0) continue;
      const below = (columns.get(`${p.x},${p.z}`) ?? []).filter((y) => y < minY);
      const top = minY * LEVEL_H - 0.06;
      const bottom = below.length ? Math.max(...below) * LEVEL_H + 0.25 : -0.065;
      const h = top - bottom;
      if (h < 0.08) continue;
      const pil = new THREE.Mesh(pillarGeo, mats.pillar);
      pil.position.set(p.x, bottom, p.z);
      pil.scale.y = h;
      pil.castShadow = true;
      this.pillars.add(pil);
      if (!below.length) {
        const foot = new THREE.Mesh(footGeo, mats.pillar);
        foot.position.set(p.x, bottom, p.z);
        foot.receiveShadow = true;
        this.pillars.add(foot);
      }
    }
  }

  objectOf(id: number): THREE.Object3D | undefined {
    return this.entries.get(id)?.obj;
  }

  /** Alle Meshes für Raycasts. */
  get pickables(): THREE.Object3D[] {
    return [...this.entries.values()].map((e) => e.obj);
  }

  setHover(id: number | null): void {
    if (this.hoverId === id) return;
    this.hoverId = id;
    this.updateBoxes();
  }

  setSelected(id: number | null): void {
    this.selectId = id;
    this.updateBoxes();
  }

  private updateBoxes(): void {
    const fit = (helper: THREE.Box3Helper, id: number | null) => {
      const obj = id !== null ? this.entries.get(id)?.obj : undefined;
      helper.visible = !!obj;
      if (obj) helper.box.setFromObject(obj).expandByScalar(0.03);
    };
    fit(this.hoverBox, this.hoverId !== this.selectId ? this.hoverId : null);
    fit(this.selectBox, this.selectId);
  }

  setHelpersVisible(v: boolean): void {
    if (!v) this.hoverBox.visible = this.selectBox.visible = false;
    else this.updateBoxes();
  }

  animate(time: number): void {
    for (const e of this.entries.values()) {
      const def = getPart(e.part.type);
      def.animate?.(e.obj, e.part.props, time, this.states.get(e.part.id));
    }
  }
}
