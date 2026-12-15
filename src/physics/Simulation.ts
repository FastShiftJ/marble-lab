import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { getPart } from '../parts/registry';
import {
  LEVEL_H, MARBLE_R, cellKey, partCells,
  type MarbleHandle, type PartDef, type PartInstance, type SimApi, type SimEvent, type Vec3, type ZoneContext, type ZoneSpec,
} from '../parts/types';
import { MARBLES, isMarbleType, type MarbleType } from './marbles';

export const PHYSICS_DT = 1 / 60;
export const GRAVITY = 13;
/** Physik-Unterschritte je 60-Hz-Schritt (stabilere Kontakte bei hohen Geschwindigkeiten). */
export const SUBSTEPS = 1;

export function partWorldPos(p: Pick<PartInstance, 'x' | 'y' | 'z'>, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(p.x, p.y * LEVEL_H, p.z);
}

export function partQuat(rot: number, out = new THREE.Quaternion()): THREE.Quaternion {
  return out.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (rot * Math.PI) / 2);
}

interface PartRT {
  inst: PartInstance;
  def: PartDef;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  inv: THREE.Quaternion;
  zones: ZoneSpec[];
  tagged: Map<string, RAPIER.Collider[]>;
  state: Record<string, number>;
}

export class MarbleRT implements MarbleHandle {
  prevP = new THREE.Vector3();
  curP = new THREE.Vector3();
  prevQ = new THREE.Quaternion();
  curQ = new THREE.Quaternion();
  lastV = new THREE.Vector3();
  inZones = new Set<string>();
  cooldown: Record<string, number> = {};
  done = false;
  failed = false;
  stuckTime = 0;
  boost: number;
  bounce: number;
  mass: number;
  /** Geschwindigkeit und Bodenkontakt für das Rollgeräusch. */
  rolling = 0;
  constructor(
    public id: number,
    public type: MarbleType,
    public body: RAPIER.RigidBody,
    public collider: RAPIER.Collider,
  ) {
    const spec = MARBLES[type];
    this.boost = spec.boost;
    this.bounce = spec.bounce;
    this.mass = body.mass();
  }
  speed(): number {
    const v = this.body.linvel();
    return Math.hypot(v.x, v.y, v.z);
  }
}

export interface SimOptions {
  crystals?: Vec3[];
  /** Murmeltyp für Startteile ohne eigene Angabe. */
  defaultMarble?: MarbleType;
}

const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();

/**
 * Physik-Simulation einer Bahn. Unabhängig vom Rendering, läuft auch headless.
 */
export class Simulation implements SimApi {
  world: RAPIER.World;
  marbles: MarbleRT[] = [];
  parts: PartRT[] = [];
  time = 0;
  crystals: { pos: THREE.Vector3; taken: boolean }[] = [];
  events: SimEvent[] = [];
  private cellMap = new Map<string, PartRT[]>();
  private byId = new Map<number, PartRT>();
  private colliderToMarble = new Map<number, MarbleRT>();

  constructor(parts: PartInstance[], opts: SimOptions = {}) {
    this.world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    this.world.timestep = PHYSICS_DT / SUBSTEPS;
    this.world.numSolverIterations = 6;
    this.world.integrationParameters.maxCcdSubsteps = 2;

    for (const inst of parts) this.addPart(inst);
    for (const rt of this.parts) {
      if (rt.def.initState) rt.state = rt.def.initState(rt.inst, this);
    }
    for (const c of opts.crystals ?? []) {
      this.crystals.push({ pos: new THREE.Vector3(c[0], c[1] * LEVEL_H + 0.25, c[2]), taken: false });
    }
    let id = 0;
    for (const rt of this.parts) {
      if (rt.inst.type !== 'start') continue;
      const t = rt.inst.props.marble;
      const type: MarbleType = isMarbleType(t) ? t : opts.defaultMarble ?? 'glass';
      const spawn = this.toWorld(rt.inst, new THREE.Vector3(-0.24, 0.07 + MARBLE_R + 0.01, 0));
      const dir = this.dirToWorld(rt.inst, new THREE.Vector3(0.6, 0, 0));
      this.spawnMarble(id++, type, spawn, dir);
    }
  }

  private addPart(inst: PartInstance): void {
    const def = getPart(inst.type);
    const pos = partWorldPos(inst);
    const quat = partQuat(inst.rot);
    const spec = def.buildPhysics(inst.props);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(pos.x, pos.y, pos.z).setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w }),
    );
    const tagged = new Map<string, RAPIER.Collider[]>();
    for (const b of spec.colliders) {
      const desc = RAPIER.ColliderDesc.cuboid(b.half[0], b.half[1], b.half[2])
        .setTranslation(b.pos[0], b.pos[1], b.pos[2])
        .setRotation({ x: b.quat[0], y: b.quat[1], z: b.quat[2], w: b.quat[3] })
        .setFriction(b.friction ?? 0.7)
        .setRestitution(b.restitution ?? 0.1);
      // Reibungsfreie Führungswände: Min-Regel, damit die Murmel-Reibung nicht hineingemittelt wird
      if (b.friction === 0) desc.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
      const col = this.world.createCollider(desc, body);
      if (b.tag) {
        const list = tagged.get(b.tag) ?? [];
        list.push(col);
        tagged.set(b.tag, list);
      }
    }
    for (const st of spec.strips ?? []) {
      const desc = RAPIER.ColliderDesc.trimesh(new Float32Array(st.verts), new Uint32Array(st.indices), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES)
        .setFriction(st.friction ?? 0.7)
        .setRestitution(st.restitution ?? 0.1);
      this.world.createCollider(desc, body);
    }
    const rt: PartRT = { inst, def, pos, quat, inv: quat.clone().invert(), zones: spec.zones, tagged, state: {} };
    this.parts.push(rt);
    this.byId.set(inst.id, rt);
    if (spec.zones.length) {
      for (const [x, y, z] of partCells(def, inst)) {
        const k = cellKey(x, y, z);
        const list = this.cellMap.get(k) ?? [];
        list.push(rt);
        this.cellMap.set(k, list);
      }
    }
  }

  private spawnMarble(id: number, type: MarbleType, p: THREE.Vector3, v: THREE.Vector3): void {
    const spec = MARBLES[type];
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y, p.z)
        .setLinvel(v.x, v.y, v.z)
        .setAngvel(new THREE.Vector3(0, 1, 0).cross(v).multiplyScalar(1 / MARBLE_R))
        .setCcdEnabled(true)
        .setLinearDamping(spec.linearDamping)
        .setAngularDamping(spec.angularDamping)
        .setCanSleep(false),
    );
    const col = this.world.createCollider(
      RAPIER.ColliderDesc.ball(MARBLE_R)
        .setDensity(spec.density)
        .setFriction(spec.friction)
        .setRestitution(spec.restitution)
        .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max),
      body,
    );
    const m = new MarbleRT(id, type, body, col);
    m.prevP.copy(p);
    m.curP.copy(p);
    m.lastV.copy(v);
    this.marbles.push(m);
    this.colliderToMarble.set(col.handle, m);
  }

  // ---------- SimApi ----------
  emit(ev: SimEvent): void {
    this.events.push(ev);
  }

  toWorld(part: PartInstance, local: THREE.Vector3): THREE.Vector3 {
    const rt = this.byId.get(part.id);
    const q = rt ? rt.quat : partQuat(part.rot);
    const p = rt ? rt.pos : partWorldPos(part);
    return local.clone().applyQuaternion(q).add(p);
  }

  dirToWorld(part: PartInstance, local: THREE.Vector3): THREE.Vector3 {
    const rt = this.byId.get(part.id);
    return local.clone().applyQuaternion(rt ? rt.quat : partQuat(part.rot));
  }

  partsOfType(type: string): PartInstance[] {
    return this.parts.filter((p) => p.inst.type === type).map((p) => p.inst);
  }

  setTagEnabled(part: PartInstance, tag: string, enabled: boolean): void {
    const rt = this.byId.get(part.id);
    for (const c of rt?.tagged.get(tag) ?? []) c.setEnabled(enabled);
  }

  /** Drall passend zum Rollen ohne Rutschen auf waagrechtem Untergrund: ω = (n × v) / r. */
  private setRolling(m: MarbleRT, v: THREE.Vector3): void {
    const w = new THREE.Vector3(0, 1, 0).cross(v).multiplyScalar(1 / MARBLE_R);
    m.body.setAngvel({ x: w.x, y: w.y, z: w.z }, true);
  }

  teleport(m: MarbleHandle, p: THREE.Vector3, v: THREE.Vector3): void {
    const mr = m as MarbleRT;
    this.setRolling(mr, v);
    mr.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true);
    mr.body.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
    mr.curP.copy(p);
    mr.prevP.copy(p);
    mr.lastV.copy(v);
  }

  markGoal(m: MarbleHandle, part: PartInstance): void {
    const mr = m as MarbleRT;
    if (mr.done || mr.failed) return;
    mr.done = true;
    this.emit({ type: 'goal', marble: mr.id, part: part.id });
  }

  getState(partId: number): Record<string, number> | undefined {
    return this.byId.get(partId)?.state;
  }

  /** Zustand eines Teils während der Simulation ändern (z. B. Weiche per Klick). */
  cyclePart(partId: number): void {
    const rt = this.byId.get(partId);
    if (!rt || !rt.def.cycleProp) return;
    rt.inst.props = rt.def.cycleProp(rt.inst.props);
    if (rt.def.initState) rt.state = rt.def.initState(rt.inst, this);
    this.emit({ type: 'switch', part: partId });
  }

  // ---------- Schritt ----------
  step(): void {
    for (const m of this.marbles) {
      m.prevP.copy(m.curP);
      m.prevQ.copy(m.curQ);
    }
    for (let i = 0; i < SUBSTEPS; i++) this.world.step();
    this.time += PHYSICS_DT;
    for (const m of this.marbles) this.updateMarble(m);
  }

  private updateMarble(m: MarbleRT): void {
    const body = m.body;
    const t = body.translation();
    const r = body.rotation();
    m.curP.set(t.x, t.y, t.z);
    m.curQ.set(r.x, r.y, r.z, r.w);
    for (const k in m.cooldown) {
      m.cooldown[k] -= PHYSICS_DT;
      if (m.cooldown[k] <= 0) delete m.cooldown[k];
    }
    if (m.failed) return;
    const lv = body.linvel();
    const v = tmpV.set(lv.x, lv.y, lv.z);

    if (m.done) {
      // Im Ziel: sanft zur Ruhe bringen
      body.setLinvel({ x: lv.x * 0.9, y: Math.min(lv.y, lv.y * 0.9), z: lv.z * 0.9 }, true);
      const av = body.angvel();
      body.setAngvel({ x: av.x * 0.9, y: av.y * 0.9, z: av.z * 0.9 }, true);
      m.rolling = 0;
      m.lastV.copy(v);
      return;
    }

    // Aufprall-Erkennung über Geschwindigkeitsänderung (ohne Gravitation)
    const dv = tmpV2.copy(v).sub(m.lastV);
    dv.y += GRAVITY * PHYSICS_DT;
    const impact = dv.length();
    if (impact > 1.4) this.emit({ type: 'impact', volume: Math.min(1, (impact - 1.2) / 6), marble: m.id });

    let touching = false;
    this.world.contactPairsWith(m.collider, () => { touching = true; });
    m.rolling = touching ? v.length() : 0;

    this.processZones(m);

    // Kristalle
    for (let i = 0; i < this.crystals.length; i++) {
      const c = this.crystals[i];
      if (!c.taken && c.pos.distanceToSquared(m.curP) < (MARBLE_R + 0.22) ** 2) {
        c.taken = true;
        this.emit({ type: 'crystal', index: i, marble: m.id });
      }
    }

    // Fehlschläge
    if (m.curP.y < -4) {
      m.failed = true;
      this.emit({ type: 'fail', marble: m.id, reason: 'fell' });
    } else if (v.length() < 0.06) {
      m.stuckTime += PHYSICS_DT;
      if (m.stuckTime > 2.5) {
        m.failed = true;
        this.emit({ type: 'fail', marble: m.id, reason: 'stuck' });
      }
    } else {
      m.stuckTime = 0;
    }
    const nv = body.linvel();
    m.lastV.set(nv.x, nv.y, nv.z);
  }

  private processZones(m: MarbleRT): void {
    const p = m.curP;
    const cx = Math.round(p.x);
    const cy = Math.floor(p.y / LEVEL_H);
    const cz = Math.round(p.z);
    const seen = new Set<PartRT>();
    const now = new Set<string>();
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -2; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++) {
          const list = this.cellMap.get(cellKey(cx + dx, cy + dy, cz + dz));
          if (list) for (const rt of list) seen.add(rt);
        }
    for (const rt of seen) {
      if (!rt.def.onZone) continue;
      const local = p.clone().sub(rt.pos).applyQuaternion(rt.inv);
      for (const z of rt.zones) {
        if (
          local.x < z.min[0] || local.x > z.max[0] ||
          local.y < z.min[1] || local.y > z.max[1] ||
          local.z < z.min[2] || local.z > z.max[2]
        ) continue;
        const key = `${rt.inst.id}:${z.id}`;
        now.add(key);
        const lv = m.body.linvel();
        const localVel = new THREE.Vector3(lv.x, lv.y, lv.z).applyQuaternion(rt.inv);
        const ctx: ZoneContext = {
          zone: z.id,
          part: rt.inst,
          entered: !m.inZones.has(key),
          localPos: local.clone(),
          localVel,
          setLocalVel: (nv, roll) => {
            const w = nv.clone().applyQuaternion(rt.quat);
            m.body.setLinvel({ x: w.x, y: w.y, z: w.z }, true);
            if (roll) this.setRolling(m, w);
          },
          setLocalPos: (np) => {
            const w = np.clone().applyQuaternion(rt.quat).add(rt.pos);
            m.body.setTranslation({ x: w.x, y: w.y, z: w.z }, true);
            m.curP.copy(w);
          },
          marble: m,
          dt: PHYSICS_DT,
          sim: this,
          state: rt.state,
        };
        rt.def.onZone(ctx);
        if (m.done) break;
      }
    }
    m.inZones = now;
  }

  get allSettled(): boolean {
    return this.marbles.every((m) => m.done || m.failed);
  }

  get allDone(): boolean {
    return this.marbles.length > 0 && this.marbles.every((m) => m.done);
  }

  takeEvents(): SimEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  dispose(): void {
    this.world.free();
    this.marbles = [];
    this.parts = [];
  }
}
