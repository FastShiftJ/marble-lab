import { PHYSICS_DT } from '../physics/Simulation';

/**
 * Hauptschleife: Physik in festen 60-Hz-Schritten (Akkumulator), Rendering so oft wie möglich
 * mit Interpolationsfaktor alpha zwischen den letzten beiden Physikzuständen.
 */
export class Loop {
  private acc = 0;
  private last = 0;
  private running = false;
  private raf = 0;
  /** Simulationsgeschwindigkeit (1 = Echtzeit). */
  timeScale = 1;

  constructor(
    private fixedUpdate: () => void,
    private frame: (dt: number, alpha: number) => void,
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(tick);
      let dt = (now - this.last) / 1000;
      this.last = now;
      // Nach Tab-Wechsel o. ä. keine Spirale des Todes
      if (dt > 0.1) dt = 0.1;
      this.acc += dt * this.timeScale;
      let steps = 0;
      while (this.acc >= PHYSICS_DT && steps < 6) {
        this.fixedUpdate();
        this.acc -= PHYSICS_DT;
        steps++;
      }
      if (steps === 6) this.acc = 0;
      this.frame(dt, this.acc / PHYSICS_DT);
    };
    this.raf = requestAnimationFrame(tick);
  }

  /** Akkumulator leeren (z. B. beim Start der Simulation). */
  reset(): void {
    this.acc = 0;
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
}
