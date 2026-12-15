import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LEVEL_H } from '../parts/types';

export interface GridSize { w: number; d: number; h: number }

function gridTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d3d6dc';
  g.fillRect(0, 0, s, s);
  g.strokeStyle = 'rgba(30,35,50,0.13)';
  g.lineWidth = 2;
  g.strokeRect(1, 1, s - 2, s - 2);
  g.fillStyle = 'rgba(30,35,50,0.12)';
  g.beginPath();
  g.arc(s / 2, s / 2, 2.5, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * Helles Labor/Studio: Hintergrundverlauf, Bodenplatte mit Raster, Licht mit weichen Schatten, Environment-Map.
 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly sun: THREE.DirectionalLight;
  readonly root = new THREE.Group();
  private slab: THREE.Mesh;
  private slabTex: THREE.CanvasTexture;
  private levelGrid: THREE.LineSegments | null = null;
  private levelPlate: THREE.Mesh;
  grid: GridSize = { w: 16, d: 16, h: 14 };

  constructor() {
    const scene = this.scene;
    scene.background = new THREE.Color(0xc4c8d0);
    scene.fog = new THREE.Fog(0xc4c8d0, 35, 80);

    // Hintergrund-Kuppel mit sanftem Verlauf
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(80, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { top: { value: new THREE.Color(0xdfe2e8) }, bottom: { value: new THREE.Color(0xa9aeb8) } },
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(normalize(vP).y*1.6+0.35,0.0,1.0); gl_FragColor = vec4(mix(bottom, top, h), 1.0); }',
      }),
    );
    sky.renderOrder = -1;
    scene.add(sky);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x9da2ad, 0.55));
    this.sun = new THREE.DirectionalLight(0xfff4e8, 1.45);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.radius = 4;
    scene.add(this.sun, this.sun.target);
    const fill = new THREE.DirectionalLight(0xdfe8ff, 0.3);
    fill.position.set(-10, 6, -8);
    scene.add(fill);

    // Großer Studioboden
    const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: 0xb4b8c1, roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.36;
    floor.receiveShadow = true;
    scene.add(floor);

    // Bauplatte
    this.slabTex = gridTexture();
    this.slab = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.3, 1),
      [
        new THREE.MeshStandardMaterial({ color: 0xaeb2bb, roughness: 0.7 }),
        new THREE.MeshStandardMaterial({ color: 0xaeb2bb, roughness: 0.7 }),
        new THREE.MeshStandardMaterial({ map: this.slabTex, roughness: 0.85 }),
        new THREE.MeshStandardMaterial({ color: 0xaeb2bb, roughness: 0.7 }),
        new THREE.MeshStandardMaterial({ color: 0xaeb2bb, roughness: 0.7 }),
        new THREE.MeshStandardMaterial({ color: 0xaeb2bb, roughness: 0.7 }),
      ],
    );
    this.slab.receiveShadow = true;
    scene.add(this.slab);

    this.levelPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.levelPlate.rotation.x = -Math.PI / 2;
    scene.add(this.levelPlate);

    scene.add(this.root);
    this.setGrid(this.grid);
  }

  /** Environment-Map (für Spiegelungen auf Stahl/Glas) aus einer prozeduralen Studio-Szene. */
  initEnvironment(renderer: THREE.WebGLRenderer): void {
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    pmrem.dispose();
  }

  /** Zentrum der Bauplatte in Weltkoordinaten. */
  get center(): THREE.Vector3 {
    return new THREE.Vector3((this.grid.w - 1) / 2, 0, (this.grid.d - 1) / 2);
  }

  setGrid(g: GridSize): void {
    this.grid = g;
    const c = this.center;
    this.slab.scale.set(g.w + 0.4, 1, g.d + 0.4);
    this.slab.position.set(c.x, -0.065 - 0.15, c.z);
    this.slabTex.repeat.set(g.w + 0.4, g.d + 0.4);
    this.slabTex.offset.set(-0.2 + 0.5, -0.2 + 0.5);
    this.levelPlate.scale.set(g.w, g.d, 1);
    const span = Math.max(g.w, g.d);
    const sc = this.sun.shadow.camera;
    const ext = span * 0.75 + 3;
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext;
    sc.near = 1; sc.far = 80;
    sc.updateProjectionMatrix();
    this.sun.position.set(c.x + 9, 22, c.z + 6);
    this.sun.target.position.copy(c);

    if (this.levelGrid) {
      this.scene.remove(this.levelGrid);
      this.levelGrid.geometry.dispose();
    }
    const pts: number[] = [];
    for (let x = 0; x <= g.w; x++) pts.push(x - 0.5, 0, -0.5, x - 0.5, 0, g.d - 0.5);
    for (let z = 0; z <= g.d; z++) pts.push(-0.5, 0, z - 0.5, g.w - 0.5, 0, z - 0.5);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.levelGrid = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.35, depthWrite: false }));
    this.scene.add(this.levelGrid);
    this.setLevel(0);
  }

  setLevel(level: number): void {
    const y = level * LEVEL_H + 0.002;
    if (this.levelGrid) {
      this.levelGrid.position.y = y;
      this.levelGrid.visible = level > 0;
    }
    const c = this.center;
    this.levelPlate.position.set(c.x, y, c.z);
    this.levelPlate.visible = level > 0;
  }

  setBuildHelpersVisible(v: boolean): void {
    if (this.levelGrid) this.levelGrid.visible = v && this.levelGrid.position.y > 0.01;
    this.levelPlate.visible = v && this.levelPlate.position.y > 0.01;
  }

  setShadowMapSize(size: number): void {
    this.sun.shadow.mapSize.set(size, size);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
  }
}
