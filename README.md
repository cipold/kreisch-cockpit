# Kreisch-Cockpit

Web-App für einen Kreischwettbewerb: Wer ist am lautesten, am höchsten und am längsten?
Dazu acht Spiele für die Gruppe, die nur mit der Stimme gesteuert werden, schon das Auswahlmenü.
Mit einer Kamera entsteht zu jedem Kreischen ein GIF.
Sie läuft vollständig im Browser. Listen, Aufnahmen und GIFs bleiben auf dem Gerät.

**[Jetzt kreischen](https://cipold.github.io/kreisch-cockpit/)**. Nach dem ersten Öffnen funktioniert die App auch offline.

## Vor dem Wettbewerb

1. Seite auf dem Gerät öffnen, Mikrofon und Kamera erlauben, Vollbild einschalten. Wer keine Bilder der Kinder möchte, schaltet die GIFs im Betreuer-Menü aus.
2. Abstand zum Mikrofon markieren (1 bis 2 m). Erscheint „Zu nah am Mikro!“, den Abstand vergrößern oder den Mikrofonpegel im System senken.
3. Betreuer-Menü öffnen (Zahnrad 1,5 s gedrückt halten) und die Dezibel abgleichen.
4. Nach dem Wettbewerb dort eine Sicherung speichern. Die Daten gehören zu Browser und Adresse; wer die Browserdaten löscht, löscht auch sie.

## Spiele

Auf der Startseite „Spiele“ antippen. Ein tiefes oder hohes Kreischen zeigt auf ein Spiel, ein zweites, getrenntes Kreischen in derselben Höhe wählt es aus. Antippen geht auch.

- Das Mikrofon hört nur die Summe aller Stimmen. Bei Spielen mit Tonhöhe (Flieger, Landung, Echo) kreischt immer nur ein Kind, die anderen sind still.
- Stimmen ermüden: kurze Runden, zwischendurch trinken, laute und leise Spiele abwechseln.
- Rekorde bleiben auf dem Gerät. Sie sind nicht Teil der Sicherung.

## So wird gemessen

| Wert          | Regel                                                                                                                                                                                                                                                                                         |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lautstärke    | Effektivwert ab 200 Hz plus Kalibrierwert, etwa 60 ms gehalten. Ohne Abgleich nur geschätzt.                                                                                                                                                                                                  |
| Tonhöhe       | Grundton der Stimme, etwa 110 ms stabil. Gemessen wird, solange der stärkste Peak mindestens 25 dB über dem Median des Spektrums und 65 dB laut ist. Es zählt der Grundton (ab 90 Hz), dessen Obertöne das Spektrum am besten erklären, über die Zeit verfolgt (`src/lib/analysis/pitch.ts`). |
| Dauer         | Vom Überschreiten der Startschwelle, solange ein Ton klar hervorsticht: 15 dB über dem Median des Spektrums und höchstens 15 dB leiser als der Median der letzten Sekunde. Fehlt er 0,25 s lang, ist Schluss. Höchstens 60 s.                                                                 |
| Startschwelle | Mindestens 75 dB und 15 dB über dem Raum, der während des Countdowns gemessen wird.                                                                                                                                                                                                           |

Das GIF entsteht aus Bildern am Start, alle 2 Sekunden und am Ende des Kreischens und ersetzt das Tier des Kindes. Zum Schluss zoomt es auf das Gesicht. Die Gesichtserkennung läuft auf dem Gerät und schickt nichts ins Internet. Ohne Kamera bleibt das Tier.

Das Tier eines Kindes folgt aus seinen besten Werten (`src/lib/game/animal.ts`) und ist in allen Listen gleich.

Die Schwellen lassen sich in der Debug-Ansicht (Betreuer-Menü) am Mikrofon, an gespeicherten Aufnahmen, an einem Testton oder an einer Audiodatei ausprobieren.

## Entwickeln

Wer die Messung ändert, erhöht `MEASUREMENT_VERSION`: Gespeicherte Ergebnisse werden dann beim nächsten Start aus den Aufnahmen neu berechnet.

Nötig ist Node.js in der Version aus `.node-version`.

| Befehl             | Zweck                                                                                              |
| ------------------ | -------------------------------------------------------------------------------------------------- |
| `npm ci`           | Abhängigkeiten installieren                                                                        |
| `npm run dev`      | App lokal starten                                                                                  |
| `npm run check`    | Lint, Formatierung und Typen prüfen                                                                |
| `npm run format`   | Code formatieren                                                                                   |
| `npm test`         | Analyse und Speicherung testen                                                                     |
| `npm run test:e2e` | Ganze Runden mit simuliertem Mikrofon spielen (einmalig vorher: `npx playwright install chromium`) |
| `npm run build`    | App nach `dist/` bauen                                                                             |

`npm run evaluate -- aufnahmen/sicherung.zip sustainDropDb=12` vergleicht die gespeicherten Ergebnisse einer Sicherung mit der aktuellen Messung,
auf Wunsch mit anderen Schwellen. Der Ordner `aufnahmen/` ist von Git ausgenommen.

- `src/lib/analysis`: Messung ohne Browser-Abhängigkeiten. Anzeige, Ergebnis und Wiedergabe nutzen dieselben `ScreamTrack`-Daten.
- `src/lib/audio`: Mikrofon, Wiedergabe, Geräusche
- `src/lib/camera`: Bilder beim Kreischen, Gesichtserkennung (MediaPipe), GIF
- `src/lib/game`: Spielablauf, Bestenlisten, Vergleiche
- `src/lib/arcade`: Spiele mit gemeinsamem Rahmen; Aufbau, Regeln und ein neues Spiel hinzufügen: [docs/spiele.md](docs/spiele.md)
- `src/lib/storage`: IndexedDB, WAV, Sicherung
- `src/lib/ui`, `src/lib/screens`: Instrumente und Bildschirme

## Veröffentlichen

Jeder Push auf `main` wird auf GitHub geprüft, gebaut und als GitHub Page veröffentlicht (`.github/workflows/ci.yml`).

Für eine eigene Webseite den Inhalt von `dist/` in einen beliebigen Ordner laden. Die Seite muss über `https://` erreichbar sein, sonst gibt der Browser das Mikrofon nicht frei.

## Lizenz

Der Code steht unter der [MIT-Lizenz](LICENSE). Bilder und Schriften behalten ihre eigenen Lizenzen:

- [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (MIT), [Lucide](https://lucide.dev) (ISC)
- [Orbitron](https://fonts.google.com/specimen/Orbitron), [Baloo 2](https://fonts.google.com/specimen/Baloo+2) (SIL Open Font License 1.1)
