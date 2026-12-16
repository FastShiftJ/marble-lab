# Marble Lab

3D-Kugelbahn-Physik-Sandbox von **Fast-Shift_J Studios**. Läuft komplett im Browser, ohne Server und ohne Accounts.

- **Puzzle-Modus:** 20 Level mit begrenzten Bauteilen und bis zu 3 Sternen (Ziel erreicht, Teile-Limit eingehalten, alle Kristalle gesammelt)
- **Sandbox:** freies Bauen ohne Limits, Speicherplätze, Autosave und Teilen als Bahn-Code

Technik: Vite, TypeScript, Three.js, Rapier (`@dimforge/rapier3d-compat`), fflate. Architektur siehe [ARCHITECTURE.md](ARCHITECTURE.md).

## Entwicklung

```bash
npm install
```

```bash
npm run dev
```

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Dev-Server mit Hot Reload |
| `npm run build` | Typprüfung und statischer Build nach `dist/` |
| `npm run preview` | Den Build lokal ansehen |
| `npm run typecheck` | Nur die TypeScript-Prüfung |
| `npm run levels` | Level aus `scripts/levels.ts` erzeugen und mit der echten Physik prüfen |
| `npm run verify-levels` | Prüfen, ob alle Level lösbar sind und die JSON-Dateien zur Quelle passen |

## Deployment auf Cloudflare

Das Spiel ist rein statisch. Beide Wege funktionieren:

**Workers (neuer Standard im Dashboard: Workers & Pages → Create → Import a repository):**

- **Project name:** `marble-lab` (muss zu `name` in `wrangler.jsonc` passen)
- **Build command** (unter *Advanced settings*): `npm run build`
- **Deploy command:** `npx wrangler deploy`
- `wrangler.jsonc` liefert den Ordner `dist/` als statische Assets aus.

**Pages:**

1. Repository verbinden (oder `dist/` per Direct Upload hochladen)
2. **Build command:** `npm run build`
3. **Build output directory:** `dist`
4. Optional die Umgebungsvariable `NODE_VERSION` auf `22` setzen

`public/_headers` landet in `dist/` und sorgt dafür, dass die gehashten Dateien unter `/assets/` dauerhaft gecacht werden. Alle Pfade sind relativ (`base: './'`), deshalb läuft der Build auch in einem Unterordner der Plattform.

Der Rapier-Chunk ist roh etwa 4,3 MB groß, weil das WASM als Base64 eingebettet ist. Komprimiert überträgt Cloudflare rund 1,6 MB, danach liegt er im Cache.

## Steuerung

**Desktop**

| Eingabe | Aktion |
| --- | --- |
| Linksklick | Platzieren / Auswählen (zweiter Klick schaltet um) |
| R | Drehen (90°) |
| Entf / Backspace | Löschen |
| T | Umschalten (Weiche, Ton, Teleporter-Kanal, Murmeltyp) |
| Q / E | Bauebene runter / hoch |
| 1–0 | Bauteil wählen |
| Leertaste | Simulation starten / stoppen |
| F | Murmel verfolgen an/aus |
| Strg+Z / Strg+Y | Rückgängig / Wiederholen |
| Rechte Maustaste ziehen | Kamera drehen |
| Mittlere Maustaste ziehen | Kamera verschieben |
| Mausrad | Zoomen |
| Esc | Werkzeug abwählen |

**Mobil:** Bauleiste unten, Tippen zum Platzieren, zwei Finger zum Drehen und Zoomen, große Buttons in der Leiste darüber. Während die Simulation läuft, schaltet Antippen einer Weiche diese um.

## Speichern und Teilen

Fortschritt, Sterne, Einstellungen, Puzzle-Zwischenstände und Sandbox-Bahnen liegen im `localStorage` (Präfix `marblelab.v1.`). Bahn-Codes haben die Form `ML1.<base64url>`: per Deflate komprimiertes JSON, beim Import vollständig geprüft.

## Level bearbeiten

Level werden in `scripts/levels.ts` mit einem kleinen Builder beschrieben (`scripts/levelkit.ts`). Festgebaute Teile stehen nach `fix()`, die Referenzlösung nach `sol()`. `npm run levels` erzeugt daraus `src/levels/levelNN.json` und prüft jedes Level headless mit derselben Physik wie im Spiel:

- Mit der Lösung erreichen alle Murmeln das Ziel und sammeln alle Kristalle.
- Die Kristalle werden an Punkten der Referenzbahn platziert.
- Nur mit den festen Teilen ist das Level nicht lösbar.

`scripts/part-tests.ts` (`npx tsx scripts/part-tests.ts`) testet alle Bauteile einzeln mit allen Murmeltypen.
