import * as THREE from 'three';
import { AudioEngine } from '../core/Audio';
import { CameraRig } from '../core/CameraRig';
import { Effects } from '../core/Effects';
import { Input } from '../core/Input';
import { Loop } from '../core/Loop';
import { setMarbleTransmission } from '../core/MarbleView';
import { Renderer } from '../core/Renderer';
import { Stage } from '../core/Stage';
import { LEVELS, getLevel } from '../levels';
import { MARBLE_ORDER, MARBLES } from '../physics/marbles';
import { Storage, type Settings } from '../save/Storage';
import { Dialogs } from '../ui/Dialogs';
import { h } from '../ui/dom';
import { createLevelSelect } from '../ui/LevelSelect';
import { createMenu } from '../ui/Menu';
import { MenuDemo } from './MenuDemo';
import { Session, type SessionMode } from './Session';

type Screen = 'menu' | 'levels' | 'game';

/** Oberste Steuerung: Bildschirme, gemeinsame Ressourcen, Einstellungen. */
export class App {
  readonly stage = new Stage();
  readonly rig = new CameraRig();
  readonly renderer: Renderer;
  readonly audio = new AudioEngine();
  readonly effects: Effects;
  readonly loop: Loop;
  readonly dialogs: Dialogs;
  private input: Input;
  private settings: Settings;
  private screen: Screen = 'menu';
  private screenEl: HTMLElement | null = null;
  private session: Session | null = null;
  private demo: MenuDemo | null = null;
  private time = 0;
  private fpsEl: HTMLElement;
  private fpsAcc = { t: 0, n: 0 };

  constructor(stageHost: HTMLElement, private ui: HTMLElement) {
    this.renderer = new Renderer(stageHost, this.stage.scene, this.rig.camera);
    this.stage.initEnvironment(this.renderer.gl);
    this.rig.attach(this.renderer.canvas);
    this.effects = new Effects(this.stage.scene);
    this.dialogs = new Dialogs(ui);
    this.dialogs.onOpenChange = (open) => { this.input.enabled = !open; };
    this.renderer.onTierChange = (_tier, cfg) => {
      this.stage.setShadowMapSize(cfg.shadow);
      setMarbleTransmission(cfg.transmission);
    };
    this.fpsEl = h('div.fps');
    this.ui.append(this.fpsEl);
    this.settings = Storage.settings();
    this.applySettings(this.settings);

    this.input = new Input(this.renderer.canvas, {
      hover: (ndc) => {
        if (this.screen === 'game' && this.session && !this.session.sim) this.session.editor.hover(ndc);
      },
      tap: (ndc) => {
        if (this.screen !== 'game' || !this.session) return;
        if (this.session.sim) this.session.tapDuringSim(ndc);
        else this.session.editor.tap(ndc);
      },
      action: (a, arg) => {
        if (this.dialogs.isOpen) return;
        if (this.screen === 'game' && this.session) this.session.action(a, arg);
        else if (a === 'escape' && this.screen === 'levels') this.showMenu();
      },
    });
    this.rig.controls.addEventListener('change', () => this.session?.editor.refresh());

    this.loop = new Loop(
      () => {
        if (this.session) this.session.fixedUpdate();
        else this.demo?.fixedUpdate();
      },
      (dt, alpha) => this.frame(dt, alpha),
    );
  }

  start(): void {
    this.showMenu();
    this.loop.start();
  }

  private frame(dt: number, alpha: number): void {
    this.time += dt;
    if (this.session) this.session.frame(dt, alpha, this.time);
    else this.demo?.frame(alpha, this.time);
    this.effects.update(dt);
    this.rig.update(dt);
    this.renderer.render(dt);
    if (this.settings.showFps) {
      this.fpsAcc.t += dt;
      this.fpsAcc.n++;
      if (this.fpsAcc.t > 0.5) {
        this.fpsEl.textContent = `${Math.round(this.fpsAcc.n / this.fpsAcc.t)} FPS · ${this.renderer.currentTier}`;
        this.fpsAcc = { t: 0, n: 0 };
      }
    }
  }

  private clearScreen(): void {
    this.dialogs.close();
    this.screenEl?.remove();
    this.screenEl = null;
    if (this.session) {
      this.session.dispose();
      this.session = null;
    }
  }

  private ensureDemo(): void {
    if (this.demo) return;
    this.demo = new MenuDemo(this.stage);
    this.rig.frame(new THREE.Vector3(5.5, 1, 5.5), 11, true);
    this.rig.setAutoRotate(0.35);
  }

  showMenu(): void {
    this.clearScreen();
    this.screen = 'menu';
    this.ensureDemo();
    this.screenEl = createMenu(this.ui, LEVELS.length, {
      puzzle: () => this.showLevels(),
      sandbox: () => this.startGame({ kind: 'sandbox', parts: Storage.autosave() ?? undefined }),
      load: async () => {
        const slot = await this.dialogs.loadSlot();
        if (slot) this.startGame({ kind: 'sandbox', parts: slot.parts, name: slot.name, slotId: slot.id });
      },
      importCode: async () => {
        const res = await this.dialogs.importCode();
        if (res) this.startGame({ kind: 'sandbox', parts: res.parts, name: res.name });
      },
      settings: () => this.openSettings(),
      marbles: () => this.showMarbleInfo(),
    });
  }

  showLevels(): void {
    this.clearScreen();
    this.screen = 'levels';
    this.ensureDemo();
    this.screenEl = createLevelSelect(this.ui, LEVELS, (id) => this.startLevel(id), () => this.showMenu());
  }

  startLevel(id: number): void {
    const level = getLevel(id);
    if (level) this.startGame({ kind: 'puzzle', level });
  }

  private startGame(mode: SessionMode): void {
    this.clearScreen();
    if (this.demo) {
      this.demo.dispose();
      this.demo = null;
    }
    this.rig.setAutoRotate(0);
    this.screen = 'game';
    this.session = new Session({
      stage: this.stage,
      rig: this.rig,
      audio: this.audio,
      effects: this.effects,
      loop: this.loop,
      ui: this.ui,
      dialogs: this.dialogs,
      exit: () => (mode.kind === 'puzzle' ? this.showLevels() : this.showMenu()),
      openSettings: () => this.openSettings(),
      startLevel: (lid) => this.startLevel(lid),
      hasLevel: (lid) => !!getLevel(lid),
      follow: () => this.settings.follow,
      setFollow: (on) => {
        this.settings.follow = on;
        Storage.saveSettings(this.settings);
      },
    }, mode);
  }

  private showMarbleInfo(): void {
    const list = h('div.marble-pick');
    for (const t of MARBLE_ORDER) {
      const m = MARBLES[t];
      list.append(h('button', {}, h('div.marble-dot', { style: `background:${m.color}` }), m.name, h('small', {}, m.description)));
    }
    void this.dialogs.confirm('Murmeln', 'Im Sandbox-Modus wählst du den Typ am Start-Teil: auswählen und „Umschalten“ (T).', 'Zur Sandbox').then((ok) => {
      if (ok) this.startGame({ kind: 'sandbox', parts: Storage.autosave() ?? undefined });
    });
    // Liste unter den Text einfügen
    const modal = this.ui.querySelector('.modal p');
    modal?.after(list);
  }

  openSettings(): void {
    this.dialogs.settings(this.settings, (s) => {
      this.settings = s;
      Storage.saveSettings(s);
      this.applySettings(s);
    }, {
      onResetProgress: () => {
        Storage.resetProgress();
        if (this.screen === 'menu') this.showMenu();
        if (this.screen === 'levels') this.showLevels();
      },
    });
  }

  private applySettings(s: Settings): void {
    this.audio.setVolume(s.volume);
    this.renderer.bloomEnabled = s.bloom;
    this.renderer.setQuality(s.quality);
    this.renderer.gl.shadowMap.enabled = s.shadows;
    this.stage.sun.castShadow = s.shadows;
    this.stage.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (m) (Array.isArray(m) ? m : [m]).forEach((mm) => (mm.needsUpdate = true));
    });
    this.fpsEl.style.display = s.showFps ? '' : 'none';
    this.session?.hud.setFollow(s.follow);
  }
}
