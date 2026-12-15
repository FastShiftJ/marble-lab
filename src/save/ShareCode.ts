import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import { getPart, hasPart } from '../parts/registry';
import type { PartInstance, PartProps, Rot } from '../parts/types';

/** Feste Typ-Codes – nur anhängen, nie umsortieren (Abwärtskompatibilität geteilter Codes). */
const TYPE_CODES = [
  'start', 'straight', 'curve', 'slope', 'goal', 'ramp', 'loop', 'spiral', 'funnel', 'switch',
  'conveyor', 'trampoline', 'booster', 'teleporter', 'bell',
];

const PREFIX = 'ML1.';
const MAX_PARTS = 4000;

type Compact = [number, number, number, number, number] | [number, number, number, number, number, PartProps];

function toB64Url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64Url(str: string): Uint8Array {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function diffProps(type: string, props: PartProps): PartProps | null {
  const def = getPart(type).defaultProps ?? {};
  const out: PartProps = {};
  let any = false;
  for (const [k, v] of Object.entries(props)) {
    if (def[k] !== v) {
      out[k] = v;
      any = true;
    }
  }
  return any ? out : null;
}

/** Bahn → teilbarer Code (kompaktes JSON, deflate, Base64url). */
export function encodeTrack(name: string, parts: PartInstance[]): string {
  const p: Compact[] = parts.map((q) => {
    const props = diffProps(q.type, q.props);
    const base: [number, number, number, number, number] = [TYPE_CODES.indexOf(q.type), q.x, q.y, q.z, q.rot];
    return props ? [...base, props] : base;
  });
  const json = JSON.stringify({ v: 1, n: name.slice(0, 60), p });
  return PREFIX + toB64Url(deflateSync(strToU8(json), { level: 9 }));
}

function cleanProps(raw: unknown): PartProps {
  const out: PartProps = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^[a-z]{1,16}$/i.test(k)) continue;
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'string' && v.length <= 24) out[k] = v;
  }
  return out;
}

const int = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** Code → Bahn. Wirft einen Fehler mit verständlicher Meldung, wenn der Code ungültig ist. */
export function decodeTrack(code: string): { name: string; parts: PartInstance[] } {
  const trimmed = code.trim().replace(/\s+/g, '');
  if (!trimmed.startsWith(PREFIX)) throw new Error('Das ist kein Marble-Lab-Code.');
  let data: unknown;
  try {
    data = JSON.parse(strFromU8(inflateSync(fromB64Url(trimmed.slice(PREFIX.length)))));
  } catch {
    throw new Error('Der Code ist beschädigt oder unvollständig.');
  }
  const d = data as { v?: number; n?: unknown; p?: unknown };
  if (d.v !== 1 || !Array.isArray(d.p)) throw new Error('Unbekanntes Code-Format.');
  if (d.p.length > MAX_PARTS) throw new Error('Die Bahn ist zu groß.');
  const parts: PartInstance[] = [];
  let id = 1;
  for (const raw of d.p as unknown[]) {
    if (!Array.isArray(raw)) continue;
    const [t, x, y, z, r, props] = raw;
    if (!int(t, 0, TYPE_CODES.length - 1) || !int(x, 0, 63) || !int(y, 0, 63) || !int(z, 0, 63) || !int(r, 0, 3)) continue;
    const type = TYPE_CODES[t as number];
    if (!hasPart(type)) continue;
    parts.push({
      id: id++, type, x: x as number, y: y as number, z: z as number, rot: r as Rot,
      props: { ...(getPart(type).defaultProps ?? {}), ...cleanProps(props) },
    });
  }
  const name = typeof d.n === 'string' && d.n.trim() ? d.n.trim().slice(0, 60) : 'Importierte Bahn';
  return { name, parts };
}
