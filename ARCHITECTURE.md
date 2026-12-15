# Marble Lab – Architektur

Statisches 3D-Browserspiel (Vite + TypeScript + Three.js + Rapier). `npm run build` erzeugt `dist/`, das ohne Server-Logik direkt auf Cloudflare Pages läuft.

## Ordnerstruktur

```
src/
  main.ts                 Einstieg: Rapier-WASM laden, App starten
  app/App.ts              Zustandsmaschine (Menü → Level-Auswahl → Editor/Simulation)
  app/Editor.ts           Bau-Logik: Werkzeug, Ghost, Platzieren, Drehen, Löschen, Auswahl
  app/Session.ts          Eine Bahn im Spiel: Modell + Szene + Simulation + Modus (Puzzle/Sandbox)
  core/
    Renderer.ts           WebGLRenderer, ACES-Tonemapping, Schatten, Bloom (EffectComposer), Qualitätsstufen
    Stage.ts              Labor-Szene: Licht, Boden, Environment-Map (RoomEnvironment/PMREM), Grid-Ebene
    CameraRig.ts          OrbitControls (Rechtsklick-Orbit, Rad-Zoom, 2-Finger), Murmel-Verfolgung, Kamera-Shake
    Loop.ts               Fester Physik-Takt 60 Hz mit Akkumulator, Render mit Interpolationsfaktor alpha
    Input.ts              Pointer/Touch/Tastatur → semantische Aktionen (place, rotate, delete, undo …)
    Audio.ts              Web Audio: prozedurale Sounds (Rollen, Klick, Glocke, Booster, Ziel …)
    Effects.ts            Partikel-Bursts (Ziel, Kristall, Teleport)
  physics/
    Simulation.ts         Rapier-Welt aus Bahnmodell erzeugen, Murmeln, Zonen-Verhalten, Ereignisse
    colliders.ts          ColliderSpec (Box/Ball) → Rapier-Collider
    marbles.ts            Murmeltypen (Glas, Stahl, Gummi, Holz): Dichte, Reibung, Restitution, Modifikatoren
  parts/
    types.ts              PartDef-Schnittstelle, PartInstance, Grid-Konstanten
    registry.ts           Alle Bauteile registriert, Lookup nach Typ
    track.ts              Generischer Rinnen-Sweep: Pfad → Mesh (U-Profil) + Box-Collider-Kette
    materials.ts          Gemeinsame Materialien (Bahn, Akzent, Glas, Emissive)
    straight.ts curve.ts slope.ts ramp.ts loop.ts spiral.ts funnel.ts switch.ts
    conveyor.ts trampoline.ts booster.ts teleporter.ts bell.ts goal.ts start.ts
  model/
    Track.ts              Bahnmodell (Liste von PartInstances), Belegungsraster, Validierung
    History.ts            Rückgängig/Wiederholen (Snapshot-Stack)
  levels/
    level01.json … level20.json   Puzzle-Level (feste Teile, Inventar, Par, Kristalle)
    index.ts              Lädt alle Level per import.meta.glob
  ui/
    styles.css            Liquid-Glass-Design (backdrop-filter, #FF7A1A, System-Font-Stack)
    Menu.ts LevelSelect.ts Hud.ts Toolbar.ts Dialogs.ts Settings.ts icons.ts dom.ts
  save/
    Storage.ts            localStorage: Fortschritt, Sterne, Einstellungen, Sandbox-Slots
    ShareCode.ts          Bahn ↔ Code (kompaktes JSON → deflate (fflate) → Base64url, Präfix "ML1.")
scripts/
  verify-levels.ts        Headless-Physiktest: jede Level-Lösung muss Ziel + alle Kristalle erreichen
  solutions.ts            Referenzlösungen (nicht im Bundle)
```

## Kernideen

**Raster.** Zelle = 1 Einheit horizontal, Ebene = 0,5 Einheiten vertikal. Ein Teil liegt auf `(x, ebene, z)` mit Rotation `0–3` (×90° um Y). Jedes Teil deklariert seine belegten Zellen lokal; das Modell prüft Grenzen und Überlappung.

**Ein Teil = ein Modul.** `PartDef` liefert:
- `cells` (Belegung), `buildVisual(props)` → `Object3D`,
- `buildPhysics(props)` → `{ colliders: ColliderSpec[], zones: ZoneSpec[] }` (lokal),
- optional `behaviour` für Zonen (Booster, Förderband, Trampolin, Teleporter, Glocke, Ziel) und `cycleProp` (Weiche umschalten, Teleporter-Kanal, Tonhöhe, Murmeltyp).

**Rinnen-Sweep.** Gerade, Kurve, Gefälle, Rampe, Looping, Spirale und Förderband sind Pfade (Punkte + Up-Vektor). Derselbe Pfad erzeugt das sichtbare U-Profil-Mesh und eine Kette einfacher Box-Collider (Boden + 2 Wände pro Segment). Keine Trimesh-Collider.

**Physik.** Rapier-Welt wird beim Start der Simulation aus dem Modell gebaut und beim Stopp verworfen (Bau-Modus braucht keine Physik). 60-Hz-Fixed-Step, Rendering interpoliert Position (lerp) und Rotation (slerp) zwischen den letzten beiden Physikzuständen. Murmeln mit CCD. Zonen sind lokale Boxen, die pro Schritt gegen die Murmel geprüft werden (Spatial Hash über Zellen) – deterministisch und unabhängig von Sensor-Events. Dadurch läuft die Simulation auch headless in Node (Level-Verifikation).

**Rendering.** ACES-Tonemapping, PCF-Soft-Schatten, RoomEnvironment als Env-Map (Stahl spiegelt), Glas mit `MeshPhysicalMaterial` (transmission, ior). Bloom über Schwellwert: nur stark emissive Teile (Booster, Teleporter, Kristalle) leuchten. Qualitätsstufen (Pixel-Ratio, Schattengröße, Bloom, Transmission) mit Auto-Erkennung für Mobilgeräte und adaptivem Absenken bei niedrigen FPS.

**Bedienung.** Desktop: Linksklick platzieren/auswählen, R drehen, Entf löschen, Rechtsklick-Ziehen Orbit, Rad Zoom, Q/E Ebene, Leertaste Start/Stopp, Strg+Z/Y. Mobile: Bauleiste unten, Tippen platzieren, zwei Finger Kamera, große Buttons. Kamera „Murmel verfolgen“ während der Simulation.

**Speichern.** `localStorage` (versionierte Schlüssel). Teilen per Code: kompaktes Array-Format, deflate, Base64url.

## Meilensteine
1. Szene, Kamera, Physik, rollende Murmel auf einer Geraden
2. Grid-Bausystem mit 5 Basis-Bauteilen (Start, Gerade, Kurve, Gefälle, Ziel) + Rückgängig
3. Restliche Bauteile, Murmeltypen
4. Puzzle-Modus: Level-Format, 20 Level, Sterne (verifiziert per Headless-Test)
5. Sandbox, Speichern/Laden, Export/Import
6. UI-Feinschliff, Sound, Mobile-Steuerung, Performance
