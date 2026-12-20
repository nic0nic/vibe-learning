# Skin „Technik“ (IT)

Arbeitsblätter wie aus Werkbank und Terminal: präzise, eckig, technisch, aber ruhig. Gedacht für IT, Informatik, Excel/Access, Anleitungen und Struktogramme. Der Inhalt bleibt dasselbe Markdown, nur das Aussehen ändert sich.

## Verwendung

Im Vorspann der `.md` (Pfad relativ zur `.md`):

```
---
skin: ../Arbeitsblatt Skins/Technik
---
```

oder beim Bauen:

```
node <skill>/scripts/blatt.js blatt.md --skin "/home/claude/austausch/Arbeitsblatt Skins/Technik"
```

Alle Optionen (`--format a5`, `--heft`, `--bogen 2`, `--nur …`, `--nacheinander`) funktionieren wie gewohnt.

## Inhalt

| Datei | Zweck |
|---|---|
| `skin.css` | das Aussehen, nach Bausteinen gegliedert |
| `fonts/` | eingebettete Schriften (OFL) samt Lizenztexten, siehe `fonts/LIESMICH.txt` |
| `icons/` | eigene SVG-Zeichnungen: Stift, Haken, Eckmarken, Fenstersymbole |
| `beispiel/` | Musterblatt (A4 Schüler, Lösung, Lösungsblätter; A5 Schüler, Lösung) und Beispiel mit allen Aufgabentypen (A4) |
| `vorschau/` | drei Vorschaubilder |
| `werkzeug/schriften.py` | verkleinert und benennt die Schriften um |

## Umgesetzte Designgrundsätze

- **Schrift:** Fließtext Fira Sans („TK Sans“, 10,5 pt, A5 9,6 pt). Überschriften, Etiketten, Aufgabennummern, Tabellenköpfe, Fußzeile, Code und Lösung in Inconsolata („TK Mono“).
- **Titel:** Kopfzeile Name/Klasse/Datum als feiner Rahmen in Mono. Das Fach steht als Reiter über einem schwarzen Balken über die ganze Satzbreite, darin der Titel weiß in Mono mit Prompt `>_`.
- **Kapitel:** Nummer in einem eckigen schwarzen Kasten, Titel in Mono, Linie darunter. Zwischentitel mit kleinem schwarzen Quadrat.
- **Hierarchie:**
  1. Orientierung: Titelbalken, Kapitelkasten, Aufgabenreiter.
  2. Lernstoff: Merke und Formel mit dicker Umrandung (1,8 pt) und verstärkten Eckmarken, am stärksten.
  3. Text und Material: ruhig, Fließtext ohne Linie, höchstens ca. 90 Zeichen je Zeile (A4).
- **Kästen, alle eckig, Etiketten als Reiter oben links:**
  - Merke/Überblick: schwarzer Reiter, dicke Umrandung, Eckwinkel an allen vier Ecken.
  - Formel: gleiche Umrandung und Eckwinkel, schwarzes Feld „f(x)“ links.
  - Alltag/Beispiel/eigener Kasten: feiner Rahmen, offener Reiter (Dateireiter).
  - Material: Fenster mit hellgrauer Titelleiste (#e8e8e8) und Fenstersymbolen _ □ ×.
  - Hinweis: kräftige Linie links, Etikett „HINWEIS“.
  - Auftrag (Szenario): Terminalfenster mit schwarzer Titelleiste `>_ Dein Auftrag`.
  - Prüfkasten (Hefte): gestrichelt, Haken-Etikett gerahmt.
  - Code: Monospace, hellgraue Fläche, kräftige Linie links.
- **Aufgaben:** Kopf als offener Reiter auf einer durchgehenden Linie, Nummern als `[1.1]` in Mono in einer festen 12-mm-Spalte, Text und Schreibplatz bündig dazu.
- **Linien:** Linien neutral (#808080, 0,22 mm), Tabellen-Schreibzeilen #858585/0,2 mm. Kästchen präsenter (#868686, 0,2 mm) und mit einem dunkleren Außenrahmen (#6a6a6a, 0,3 mm) wie ein technisches Raster. Abstände unverändert.
- **Tabellen:** Raster wie in der Tabellenkalkulation, Kopf hellgrau (#ebebeb) in Mono.
- **Aufgabentypen:** Rätselgitter, Suchsel-Buchstaben und Nummern in Mono, Bildpunkte eckig, Wortspeicher fein gerahmt.
- **Lösung:** blau (#1565c0) in der eingebetteten Monospace (Inconsolata Bold), sitzt auf der Linie.
- **Druck:** Graue Flächen nur in Titelleisten, Tabellenköpfen und Code, alle heller als #e0e0e0. Schwarz nur in kleinen Flächen (Titelbalken, Reiter, Kapitelnummer).

## Bewusste Abweichungen

- **Eckmarken innen statt Schnittmarken außen:** Außen liegende Marken würden vom Satzspiegel (`.pc`, overflow hidden) links und rechts abgeschnitten. Darum sind es verstärkte Winkel (5 mm, 1,2 mm stark) direkt auf dem Rahmen.
- **Titelbalken nur über die Satzbreite**, nicht bis zum Papierrand: Schuldrucker drucken nicht randlos, und Seitenränder dürfen sich nicht ändern.
- **Fach als heller Reiter über dem Balken** statt kleiner weißer Schrift im Balken: kleine weiße Schrift auf Schwarz läuft auf Kopierern zu.
- **Symbole ✎ ✔ ☐** sind eigene SVGs (CSS), keine Schriftzeichen. Fira Sans und Inconsolata haben ✎ und ☐ nicht.
- **BwR-Bausteine** (Belege, Buchungssatz, T-Konto, Bilanz, Kalkulationsschema) bleiben in ihrer Grundschrift und mit ihren eigenen Linien.
- **Schriftnamen:** „TK Sans“ und „TK Mono“ statt „Fira“/„Inconsolata“ (verkleinerte Fassungen, OFL).
- **Lernkarten** behalten gestrichelte Schnittlinien.
