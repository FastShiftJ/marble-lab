import * as THREE from 'three';
import type { Materials } from './materials';
import { TRACK_H, TRACK_T, TRACK_W, type BoxSpec, type Quat, type StripSpec, type Vec3 } from './types';

export interface Frame {
  p: THREE.Vector3;
  t: THREE.Vector3;
  up: THREE.Vector3;
  side: THREE.Vector3;
}

export interface TrackOpts {
  /** Wand auf der −side-Seite. */
  wallNeg?: boolean;
  /** Wand auf der +side-Seite. */
  wallPos?: boolean;
  width?: number;
  wallH?: number;
  friction?: number;
  restitution?: number;
  /** Materialindex des Bodens (1 = floor, 2 = Spezialmaterial). */
  floorMat?: number;
}

const UP = new THREE.Vector3(0, 1, 0);

/** Berechnet orthonormale Frames entlang eines Pfades. */
export function makeFrames(points: THREE.Vector3[], ups?: THREE.Vector3[]): Frame[] {
  const n = points.length;
  const frames: Frame[] = [];
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(n - 1, i + 1)];
    const t = b.clone().sub(a).normalize();
    const upHint = ups ? ups[i] : UP;
    const side = new THREE.Vector3().crossVectors(t, upHint).normalize();
    const up = new THREE.Vector3().crossVectors(side, t).normalize();
    frames.push({ p: points[i].clone(), t, up, side });
  }
  return frames;
}

/** Abtasten einer Parameterkurve t∈[0,1]. */
export function samplePath(n: number, fn: (t: number) => THREE.Vector3): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) pts.push(fn(i / n));
  return pts;
}

export function line(a: Vec3, b: Vec3, n = 1): THREE.Vector3[] {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  return samplePath(n, (t) => va.clone().lerp(vb, t));
}

interface ProfileEdge { a: [number, number]; b: [number, number]; mat: number }

function profile(opts: TrackOpts): { pts: [number, number][]; edges: ProfileEdge[] } {
  const w = (opts.width ?? TRACK_W) / 2;
  const h = opts.wallH ?? TRACK_H;
  const T = TRACK_T;
  const neg = opts.wallNeg !== false;
  const pos = opts.wallPos !== false;
  const floorMat = opts.floorMat ?? 1;
  // Gegen den Uhrzeigersinn in (s, u)
  const pts: [number, number][] = [];
  const mats: number[] = [];
  pts.push([-w - T, -T]); mats.push(0);
  pts.push([w + T, -T]); mats.push(0);
  if (pos) {
    pts.push([w + T, h]); mats.push(0);
    pts.push([w, h]); mats.push(0);
    pts.push([w, 0]); mats.push(floorMat);
  } else {
    pts.push([w + T, 0]); mats.push(floorMat);
  }
  if (neg) {
    pts.push([-w, 0]); mats.push(0);
    pts.push([-w, h]); mats.push(0);
    pts.push([-w - T, h]); mats.push(0);
  } else {
    pts.push([-w - T, 0]); mats.push(0);
  }
  const edges: ProfileEdge[] = pts.map((a, i) => ({ a, b: pts[(i + 1) % pts.length], mat: mats[i] }));
  return { pts, edges };
}

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();

function at(f: Frame, s: number, u: number, out = new THREE.Vector3()): THREE.Vector3 {
  return out.copy(f.p).addScaledVector(f.side, s).addScaledVector(f.up, u);
}

/** Erzeugt das sichtbare U-Profil entlang der Frames (mit Material-Gruppen und Endkappen). */
export function trackGeometry(frames: Frame[], opts: TrackOpts = {}): THREE.BufferGeometry {
  const { pts, edges } = profile(opts);
  const positions: number[] = [];
  const uvs: number[] = [];
  const byMat = new Map<number, number[]>();
  const n = frames.length;
  const dist: number[] = [0];
  for (let i = 1; i < n; i++) dist.push(dist[i - 1] + frames[i].p.distanceTo(frames[i - 1].p));

  let perim = 0;
  for (const e of edges) {
    const base = positions.length / 3;
    const elen = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
    for (let i = 0; i < n; i++) {
      at(frames[i], e.a[0], e.a[1], tmpA);
      at(frames[i], e.b[0], e.b[1], tmpB);
      positions.push(tmpA.x, tmpA.y, tmpA.z, tmpB.x, tmpB.y, tmpB.z);
      uvs.push(dist[i] * 2, perim * 4, dist[i] * 2, (perim + elen) * 4);
    }
    perim += elen;
    // Wicklung prüfen
    const f0 = frames[0];
    const ds = e.b[0] - e.a[0];
    const du = e.b[1] - e.a[1];
    const expected = new THREE.Vector3().addScaledVector(f0.side, du).addScaledVector(f0.up, -ds);
    const p0 = at(frames[0], e.a[0], e.a[1]);
    const p1 = at(frames[0], e.b[0], e.b[1]);
    const p3 = at(frames[1], e.a[0], e.a[1]);
    const nrm = tmpC.subVectors(p1, p0).cross(new THREE.Vector3().subVectors(p3, p0));
    const flip = nrm.dot(expected) < 0;
    const list = byMat.get(e.mat) ?? [];
    byMat.set(e.mat, list);
    for (let i = 0; i < n - 1; i++) {
      const v0 = base + 2 * i;
      const v1 = v0 + 1;
      const v3 = base + 2 * (i + 1);
      const v2 = v3 + 1;
      if (flip) list.push(v0, v3, v1, v1, v3, v2);
      else list.push(v0, v1, v3, v1, v2, v3);
    }
  }

  // Endkappen
  const contour = pts.map(([s, u]) => new THREE.Vector2(s, u));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  const caps = byMat.get(0) ?? [];
  byMat.set(0, caps);
  for (const [fi, dir] of [[0, -1], [n - 1, 1]] as const) {
    const f = frames[fi];
    const base = positions.length / 3;
    for (const [s, u] of pts) {
      at(f, s, u, tmpA);
      positions.push(tmpA.x, tmpA.y, tmpA.z);
      uvs.push(s, u);
    }
    const tri = tris[0];
    const a = at(f, ...pts[tri[0]]);
    const b = at(f, ...pts[tri[1]]);
    const c = at(f, ...pts[tri[2]]);
    const nrm = b.clone().sub(a).cross(c.clone().sub(a));
    const flip = nrm.dot(f.t) * dir < 0;
    for (const t of tris) {
      if (flip) caps.push(base + t[0], base + t[2], base + t[1]);
      else caps.push(base + t[0], base + t[1], base + t[2]);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const index: number[] = [];
  for (const mat of [...byMat.keys()].sort()) {
    const list = byMat.get(mat)!;
    geo.addGroup(index.length, list.length, mat);
    index.push(...list);
  }
  geo.setIndex(index);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

const basis = new THREE.Matrix4();
const q = new THREE.Quaternion();

export function quatFromBasis(t: THREE.Vector3, up: THREE.Vector3, side: THREE.Vector3): Quat {
  basis.makeBasis(t, up, side);
  q.setFromRotationMatrix(basis);
  return [q.x, q.y, q.z, q.w];
}

/** Tiefe, um die die Boden-Boxen unter dem Kollisionsstreifen liegen (nur Sicherheitsnetz). */
const NET_DROP = 0.02;

/** Boden-Kollisionsstreifen: zwei Dreiecke pro Segment, Oberkante exakt auf der Bahnoberfläche. */
export function trackStrip(frames: Frame[], opts: TrackOpts = {}): StripSpec {
  const w = (opts.width ?? TRACK_W) / 2 + TRACK_T;
  const verts: number[] = [];
  const indices: number[] = [];
  for (const f of frames) {
    at(f, -w, 0, tmpA);
    at(f, w, 0, tmpB);
    verts.push(tmpA.x, tmpA.y, tmpA.z, tmpB.x, tmpB.y, tmpB.z);
  }
  for (let i = 0; i < frames.length - 1; i++) {
    const a = 2 * i;
    // Dreiecke so gewickelt, dass die Normale entlang "up" zeigt
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  // Wicklung prüfen und ggf. umdrehen
  const v = (k: number) => new THREE.Vector3(verts[k * 3], verts[k * 3 + 1], verts[k * 3 + 2]);
  const n = v(indices[1]).sub(v(indices[0])).cross(v(indices[2]).sub(v(indices[0])));
  if (n.dot(frames[0].up) < 0) {
    for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  }
  return { verts, indices, friction: opts.friction, restitution: opts.restitution };
}

/** Komplette Physik einer Rinne: Streifen + Box-Wände + tiefer liegende Boden-Boxen. */
export function trackPhysics(frames: Frame[], opts: TrackOpts = {}): { colliders: BoxSpec[]; strips: StripSpec[] } {
  return { colliders: trackColliders(frames, opts, frames.length > 2 ? NET_DROP : 0), strips: frames.length > 2 ? [trackStrip(frames, opts)] : [] };
}

/** Box-Collider-Kette (Boden + Wände) entlang der Frames. */
export function trackColliders(frames: Frame[], opts: TrackOpts = {}, floorDrop = 0): BoxSpec[] {
  const w = (opts.width ?? TRACK_W) / 2;
  const h = opts.wallH ?? TRACK_H;
  const T = TRACK_T;
  const out: BoxSpec[] = [];
  const friction = opts.friction;
  const restitution = opts.restitution;
  for (let i = 0; i < frames.length - 1; i++) {
    const f0 = frames[i];
    const f1 = frames[i + 1];
    const t = new THREE.Vector3().subVectors(f1.p, f0.p).normalize();
    const upHint = new THREE.Vector3().addVectors(f0.up, f1.up).normalize();
    const side = new THREE.Vector3().crossVectors(t, upHint).normalize();
    const up = new THREE.Vector3().crossVectors(side, t).normalize();
    const quat = quatFromBasis(t, up, side);

    // Boden: Länge = längste Kante (Außenseite einer Kurve), damit keine Lücken entstehen
    let len = 0;
    for (const s of [-(w + T), w + T]) {
      len = Math.max(len, at(f0, s, 0, tmpA).distanceTo(at(f1, s, 0, tmpB)));
    }
    const mid = new THREE.Vector3().addVectors(f0.p, f1.p).multiplyScalar(0.5).addScaledVector(up, -T / 2 - floorDrop);
    out.push({ pos: mid.toArray() as Vec3, half: [len / 2 + 0.012, T / 2, w + T], quat, friction, restitution });

    for (const sgn of [-1, 1]) {
      if (sgn < 0 && opts.wallNeg === false) continue;
      if (sgn > 0 && opts.wallPos === false) continue;
      const s = sgn * (w + T / 2);
      const u = (h - T) / 2;
      const a = at(f0, s, u, new THREE.Vector3());
      const b = at(f1, s, u, new THREE.Vector3());
      const c = a.clone().add(b).multiplyScalar(0.5);
      const l = a.distanceTo(b);
      out.push({ pos: c.toArray() as Vec3, half: [l / 2 + 0.006, (h + T) / 2, T / 2], quat, friction: 0, restitution: 0.2 });
    }
  }
  return out;
}

export function trackMesh(frames: Frame[], opts: TrackOpts, mats: Materials, special?: THREE.Material): THREE.Mesh {
  const geo = trackGeometry(frames, opts);
  const mesh = new THREE.Mesh(geo, [mats.rail, mats.floor, special ?? mats.floor]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Hilfsfunktion: achsen-ausgerichtete Box als Collider. */
export function box(pos: Vec3, half: Vec3, extra: Partial<BoxSpec> = {}): BoxSpec {
  return { pos, half, quat: [0, 0, 0, 1], ...extra };
}

/** Box mit Rotation um eine Achse. */
export function rotBox(pos: Vec3, half: Vec3, axis: Vec3, angle: number, extra: Partial<BoxSpec> = {}): BoxSpec {
  const qq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis).normalize(), angle);
  return { pos, half, quat: [qq.x, qq.y, qq.z, qq.w], ...extra };
}

/** Sichtbare Box (für Wände/Deckel), die genau einer BoxSpec entspricht. */
export function boxMesh(spec: BoxSpec, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(spec.half[0] * 2, spec.half[1] * 2, spec.half[2] * 2), mat);
  m.position.set(...spec.pos);
  m.quaternion.set(...spec.quat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
