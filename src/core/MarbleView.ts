import * as THREE from 'three';
import { MARBLE_R } from '../parts/types';
import type { MarbleType } from '../physics/marbles';

const sphereGeo = new THREE.SphereGeometry(MARBLE_R, 40, 28);
const cache = new Map<string, THREE.Material>();
let transmission = true;

function canvasTex(draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, w = 256, h = 128): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function material(type: MarbleType): THREE.Material {
  const key = `${type}:${transmission}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let m: THREE.Material;
  switch (type) {
    case 'glass':
      m = transmission
        ? new THREE.MeshPhysicalMaterial({
            color: 0xffffff, transmission: 1, ior: 1.5, thickness: 0.28, roughness: 0.03,
            attenuationColor: new THREE.Color(0x6fd0ff), attenuationDistance: 0.6, specularIntensity: 1, envMapIntensity: 1.2,
          })
        : new THREE.MeshPhysicalMaterial({
            color: 0x9fdcff, transparent: true, opacity: 0.55, roughness: 0.03, clearcoat: 1, envMapIntensity: 1.6,
          });
      break;
    case 'steel':
      m = new THREE.MeshStandardMaterial({ color: 0xe6e9ef, metalness: 1, roughness: 0.07, envMapIntensity: 1.4 });
      break;
    case 'rubber':
      m = new THREE.MeshStandardMaterial({
        roughness: 0.62,
        map: canvasTex((g, w, h) => {
          g.fillStyle = '#ff4f58';
          g.fillRect(0, 0, w, h);
          g.fillStyle = '#ffd24a';
          g.fillRect(0, h * 0.42, w, h * 0.16);
          g.fillStyle = '#2b2c31';
          for (let i = 0; i < 6; i++) g.fillRect((i * w) / 6, 0, 6, h);
        }),
      });
      break;
    case 'wood':
      m = new THREE.MeshStandardMaterial({
        roughness: 0.7,
        map: canvasTex((g, w, h) => {
          g.fillStyle = '#c99a62';
          g.fillRect(0, 0, w, h);
          for (let i = 0; i < 26; i++) {
            g.strokeStyle = `rgba(110,70,35,${0.15 + Math.random() * 0.25})`;
            g.lineWidth = 1 + Math.random() * 3;
            g.beginPath();
            const y0 = Math.random() * h;
            g.moveTo(0, y0);
            for (let x = 0; x <= w; x += 16) g.lineTo(x, y0 + Math.sin(x * 0.05 + i) * 6);
            g.stroke();
          }
        }),
      });
      break;
  }
  cache.set(key, m);
  return m;
}

const swirlMat = new THREE.MeshStandardMaterial({ color: 0xff7a1a, emissive: 0xff7a1a, emissiveIntensity: 0.6, roughness: 0.3, side: THREE.DoubleSide });

/** Erstellt das Murmel-Mesh. Glas bekommt einen "Katzenauge"-Kern, damit man die Rotation sieht. */
export function createMarbleMesh(type: MarbleType): THREE.Object3D {
  const g = new THREE.Group();
  const s = new THREE.Mesh(sphereGeo, material(type));
  s.castShadow = true;
  s.receiveShadow = type !== 'glass';
  g.add(s);
  if (type === 'glass') {
    for (let i = 0; i < 3; i++) {
      const vane = new THREE.Mesh(new THREE.PlaneGeometry(MARBLE_R * 1.3, MARBLE_R * 0.5, 6, 1), swirlMat);
      const pos = vane.geometry.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < pos.count; k++) {
        const x = pos.getX(k);
        pos.setY(k, pos.getY(k) * (1 - Math.abs(x) / (MARBLE_R * 0.7)));
        pos.setZ(k, Math.sin(x * 18) * 0.012);
      }
      vane.rotation.y = (i * Math.PI) / 3;
      g.add(vane);
    }
  }
  return g;
}

export function setMarbleTransmission(on: boolean): void {
  transmission = on;
}
