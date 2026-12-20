# Skin „Lehrbuch“ (klassisch)

Arbeitsblätter wie aus einem gut gesetzten Schulbuch: ruhig, seriös, langlebig. Gedacht für Zusammenfassungen, Merkblätter, Lesetexte und alles mit viel Fließtext. Der Inhalt bleibt dasselbe Markdown, nur das Aussehen ändert sich.

## Verwendung

Im Vorspann der `.md` (Pfad relativ zur `.md`):

```
---
skin: ../Arbeitsblatt Skins/Lehrbuch
---
```

oder beim Bauen:

```
node <skill>/scripts/blatt.js blatt.md --skin "/home/claude/austausch/Arbeitsblatt Skins/Lehrbuch"
```

Alle Optionen (`--format a5`, `--heft`, `--bogen 2`, `--nur …`) funktionieren wie gewohnt.

**Quellenzeile im Material:** als letzte Zeile `<small>Quelle: …</small>` schreiben, sie erscheint kursiv und klein.

## Inhalt

| Datei | Zweck |
|---|---|
| `skin.css` | das Aussehen, nach Bausteinen gegliedert |
| `fonts/` | eingebettete Schriften (OFL) samt Lizenztexten, siehe `fonts/LIESMICH.txt` |
| `beispiel/` | Musterblatt (A4 Schüler, Lösung, Lösungsblätter; A5 Schüler, Lösung) und Beispiel mit allen Aufgabentypen (A4) |
| `vorschau/` | drei Vorschaubilder |
| `werkzeug/` | Skripte, mit denen die Schriften verkleinert, umbenannt und die Zeichen-Schrift gezeichnet wurden |

## Umgesetzte Designgrundsätze

- **Schrift:** Fließtext Liberation Serif (11 pt, A5 9,8 pt), Überschriften, Etiketten, Aufgabennummern und Tabellenköpfe in Fira Sans. Etiketten in gesperrten Versalien bzw. echten Kapitälchen („MERKE · Darlehen“).
- **Titel:** Kopfzeile ohne Grauband, nur feine Linie; Fachzeile gesperrt, Titel Fira SemiBold, darunter kräftige Linie mit feiner Begleitlinie.
- **Kapitel:** hohe, leichte Kapitelziffer (Fira Light, 30 pt) mit feiner senkrechter Trennlinie, feine Linie unter dem Kapitel, kein schwarzer Kreis.
- **Hierarchie:** Orientierung (Titel, Kapitel, Aufgabenkopf) in der Grotesk; Lernstoff (Merke, Formel) als einzige Graufläche mit kräftiger linker Linie; Material und Text ruhig in der Serifenschrift.
- **Kästen ohne Rundungen:**
  Merke/Überblick: 3 pt linke Linie und Fläche #f0f0f0.
  Formel: gleiche Form, kompakt, mit Etikett „Formel“.
  Alltag/Beispiel/eigener Kasten: nur dünne Linie oben und unten.
  Material: feine Umrandung (0,5 pt), Quellenzeile kursiv.
  Hinweis: feine linke Linie, Etikett als Vorspann, Text kursiv.
  Auftrag (Szenario): doppelte Linie.
  Prüfkasten (Hefte): gestrichelt.
- **Tabellen im Buchsatz:** nur waagerechte Linien, oben und unten kräftig (1,2 pt), unter dem Kopf fein (0,6 pt), zwischen den Zeilen Haarlinien.
- **Linien:** Haarlinien wie im Arbeitsheft (Linien #8c8c8c/0,17 mm, Kästchen #a0a0a0/0,15 mm, Tabellenzeilen #8c8c8c/0,16 mm). Abstände unverändert.
- **Aufgaben:** Aufgabenkopf mit eigenem Bleistift-Zeichen und Linie, Nummer hängend in einer festen 8-mm-Spalte, Text und Schreibplatz bündig dazu.
- **Zeilenlänge:** Fließtext (Info, Alltag) in A4 höchstens 150 mm breit (etwa 95 Zeichen), rechts bleibt ein Rand wie im Buch.
- **Druck:** Graufläche nur in Merke/Formel (#f0f0f0), kein Grau unter Text dunkler als #e0e0e0 (`mark` aufgehellt auf #e8e8e8). Lösung bleibt blau in Schreibmaschinenschrift.

## Bewusste Abweichungen

- **Sortieren-Tabelle** bekommt feine senkrechte Haarlinien (#b4b4b4), sonst haben die Spalten zum Hineinschreiben keinen Halt. Alle anderen Tabellen bleiben ohne senkrechte Linien.
- **Zeilen-Haarlinien in Tabellen:** Buchsatz kennt sonst keine Linien zwischen den Zeilen. Hier sind sie nötig, weil die Zeilenlinie in Antwortzellen zugleich die letzte Schreiblinie ist.
- **BwR-Bausteine** (Belege, Buchungssatz, T-Konto, Bilanz, Kalkulationsschema) bleiben unverändert in ihrer Grundschrift und mit ihren eigenen Tabellenlinien.
- **Schriftnamen:** Die Schriften sind verkleinert und heißen deshalb nach der OFL „LB Serif“ und „LB Grotesk“ (statt „Liberation“/„Fira“).
- **Eigene Zeichen:** Die Zeichen ✎ ✔ ☐ fehlen in beiden Schriften. Sie kommen aus einer selbst gezeichneten Mini-Schrift (`fonts/LehrbuchZeichen.woff`), damit keine Systemschrift einspringt.
- **Gestrichelte Linien** gibt es nur noch bei Schnittlinien (Lernkarten) und beim Prüfkasten. Der Wortspeicher ist fein durchgezogen gerahmt.
