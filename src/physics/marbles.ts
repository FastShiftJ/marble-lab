export type MarbleType = 'glass' | 'steel' | 'rubber' | 'wood';

export interface MarbleSpec {
  type: MarbleType;
  name: string;
  description: string;
  density: number;
  friction: number;
  restitution: number;
  linearDamping: number;
  angularDamping: number;
  /** Faktor auf Booster-/Förderband-Wirkung. */
  boost: number;
  /** Faktor auf Trampolin-Abstoß. */
  bounce: number;
  color: string;
}

export const MARBLES: Record<MarbleType, MarbleSpec> = {
  glass: {
    type: 'glass', name: 'Glas', description: 'Ausgewogen – die klassische Murmel.',
    density: 2.5, friction: 0.7, restitution: 0.3, linearDamping: 0.02, angularDamping: 0.25,
    boost: 1, bounce: 1, color: '#7fd6ff',
  },
  steel: {
    type: 'steel', name: 'Stahl', description: 'Schwer, viel Schwung, springt kaum.',
    density: 7.8, friction: 0.55, restitution: 0.12, linearDamping: 0.005, angularDamping: 0.08,
    boost: 0.85, bounce: 0.8, color: '#c8ccd4',
  },
  rubber: {
    type: 'rubber', name: 'Gummi', description: 'Hüpft wild – Trampoline lieben sie.',
    density: 1.2, friction: 1.0, restitution: 0.82, linearDamping: 0.03, angularDamping: 0.35,
    boost: 1, bounce: 1.25, color: '#ff5a5f',
  },
  wood: {
    type: 'wood', name: 'Holz', description: 'Leicht, bremst schnell, fliegt weit.',
    density: 0.7, friction: 0.8, restitution: 0.35, linearDamping: 0.18, angularDamping: 0.5,
    boost: 1.25, bounce: 1.12, color: '#c99a62',
  },
};

export const MARBLE_ORDER: MarbleType[] = ['glass', 'steel', 'rubber', 'wood'];

export function isMarbleType(v: unknown): v is MarbleType {
  return typeof v === 'string' && v in MARBLES;
}
