/**
 * Quelle aller 20 Puzzle-Level inklusive Referenzlösung.
 * `npm run levels` erzeugt daraus src/levels/levelNN.json und prüft jede Lösung in der Physik-Simulation.
 */
import type { LevelSpec } from './levelkit';

export const SPECS: LevelSpec[] = [
  {
    id: 1, name: 'Erster Schubs', hint: 'Gefälle gibt Schwung',
    build: (b) => { b.at(0, 1, 0, 0).start().sol().down().s().fix().goal(); },
    crystals: [{ t: 0.6 }], extra: { straight: 1 },
  },
  {
    id: 2, name: 'Um die Ecke', hint: 'Kurven lenken die Murmel',
    build: (b) => { b.at(0, 1, 0, 0).start().sol().down().turn(3).s().turn(0).fix().goal(); },
    crystals: [{ t: 0.55 }], extra: { straight: 1, curve: 1 },
  },
  {
    id: 3, name: 'Treppab', hint: 'Mehrere Ebenen nach unten',
    build: (b) => { b.at(0, 4, 0, 0).start().sol().down(2).turn(3).down(2).turn(2).s().fix().goal(); },
    crystals: [{ t: 0.35 }, { t: 0.75 }], extra: { slope: 1, straight: 1 },
  },
  {
    id: 4, name: 'Kristallsuche', hint: 'Der kürzeste Weg ist nicht der glänzendste',
    build: (b) => {
      b.at(0, 3, 0, 0).start().sol().down().turn(3).down().turn(0).down().turn(1).s().turn(0).fix().goal();
    },
    crystals: [{ t: 0.3 }, { t: 0.62 }], extra: { straight: 2, curve: 1 },
  },
  {
    id: 5, name: 'Volle Kraft', hint: 'Ohne Gefälle braucht es einen Booster',
    build: (b) => { b.at(0, 0, 0, 0).start().sol().boost().fix().s(6).goal(); },
    crystals: [{ t: 0.8 }], extra: { straight: 1 }, margin: [1, 0],
  },
  {
    id: 6, name: 'Schanze', hint: 'Anlauf nehmen und springen',
    build: (b) => { b.at(0, 2, 0, 0).start().down(2).sol().boost().ramp().fix().skip(2).s(2).goal(); },
    crystals: [{ t: 0.62 }], margin: [1, 0],
  },
  {
    id: 7, name: 'Weichensteller', hint: 'Weiche antippen schaltet sie um',
    build: (b) => { b.at(0, 1, 0, 0).start().down().sw(0, 1).sol().s(2).fix().goal(); },
    crystals: [{ t: 0.82 }], extra: { straight: 1 },
  },
  {
    id: 8, name: 'Wendeltreppe', hint: 'Platz sparen mit der Spirale',
    build: (b) => { b.at(0, 4, 0, 0).start().sol().spiral().fix().goal(); },
    crystals: [{ t: 0.35 }, { t: 0.7 }], extra: { straight: 2 }, margin: [0, 0],
  },
  {
    id: 9, name: 'Überschlag', hint: 'Mit genug Schwung über Kopf',
    build: (b) => { b.at(0, 6, 0, 0).start().down(6).s().sol().loop().fix().goal(); },
    crystals: [{ t: 0.78 }], extra: { straight: 2 }, margin: [1, 1],
  },
  {
    id: 10, name: 'Aufwärts', hint: 'Das Förderband trägt nach oben',
    build: (b) => { b.at(0, 1, 0, 0).start().down().sol().conveyor().s().fix().goal(); },
    crystals: [{ t: 0.55 }], extra: { straight: 1, slope: 1 }, margin: [1, 0],
  },
  {
    id: 11, name: 'Trichterfalle', hint: 'Von oben hinein, unten wieder heraus',
    build: (b) => { b.at(0, 3, 0, 0).start().s().sol().funnel().down().fix().goal(); },
    crystals: [{ t: 0.45 }], extra: { straight: 1 }, margin: [0, 0],
  },
  {
    id: 12, name: 'Hoch hinaus', hint: 'Trampolin und Trichter',
    build: (b) => {
      b.at(0, 2, 0, 0).start().down(2).sol().tramp().fix().skip().at(5, 3, 0, 0).funnel().down().goal();
    },
    crystals: [{ t: 0.3 }], margin: [1, 0],
  },
  {
    id: 13, name: 'Portal', hint: 'Gleiche Farbe = verbunden',
    build: (b) => { b.at(0, 1, 0, 0).start().down().sol().tp(0, [4, 0, 4, 0]).fix().s().goal(); },
    crystals: [{ t: 0.85 }], extra: { straight: 2 },
  },
  {
    id: 14, name: 'Melodie', hint: 'Lass die Klangstäbe spielen',
    build: (b) => { b.at(0, 3, 0, 0).start().sol().down().bell(0).bell(2).down().bell(4).down().fix().goal(); },
    crystals: [{ t: 0.3 }, { t: 0.5 }, { t: 0.75 }], extra: { straight: 1 }, margin: [1, 0],
  },
  {
    id: 15, name: 'Stahlhart', hint: 'Schwere Murmeln brauchen mehr Anschub',
    build: (b) => { b.at(0, 3, 0, 0).start('steel').down(3).sol().boost().loop().fix().goal(); },
    crystals: [{ t: 0.75 }], extra: { straight: 1 },
  },
  {
    id: 16, name: 'Gummiball', hint: 'Gummi springt höher',
    build: (b) => {
      b.at(0, 2, 0, 0).start('rubber').down(2).sol().tramp().fix().skip().at(5, 4, 0, 0).funnel().sol().down(2).fix().goal();
    },
    crystals: [{ t: 0.3 }], extra: { slope: 1 }, margin: [1, 0],
  },
  {
    id: 17, name: 'Holzweg', hint: 'Holz bremst schnell – plane Booster ein',
    build: (b) => { b.at(0, 1, 0, 0).start('wood').down().s(2).sol().boost().fix().s(3).sol().boost().fix().s(3).goal(); },
    crystals: [{ t: 0.5 }, { t: 0.9 }], extra: { straight: 2 }, margin: [1, 0],
  },
  {
    id: 18, name: 'Zwillinge', hint: 'Beide Murmeln müssen ins Ziel',
    build: (b) => {
      b.at(0, 3, 0, 0).start('glass').sol().down(2).turn(3).down().fix().s().goal();
      b.at(0, 3, 4, 0).start('steel').sol().down().s().down(2).fix().goal();
    },
    crystals: [{ t: 0.5, marble: 0 }, { t: 0.5, marble: 1 }], extra: { straight: 1, curve: 1 },
  },
  {
    id: 19, name: 'Großer Fall', hint: 'Spirale, Trichter, Portal',
    build: (b) => {
      b.at(0, 8, 0, 0).start().sol().spiral().s().funnel().down().tp(1, [6, 0, 3, 0]).fix().s().goal();
    },
    crystals: [{ t: 0.25 }, { t: 0.55 }, { t: 0.9 }], extra: { straight: 1, slope: 1 },
  },
  {
    id: 20, name: 'Meisterwerk', hint: 'Alles, was du gelernt hast',
    build: (b) => {
      b.at(0, 9, 0, 0).start().sol().down().bell(0).bell(4).spiral().down().turn(0).boost().loop().s().conveyor().s().tp(2, [1, 2, 6, 2]).down(2).fix().goal();
    },
    crystals: [{ t: 0.2 }, { t: 0.5 }, { t: 0.72 }, { t: 0.92 }], extra: { straight: 2, curve: 1 }, parSlack: 1,
  },
];
