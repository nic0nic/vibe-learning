# Präsentationen-Editor, offen (nach Runde 4, 29.12.2026)
Fertig: Bausteinliste links ist weg. Rahmen, Griff, Nummern, „+“, Spalten durch Ziehen, Formulare und Notizen direkt an der Folie (praesentation-ebene.js). Countdown-Knöpfe erst beim Überfahren.
Dazu: Alt+D löscht das aktuelle Element, Spaltenzahl gilt je Block, Klassen aus der Schülerverwaltung im Vortrag (Namen nur aus `lehrer-namen` im Browser).
- Schutz der Schülernamen im Vortrag mit Gruppen (Entscheidung der Lehrkraft vom 30.12.2026: Skripte sperren statt Netz): fremde Skripte werden entfernt (`saeubern` im Kern) und zusätzlich per CSP gesperrt; Nachrichten laufen über einen eigenen Kanal, der abreißt, wenn der Rahmen auf eine fremde Seite wechselt; Links öffnen einen neuen Tab. Schriften und CSS-Dateien aus dem Internet laden dort nicht. Neue Nachrichten im Vortrag immer über `senden`/`PraesSenden`, Namen nie in Attribute schreiben.
- Exportierte Webseite: dort gilt der Schutz nicht, fremde Skripte aus der .md laufen weiter, auch wenn man Namen eintippt.
- Alt+D in Firefox von Hand prüfen (springt dort normalerweise in die Adresszeile), Klassen in Firefox nur mit nachgestellten Nachrichten geprüft.
- Bekannt: Sozialform „Partner“ mit dem Wort „Gruppe“ im Auftragstext wird beim nächsten Öffnen als Gruppenarbeit gelesen.
- Rücktaste ganz vorn in einem Text mit Inhalt tut nichts (Nachricht `rand` wird nicht ausgewertet).
- Verdoppeln einzelner Elemente gibt es nicht (nur ganze Folien).
- Bei 1280 px Breite verdeckt der aufgeklappte Countdown kurz einen Teil des Gruppensymbols.
- Nicht getestet: Touch und Smartboard, Safari, ByCS-Paket in ByCS (nur geladen), echtes Ziehen aus dem Dateimanager, echtes Einfügen aus Excel und Word, tote Tasten (´ + e), PowerPoint-Datei im echten PowerPoint.
Tests: ~/austausch/Präsentationen-Editor/Tests/
