# Kreisch-Cockpit

Statische Web-App (Svelte 5, TypeScript, Vite) ohne Server. Aufbau, Messregeln und Befehle: [README.md](README.md).

- Vor jedem Commit: `npm run check` und `npm test`, bei Änderungen an der Oberfläche auch `npm run test:e2e`.
- Aufnahmen, GIFs und Sicherungen (Stimmen und Bilder von Kindern) kommen nie ins Repository, nie in einen Upload und nie in Testdaten. Tests nutzen `src/lib/analysis/synth.ts`.
- `src/lib/analysis` bleibt frei von Browser-Abhängigkeiten. Anzeige, Ergebnis und Wiedergabe rechnen mit demselben Code.
- Wer Messung oder Namen von Analyse-Einstellungen ändert, erhöht `MEASUREMENT_VERSION` in `src/lib/analysis/replay.ts`.
- Layouts sind lückenlos: „schmal“ (bis 700 px Breite), „niedrig“ (unter 560 px Höhe), sonst Tablet und Laptop. Neue Regeln nutzen dieselben Grenzen; der Test über alle Fenstergrößen prüft das.
- Spiele (`src/lib/arcade`): Aufbau und Regeln in [docs/spiele.md](docs/spiele.md) lesen, bevor ein Spiel geändert oder ergänzt wird.
- Texte der Oberfläche sind deutsch und für Kinder ab 5 Jahren verständlich, Code und Kommentare englisch.
