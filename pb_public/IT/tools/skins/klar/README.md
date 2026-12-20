# Skin „Klar“ (modern, reduziert)

Arbeitsblätter in Schweizer Typografie: festes Raster, viel Weißraum, wenige starke Kontraste. Gedacht für Klasse 9/10, Abschlussprüfungsvorbereitung, BwR-Übungen und Merkblätter für Ältere. Der Inhalt bleibt dasselbe Markdown, nur das Aussehen ändert sich.

## Verwendung

Im Vorspann der `.md` (Pfad relativ zur `.md`):

```
---
skin: ../Arbeitsblatt Skins/Klar
---
```

oder beim Bauen:

```
node <skill>/scripts/blatt.js blatt.md --skin "/home/claude/austausch/Arbeitsblatt Skins/Klar"
```

Alle Optionen (`--format a5`, `--heft`, `--bogen 2`, `--nur …`) funktionieren wie gewohnt. Auf einem schwachen Rechner baut `werkzeug/nacheinander-bauen.js` alle Fassungen streng nacheinander (nur ein Chromium gleichzeitig).

**Quellenzeile im Material:** als letzte Zeile `<small>Quelle: …</small>` schreiben, sie erscheint kursiv und klein.

## Inhalt

| Datei | Zweck |
|---|---|
| `skin.css` | das Aussehen, nach Bausteinen gegliedert |
| `fonts/` | eingebettete Schriften (OFL) samt Lizenztexten, siehe `fonts/LIESMICH.txt` |
| `icons/` | selbst gezeichnete Zeichen: Haken (Prüfkasten, Legende), Kästchen (Arbeitsplan) |
| `beispiel/` | Musterblatt (A4 Schüler, Lösung, Lösungsblätter; A5 Schüler, Lösung) und Beispiel mit allen Aufgabentypen (A4) |
| `vorschau/` | drei Vorschaubilder (150 dpi) |
| `werkzeug/` | Schriften verkleinern/umbenennen (`schriften.py`), Bauen nacheinander |

## Umgesetzte Designgrundsätze

- **Raster mit zwei Kanten:** Außenkante für Orientierung (Titel, Kapitelziffer, Etiketten, Aufgabennummern), Textkante 15 mm weiter rechts (A5: 10 mm) für allen Text, alle Kasteninhalte, Tabellen und den Schreibplatz. Dadurch auch kürzere Zeilen (Fließtext höchstens 158 mm ≈ 90 Zeichen).
- **Schrift:** durchgehend Fira Sans. Text Light 10,5 pt (A5 9,6 pt), Überschriften SemiBold. Große Sprünge statt vieler Auszeichnungen: Titel 27 pt, Kapitel 16 pt mit Ziffer 24 pt Light, Etiketten 7,6 pt in gesperrten Versalien.
- **Titel:** Fachzeile gesperrt über dem Titel, darunter ein 2,5-pt-Balken über die ganze Breite. Kopfzeile ohne Grauband, nur Haarlinie.
- **Kapitel:** feine Linie über die ganze Breite, große leichte Ziffer in der Etikettenspalte, Titel an der Textkante, kein Kreis.
- **Hierarchie:**
  Orientierung = Titelbalken, Kapitel- und Aufgabenlinie mit Etikett.
  Lernstoff (Merke, Formel) = einzige Flächen (#f2f2f2) mit 2,5-pt-Linie oben, am stärksten.
  Material und Text = Light, ruhig, ohne Linien.
- **Kästen ohne Rahmen ringsum:**
  Merke/Überblick und Formel: kräftige Linie oben, sehr helle Fläche.
  Material: feiner Rahmen (0,5 pt). Dein Auftrag: kräftiger Rahmen (1,4 pt).
  Alltag/Beispiel/eigener Kasten: nur Etikett an der Außenkante und Einzug.
  Hinweis: Etikett in der Spalte, Text kursiv an der Textkante.
  Prüfkasten (Hefte): fein gestrichelt, „✔ L1“ als schwarzes Etikett.
- **Aufgaben:** Aufgabenkopf als Etikett mit feiner Linie, große leichte Nummern (14 pt Light) in der Spalte, der Aufgabentext beginnt genau an der Textkante, Linien und Kästchen direkt darunter. Kein fetter Operator, kein Stiftsymbol.
- **Tabellen:** Kopf SemiBold mit kräftiger Linie, Zeilen mit feiner grauer Linie, senkrecht nur sehr helle Haarlinien, keine Außenlinien; erste Spalte bündig an der Textkante.
- **Linien:** mittelgrau und sauber (Linien #7d7d7d/0,2 mm, Tabellenzeilen #8a8a8a/0,18 mm), Kästchen sehr hell (#a0a0a0/0,15 mm). Abstände unverändert.
- **Lösung:** blau (#1565c0) in Schreibmaschinenschrift, hier Fira Code („Klar Mono“, eingebettet), 9 pt; sitzt wie im Fundament auf der Linie.
- **Druck:** Flächen nur #f2f2f2 (Merke, Formel), kein Grau unter Text dunkler als #e0e0e0 (`mark` auf #e8e8e8 aufgehellt).

## Bewusste Abweichungen

- **Etikett in Merke, Formel, Material, Auftrag** steht 3 mm (A5 2,5 mm) innerhalb der Fläche bzw. des Rahmens statt genau an der Außenkante: Die Fläche beginnt an der Außenkante, ein Etikett direkt am Flächenrand wirkt angeklebt. Der Inhalt steht trotzdem an der Textkante.
- **Etiketten enthalten den Titel** („Merke · Darlehen“), weil das Fundament beides in einem Element ausgibt. Deshalb läuft die Etikettenzeile über die Spalte hinaus, statt nur in der Spalte zu stehen.
- **Hinweis in A5:** Das Etikett steht über dem Text, weil „Hinweis“ nicht in die 10-mm-Spalte passt.
- **Keine doppelte Linie unter dem Titel:** Folgt ein Kapitel direkt auf den Titel, entfällt dessen feine Linie.
- **Lösungsschrift Fira Code statt Courier:** gleiche Rolle (Schreibmaschinenschrift), aber eingebettet und passend zur Fira Sans; dafür etwas kleiner gesetzt (9 statt 9,6 pt), weil Fira Code eine größere x-Höhe hat.
- **BwR-Bausteine** (Belege, Buchungssatz, T-Konto, Bilanz, Kalkulationsschema) bleiben unverändert in ihrer Grundschrift und mit ihren eigenen Linien.
- **Lernkarten** behalten die gestrichelte Schnittlinie des Fundaments.
