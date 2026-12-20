# Skin „Freundlich“ (Unterstufe)

Arbeitsblätter, die neugierig machen und trotzdem klar bleiben: rund, luftig, gut lesbar. Gedacht für Klasse 5–7, Einstiege, Übungen mit Rätseln und den Förderunterricht. Der Inhalt bleibt dasselbe Markdown, nur das Aussehen ändert sich.

## Verwendung

Im Vorspann der `.md` (Pfad relativ zur `.md`):

```
---
skin: ../Arbeitsblatt Skins/Freundlich
---
```

oder beim Bauen:

```
node <skill>/scripts/blatt.js blatt.md --skin "/home/claude/austausch/Arbeitsblatt Skins/Freundlich"
```

Alle Optionen (`--format a5`, `--heft`, `--bogen 2`, `--nur …`) funktionieren wie gewohnt.

## Inhalt

| Datei | Zweck |
|---|---|
| `skin.css` | das Aussehen, nach Bausteinen gegliedert |
| `fonts/` | eingebettete Schriften „Freundlich Sans“ (Fira Sans) und „Freundlich Mono“ (Fira Code), OFL, Lizenztexte daneben |
| `icons/` | selbst gezeichnete Symbole (SVG, schwarz-weiß) |
| `beispiel/` | Musterblatt (A4 Schüler, Lösung, Lösungsblätter; A5 Schüler, Lösung) und Beispiel mit allen Aufgabentypen (A4) |
| `vorschau/` | drei Vorschaubilder |
| `werkzeug/schriften.py` | verkleinert und benennt die Schriften um |

## Umgesetzte Designgrundsätze

- **Schrift:** Fira Sans in 11,5 pt (A5: 10 pt), Zeilenabstand 1,5. Überschriften, Etiketten und Nummern fett. Die Lösung bleibt blau, in Fira Code (Schreibmaschinenschrift).
- **Titel:** Fachzeile als Etikett mit runden Enden, Titel 26 pt fett, darunter eine feine Linie mit kurzem, dickem, rundem Strich links. Kopfzeile (Name/Klasse/Datum) als runder Rahmen ohne Grau.
- **Kapitel:** Nummer weiß in einem schwarzen, abgerundeten Feld, rechts vom Titel eine Linie bis zum Rand. Zwischentitel mit rundem Punkt.
- **Hierarchie:** Orientierung über schwarzes Kapitelfeld, Aufgabenkopf mit Stift und Linie. Lernstoff (Merke, Formel) als einzige Kästen mit 2-pt-Rahmen und sehr heller Fläche (#f3f3f3). Material und Fließtext treten mit 1,5-pt-Rahmen bzw. ganz ohne Rahmen zurück.
- **Kästen, alle abgerundet, jeder mit eigenem Symbol:**
  - **Merke/Überblick:** Glühbirne, 2 pt, helle Fläche.
  - **Formel:** Rechenzeichen, 2 pt, helle Fläche.
  - **Aus dem Alltag:** Sprechblase, 1,5 pt, der Kasten selbst hat unten links einen Sprechblasen-Zipfel.
  - **Beispiel:** Notizblatt mit Haken, gleicher Rahmen ohne Zipfel; eigene Kästen ebenso, ohne Symbol.
  - **Material:** Lupe, 1,5 pt, Kopfleiste mit Trennlinie.
  - **Hinweis:** Ausrufezeichen im schwarzen Kreis, schmaler runder Rahmen.
  - **Aufgaben:** Stift im Aufgabenkopf.
  - **Auftrag:** 2 pt, Etikett als schwarze Kapsel.
  - **Prüfkasten:** gestrichelt, Etikett mit weißem Haken.
- **Aufgaben:** Nummer in einem runden Feld (Kapsel mit 1,5-pt-Rahmen) in einer festen Spalte. Text und Schreibplatz stehen bündig an einer gemeinsamen linken Kante daneben. Mehr Luft zwischen den Aufgaben.
- **Rätsel und Ankreuzen:** größere Ankreuzkästchen (4,6 mm), größere Buchstabenkästchen (7 mm, abgerundet), mehr Abstand in Listen, Wortspeichern und Hinweislisten. Die Schrift im Kreuzworträtsel und im Suchsel ist Freundlich Sans.
- **Tabellen:** runde Außenecken, kräftiger Außenrahmen (1,5 pt), Kopfzeile hellgrau (#ececec). BwR-Schemata bleiben unverändert.
- **Linien:** dunkler und kräftiger als im Fundament, Abstände unverändert. Werte:
  - Linien #6a6a6a / 0,3 mm,
  - Kästchen #8a8a8a / 0,22 mm,
  - Tabellenzeilen #707070 / 0,28 mm,
  - Lücken im Text 1 pt schwarz.
- **Grenzen:** kein Comic-Font, keine Cliparts, keine Muster hinter Text (das Streifenmuster des Fundaments im Auftrag-Kasten ist entfernt), Grau nur sehr hell.

## Bewusste Abweichungen

- **Formel** hat ein eigenes Symbol (Rechenzeichen), das in den Grundsätzen nicht genannt ist. So hat jede Kastenart ein Symbol.
- **Lernkarten** behalten eckige, gestrichelte Schnittlinien, damit man sie gerade ausschneiden kann.
- **Schriftnamen:** Die Schriften sind verkleinert und heißen deshalb nach der OFL „Freundlich Sans/Mono“.
- **A5** ist enger gesetzt (kleinere Abstände zwischen den Kästen), damit das Blatt nicht zu viele Seiten bekommt.
