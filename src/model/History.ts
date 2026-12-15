import type { Track } from './Track';

/** Rückgängig/Wiederholen über Snapshots des Bahnmodells. */
export class History {
  private undoStack: string[] = [];
  private redoStack: string[] = [];
  onChange: (() => void) | null = null;

  constructor(private track: Track, private limit = 200) {}

  /** Vor jeder Änderung aufrufen. */
  record(): void {
    this.undoStack.push(this.track.snapshot());
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack.length = 0;
    this.onChange?.();
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  undo(): boolean {
    const s = this.undoStack.pop();
    if (s === undefined) return false;
    this.redoStack.push(this.track.snapshot());
    this.track.restore(s);
    this.onChange?.();
    return true;
  }

  redo(): boolean {
    const s = this.redoStack.pop();
    if (s === undefined) return false;
    this.undoStack.push(this.track.snapshot());
    this.track.restore(s);
    this.onChange?.();
    return true;
  }

  clear(): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    this.onChange?.();
  }
}
