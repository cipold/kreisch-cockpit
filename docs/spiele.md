# Spiele

Alle Spiele laufen in einem gemeinsamen Rahmen (`src/lib/arcade`): Auswahl, Erklärung, Countdown, Spiel, Ergebnis. Ein Spiel liefert nur seine Regeln und sein Bild.

## Ein Spiel hinzufügen

1. Ordner `src/lib/arcade/games/<id>/` mit `index.ts`, das eine `GameDefinition` exportiert ([types.ts](../src/lib/arcade/types.ts)). Größere Spiele teilen sich in Simulation und Bild auf.
2. In [games/index.ts](../src/lib/arcade/games/index.ts) eintragen. Die Reihenfolge ist die Tonhöhe im Menü, von tief nach hoch.
3. Tests in `tests/arcade/<id>.test.ts`. `tests/arcade/games.test.ts` prüft jedes eingetragene Spiel von selbst: Es endet immer, Stille gibt keinen Stern, gleicher Zufall gibt gleiches Spiel, das Zeichnen ist fehlerfrei.

Ausprobieren ohne Mikrofon: `npm run dev`, dann `/?tastatur&spiel=<id>` öffnen und auf „Spiele“ tippen. Leertaste kreischt, hoch und runter ändern die Tonhöhe, links und rechts die Lautstärke.

## Regeln für den Aufbau

- `update(dt, voice)` rechnet, `draw(stage)` zeichnet nur und ändert nichts. Zufall kommt nur aus `context.random()`, Zeit nur aus `dt`. So lassen sich Spiele mit simulierten Kindern testen.
- Das Bild ist an der kurzen Seite immer 900 Einheiten lang, die lange Seite schwankt (Hochformat bis etwa 900 x 1950, Querformat bis etwa 1950 x 900). Die Fenstergröße darf den Schwierigkeitsgrad nicht ändern: Die Simulation kennt sie nicht, `draw` passt den Ausschnitt an. Wichtiges bleibt zwischen `stage.top` und `stage.height - stage.bottom`.
- Punkte, Leben, Zeit, Fortschritt, große Ansagen und Hinweise zeigt der Rahmen aus `hud`. Das Spiel zeichnet sie nicht selbst.
- Figuren sind Fluent Emoji (`sprite`), dazu der gemeinsame Himmel, leuchtende Linien, Partikel und die Rakete aus [art.ts](../src/lib/arcade/art.ts). Farben nur aus `COLORS`, Schriften über `drawText`.
- Auf einem Tablet muss es flüssig laufen: kein `shadowBlur`, keine Filter, keine großen Mengen an Verläufen je Bild. Bei `stage.calm` kein Wackeln und kein Blitzen.

## Regeln für die Steuerung

Das Mikrofon hört nur die Summe aller Stimmen.

- `voice.noisy` und `voice.loudness` funktionieren mit einer ganzen Gruppe. `voice.screaming`, `voice.hz` und `voice.pitch` sind nur mit einer einzelnen Stimme verlässlich.
- Stimmen sind verschieden hoch. Wer mit der Tonhöhe lenkt, nimmt `PitchSteering`: Der Anfang des Kreischens ist die Mitte, von dort geht es höher und tiefer. Beim Wechsel des Kindes `reset()`.
- Tonhöhe und Lautstärke schwanken bei Kindern stark, der Anfang wird rund 0,15 s verspätet erkannt. Kein Spiel verlangt genauere Treffer als etwa eine halbe Oktave oder 0,3 s.
- Kinder müssen Luft holen. Ein Atemzug (bis 0,8 s Pause) beendet nie das Spiel, ein Kreischen muss nie länger als 3 s dauern.
- Die Lautsprecher sind im Mikrofon zu hören. Solange `context.sound` oder `context.note` klingt, ist die Stimme taub. Klänge nur, wenn gerade niemand lenkt; Treffer im Spiel zeigen sich im Bild.

## Regeln für das Spielgefühl

- Kinder ab 5 Jahren verstehen das Spiel ohne Lesen: Das Bild zeigt, was zu tun ist. Texte sind kurz, deutsch und freundlich, bei „Reihum“ mit du, sonst mit ihr. Überall gleich heißt es „Erstes Kind!“, „Nächstes Kind!“, „Kreisch!“ oder „Kreischt!“ und „Psst!“; niemand wird bloßgestellt oder erschreckt.
- Eine Runde dauert 40 bis 90 Sekunden, der Einstieg ist leicht, dann wird es langsam schwieriger.
- Ein verlorenes Leben zeigt der Rahmen in jedem Spiel gleich, die Schlussmusik spielt auch nur er. Die Ansage in Grün (`go`) heißt immer „jetzt kreischen“, Lob ist `info`.
- Auf jedes Kreischen reagiert das Bild sofort. Fehler kosten ein Leben oder Punkte, beenden aber selten alles auf einmal; nach einem Fehler gibt es kurz Schutz.
- Den ersten Stern schafft fast jedes Kind beim ersten Versuch, den dritten nur geübte Gruppen. Kein Kind beendet das Spiel allein, weil es mehrere Fehler macht: Dann ist das nächste dran. Bei „Reihum“ sagt eine Ansage (`tone: 'next'`), wann das nächste Kind dran ist, mit mindestens 2 s für den Wechsel.
