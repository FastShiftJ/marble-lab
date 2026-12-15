import * as THREE from 'three';

export interface Materials {
  rail: THREE.MeshPhysicalMaterial;
  floor: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  pillar: THREE.MeshStandardMaterial;
  acrylic: THREE.MeshPhysicalMaterial;
  glowOrange: THREE.MeshStandardMaterial;
  belt: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  ghostOk: THREE.MeshBasicMaterial;
  ghostBad: THREE.MeshBasicMaterial;
  glow(color: THREE.ColorRepresentation, intensity?: number): THREE.MeshStandardMaterial;
  tinted(color: THREE.ColorRepresentation): THREE.MeshStandardMaterial;
}

export const ACCENT = 0xff7a1a;

let cached: Materials | null = null;

function beltTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2a2b30';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#3d3f46';
  for (let i = 0; i < 4; i++) g.fillRect(i * 16, 0, 6, 64);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function getMaterials(): Materials {
  if (cached) return cached;
  const glowCache = new Map<string, THREE.MeshStandardMaterial>();
  const tintCache = new Map<string, THREE.MeshStandardMaterial>();
  cached = {
    rail: new THREE.MeshPhysicalMaterial({ color: 0xeceef2, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    floor: new THREE.MeshStandardMaterial({ color: 0xd9dbe1, roughness: 0.55 }),
    accent: new THREE.MeshStandardMaterial({ color: ACCENT, roughness: 0.4 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2b2c31, roughness: 0.5 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xc9ccd3, roughness: 0.18, metalness: 1 }),
    pillar: new THREE.MeshStandardMaterial({ color: 0xb9bcc4, roughness: 0.35, metalness: 0.6 }),
    acrylic: new THREE.MeshPhysicalMaterial({
      color: 0xdfe8ff, roughness: 0.05, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide,
    }),
    glowOrange: new THREE.MeshStandardMaterial({ color: ACCENT, emissive: ACCENT, emissiveIntensity: 7, roughness: 0.4 }),
    belt: new THREE.MeshStandardMaterial({ map: beltTexture(), roughness: 0.8 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x24252a, roughness: 0.9 }),
    ghostOk: new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.45, depthWrite: false }),
    ghostBad: new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.45, depthWrite: false }),
    glow(color, intensity = 7) {
      const key = `${new THREE.Color(color).getHexString()}:${intensity}`;
      let m = glowCache.get(key);
      if (!m) {
        m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.4 });
        glowCache.set(key, m);
      }
      return m;
    },
    tinted(color) {
      const key = new THREE.Color(color).getHexString();
      let m = tintCache.get(key);
      if (!m) {
        m = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.1 });
        tintCache.set(key, m);
      }
      return m;
    },
  };
  return cached;
}
