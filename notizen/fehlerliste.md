# Fehlerliste für die nächste Version

Gesammelt im Thread „Aufbau der Seite“. Umgesetzt wird erst, wenn die Lehrkraft das ausdrücklich sagt.

## Offen

18. **Vorschlag: gemeinsame Teile in einen Ordner für alle Bereiche** (vorgeschlagen 02.11.)
    Die Datenbank-Seiten (abfragen.html, datenight.html, filmdatenbank.html in `IT/datenbanken/`) binden `../excel/basis.js`/`basis.css` (Stufen, Modi, Dock) und `../python/lib/codemirror.*` ein. Sauberer wäre z. B. `pb_public/lib/` für alles, was mehrere Bereiche nutzen. Seit dem 04.11. gibt es mehrere Fächer: Der Ordner gälte dann auch für BWR-Übungen (z. B. basis.js für Stufen und Modi). Betrifft alle Excel-, Python- und Datenbank-Seiten unter `IT/`.
    Stand 04.11.: `pb_public/lib/` gibt es jetzt (aufgaben.js/.css). basis.js und codemirror liegen noch in den Bereichen.
    Stand 09.11.: Auch der neue Bereich `IT/html/` bindet `../python/lib/codemirror.*` ein (dazu eigene Modi in `IT/html/lib/codemirror-html.js`).


51. **ByCS-Lernplattform: Übungen als SCORM-Pakete mit Auswertung** (gewünscht 12.11., Branch `bycs`)
    Neuer Ordner `bycs/` mit einer SCORM-2004-ZIP je Übung (`werkzeuge/bycs-pakete.py`, nutzt `einzeldateien.py`). `pb_public/scorm.js` ersetzt im Paket `sync.js`: Stand in `cmi.suspend_data` (ersetzt beim Öffnen den Browser-Stand), Bewertung in Prozent wie in lehrer.html gezählt, jede gelöste Aufgabe als Interaktion. Keine eigene JSON-Datei: Moodle exportiert die Interaktionen selbst als CSV/Excel. Option `--scorm12` (4096 Zeichen, mit Komprimierung und Notlösung „nur Gelöstes speichern“).
    Getestet in Chromium mit nachgebauter SCORM-Schnittstelle (2004 und 1.2): Fremder Stand wird gelöscht, Stand kommt nach Neuladen zurück, Bewertung, Status, Interaktionen, Sitzungszeit, Komprimierung (305 Zufallstexte). Simuliert über `TrainerSync.event`, nicht durch echtes Lösen.
    **Offen:** Test in einem echten ByCS-Kurs (Hochladen, als Schüler lösen, Bericht/Bewertung ansehen), danach nach `main`. Später möglich: Moodle-Export in lehrer.html einlesen.

52. **Vollbild-Knopf auf allen Seiten, auch in ByCS** (gewünscht 12.11., Branch `bycs`)
    `nav.js`: Knopf rechts in der Leiste (vor Hell/Dunkel), auf jeder Seite, in Einzeldateien und ByCS-Paketen. Darf die Seite kein Vollbild (iframe ohne Erlaubnis, z. B. Moodle-Player), geht das iframe-Element im übergeordneten Fenster gleichen Ursprungs in Vollbild. Ohne Möglichkeit (iPhone) kein Knopf. Browser beenden Vollbild bei jedem Seitenwechsel, Tooltip nennt F11.
    Getestet in Chromium: Start-, Bereichs- und Übungsseiten (Excel, HTML-/Python-Kurs, BWR) ein/aus, Leiste läuft nicht über, Handybreite; nachgebauter Moodle-Player mit und ohne Vollbild-Erlaubnis. Nicht in Firefox/Safari, nicht in echtem ByCS.

53. **Großansicht neben Vollbild (für ByCS auf dem iPad)** (gewünscht 12.11.)
    `nav.js`: Läuft die Übung in einem iframe gleichen Ursprungs (Moodle-Player), gibt es einen zweiten Knopf „Großansicht“. Er legt das iframe per CSS über das ganze Fenster (fixed, z-index, Scrollen der Moodle-Seite aus); geht auch, wo Vollbild nicht klappt (iPad, Apps). Bleibt für die Sitzung an (sessionStorage `pf-gross`), Esc oder Knopf beendet und stellt den alten Stil wieder her. Auf der Webseite selbst kein Knopf (dort wirkungslos).
    Getestet in Chromium (iPad-Größe 820×1180) im nachgebauten Moodle-Player: an, nach Neuladen weiter an, Esc, an/aus, Webseite ohne Knopf. Nicht auf echtem iPad/ByCS.

64. **Töne bei Antworten** (aus Nr. 62, Design Musik)
    Eigene Option für alle Designs (Standard aus, Web Audio): kurzer Ton bei richtig/falsch. Braucht einen Schalter auf der Seite (auch in Einzeldateien und ByCS), deshalb getrennt von den Designs.

70. **Experimentelle Aufgabentypen und Szenario** (gewünscht 16.11., Branch `beta`, noch nicht auf `main`)
    Acht neue Typen in `lib/aufgaben.js`, als experimentell gekennzeichnet (`Aufgaben.EXPERIMENTELL`, `Seite.EXPERIMENTELL`, Kopfkommentar, im Baukasten eigener Abschnitt „Experimentell (β)“ und Zusatz „(experimentell)“ am Namen; für Schüler ohne Kennzeichnung):
    - `reihenfolge` (Karten ordnen: ziehen, ▲ ▼, antippen; `mono` für Codezeilen)
    - `offen` (freie Antwort, Musterlösung, Kriterien zum Abhaken; nichts wird bewertet oder gespeichert)
    - `markieren` (Wörter oder Zeilen anklicken, gesucht in `[[…]]`)
    - `verbessern` (wie die Fehlersuche in HTML/Python: Zeile anklicken → falsche Stellen anklicken, nochmal = abwählen → verbessern; Fehler als `[[falsch|richtig]]`)
    - `beschriften` (Begriffe auf nummerierte Punkte eines Bildes ziehen; Bild als data:-Adresse eingebettet, höchstens 600 kB, zählt nicht zu den 150 kB)
    - `bloecke` (Blöcke zu Formel oder Ablauf ziehen; `gleichwertig` vergleicht Formeln rechnerisch über lib/formel.js)
    - `karteikarten` (umdrehen, gewusst / nicht gewusst, Wiederholung)
    - `kreuzwort` (Gitter entsteht aus der Wortliste, immer gleich)
    Nicht experimentell: **Szenario** als Erweiterung von `chat` (`id`, `weiter`, `ende`, Entscheidungen ohne richtig/falsch); alte Chats laufen unverändert, im Baukasten Schalter „Szenario (Verzweigungen)“.
    Dazu: `lib/seite.js` prüft alle Typen (reiner Text darf „<p>“ enthalten: `Seite.ROH`), `vorlage-typen-beta.js` (Formulare, Bild hochladen und Punkte anklicken), `pb_hooks/einreichen.pb.js` (Größe mit Bildern), Skill `vibe-learning-seite-erstellen` im Branch `beta` (typen.md, pruefe.py). Neue Haken für Typen in aufgaben.js: `klick`, `eingabe`, `taste`. Beispiel mit allen Typen: `notizen/beta-typen-beispiel.json` (in „Übung erstellen“ → JSON einfügen).
    Getestet in Chromium (Einzeldatei aus dem Beispiel): jeder Typ falsch und richtig gelöst, Ziehen und Antippen, Szenario beide Zweige, alter Chat, alte Typen (Lücken mit Wortbank, Zuordnen, MC, Zahlen, Freitext), Baukasten (alle Formulare, neue Bausteine, Bild hochladen, Szenario an/aus), Handybreite dunkel ohne Querscrollen. Nicht getestet: echter Finger/Touch, Firefox/Safari, PocketBase (Speichern, Einreichen mit Bild), ByCS.
    Demoseite (gewünscht 16.11.): IT → Tools → „Demo Aufgabentypen“ (`IT/tools/demo-aufgabentypen.html`, Tool `demo-typen`), je Seite ein Typ mit Anleitung (wofür, Bedienung, Erstellen im Baukasten und im JSON) und einer Aufgabe, deren Inhalt den Typ erklärt. Erzeugt mit `node werkzeuge/demo-aufgabentypen.js` (dort ändern). `lib/seite.js`: `pre` in erzeugten Seiten mit Rahmen und Umbruch. Getestet in Chromium: Menüeintrag, alle 9 Seiten, Verbessern, Blöcke und Szenario gelöst.
    Umschalter „Design ausprobieren“ auf der Demoseite (gewünscht 16.11.): Auswahlliste mit allen Designs aus `lib/designs.js` (Titelkarten als Gruppe), schaltet mit `Designs.anwenden` um. Gilt nur auf dieser Seite und bis zum Neuladen, `pf-design` (Einstellung im Konto) bleibt unberührt, nichts wird gespeichert. Getestet in Chromium (Webseite und Einzeldatei): alle 14 Designs an, zurück auf Standard stellt Farben und Hell/Dunkel wieder her.
    Demoseite, Nachtrag 16.11.: Auf der Szenario-Seite zeigt ein Baum den Aufbau des Szenarios (verschachtelte Liste mit Linien, vom Erzeugerskript aus den Nachrichten gebaut: Antworten als Äste, ⚑ Marke, ↩ Sprung zu schon gezeigter Nachricht, ■ Ende). Das JSON-Beispiel jeder Seite ist eingeklappt. Dafür erlaubt `lib/seite.js` jetzt `details`/`summary` in Texten (auch `pruefe.py` im Skill). Getestet in Chromium: JSON auf allen 9 Seiten zu und aufklappbar, Baum stimmt mit dem Szenario überein, Handybreite.
    Szenario visuell bauen (gewünscht 16.11.): Im Formular des Lern-Chats öffnet „🗺 Szenario visuell bauen …“ ein Fenster wie der Kontenplan (`vorlage-szenario.js`, CSS `.sz-…` in uebung-erstellen.html). Links Bausteine (Nachricht, Entscheidung, Frage mit Knöpfen, Zahl, Begriff: anklicken = hinter den markierten Kasten, ziehen = an einen Anschluss), in der Mitte Kästen mit Pfeilen (Anschluss ● auf einen Kasten ziehen; Anschluss ohne Pfeil = Ende; gestrichelt = Sprung zurück oder quer), rechts Eigenschaften des Kastens (Text, Typ, Knöpfe, Ziel als Auswahlliste, Marke, Start, Löschen). Die Anordnung entsteht von selbst (Ebenen ab Start) und wird nicht gespeichert. Gespeichert wird das normale chat-Format: Reihenfolge so, dass möglichst viele Pfeile „nächste Nachricht“ sind, sonst `weiter` mit ids m1, m2 …, `ende`, `entscheidung`. Getestet: Rundlauf lesen → schreiben in Node (gleiche Wege durch den Chat, stabil, Prüfung ohne Fehler, linearer Chat bleibt unverändert); in Chromium Bausteine einfügen (Klick, Ziehen auf Anschluss), Pfeil ziehen, Auswahlliste, Typ wechseln, Löschen, Öffnen ändert nichts. Nicht getestet: Touch, schmale Fenster, sehr große Szenarien. Kein Rückgängig im Fenster (Strg+Z danach im Baukasten geht schrittweise).
    Bild des Szenarios als Bibliothek (gewünscht 16.11.): `lib/szenario.js` + `lib/szenario.css` (Modell lesen/schreiben, Kästen und Pfeile zeichnen, `Szenario.zeige(el, aufgabe)` zum Ansehen); `vorlage-szenario.js` enthält nur noch das Fenster. Die Demoseite zeigt auf der Seite „Szenario“ dasselbe Bild wie der Baukasten (ersetzt den Listen-Baum), neu gezeichnet beim Design-Wechsel. Pfeile liegen hinter den Kästen, Rücksprünge laufen eckig außen herum durch die Lücke zwischen den Spalten. Fehler behoben: Höhe der Fläche wurde zu klein berechnet. Getestet in Chromium (Webseite und Einzeldatei): 6 Kästen, 7 Pfeile, nichts überlappt, Seitenwechsel, Design-Wechsel, Handybreite; Baukasten-Fenster erneut durchgespielt.
    Nachtrag 16.11.: `verbessern` und `kreuzwort` sind auf Wunsch nicht mehr experimentell (aus `Aufgaben.EXPERIMENTELL` / `Seite.EXPERIMENTELL` genommen, Formulare nach `vorlage-typen.js`, im Baukasten unter „Aufgaben“, Skill angepasst). Experimentell bleiben: reihenfolge, offen, markieren, beschriften, bloecke, karteikarten. Die Demoseite zeigt jetzt alle Typen (20 Seiten): Multiple Choice, Zahlen, Lückentext, Zuordnen, Begriffe, Tabelle, Ja/Nein-Tabelle, Buchungssatz, Lern-Chat, Szenario, Kombi, Verbessern, Kreuzwort, Training, danach die sechs experimentellen mit Kennzeichnung in der Überschrift. Getestet in Chromium (Webseite und Einzeldatei): alle 20 Seiten laden, Zahlen, Tabelle, Ja/Nein-Tabelle, Begriffe, Kombi, Lern-Chat gelöst, Training startet; Baukasten-Leiste und die beiden verschobenen Formulare.
    Nachtrag 16.11.: Die Demoseite zeigt das Training auf vier Seiten mit allen Optionen (23 Seiten insgesamt): feste Runde mit mehreren Versuchen und `ziel` (Szenarien mit allen Formen von `werte`, `bedingung`, `runden`, `einheit`, `{=…}`), endlos auf Zeit mit Auswählen (`zeit`, `falsch`), Vokabeln (`woerterbuch`, `richtung`, `tippfehler`, mehrere richtige Antworten), Stufen mit eigener Antwortform und Zeit (`zeit: null`). Getestet in Chromium (Webseite und Einzeldatei): Runde 6 von 6 mit zweitem Versuch, Serie auf Zeit und Ablauf der Zeit, Vokabeln mit Tippfehler in beiden Richtungen, fünf Stufen mit der jeweils richtigen Antwortform und Zeit.
    **Offen:** Rückmeldung aus dem Unterricht; danach je Typ entscheiden, ob er nach `main` kommt. Bekannte Grenzen: lange Listen zum Ziehen erschweren am Handy das Scrollen; Kreuzworträtsel am Handy mit Bildschirmtastatur ungetestet; `verbessern` trennt Stellen nur an Leerzeichen und Klammern.

71. **Baukasten: Ablegen auf „Aufgabe hierher ziehen“ und eine Marke zwischen zwei Aufgaben** (gemeldet 16.11., Branch `beta`)
    Ursache: Beim Loslassen wurde `bk-zieht` entfernt, bevor das Ziel bestimmt war. Damit verschwanden die Zonen „Teil 2 anhängen“, die Karten schrumpften, und unter dem Zeiger lag etwas anderes als angezeigt (die Zone am Ende wurde verfehlt, „Teil 2 anhängen“ fügte nur ein). Zusätzlich verschob sich die Liste schon beim Beginn des Ziehens.
    `vorlage-editor.js`: Ziel wird vor dem Ausblenden bestimmt; Lücken zwischen Aufgaben und die freie Fläche des Schritts zählen als Ablagestelle (nach der Höhe des Zeigers); statt zwei Strichen an den Karten gibt es eine Marke `.z-marke` genau zwischen den Nachbarn (auch bei Teilen einer Kombi und Zeilen im Formular); am Fensterrand rollt die Seite mit. CSS: Die Zone „Teil 2 anhängen“ liegt beim Ziehen über der rechten unteren Ecke der Karte, nichts verschiebt sich mehr.
    Getestet in Chromium: Baustein und vorhandene Aufgabe auf die Zone am Ende, in die Lücke, vor die erste Aufgabe, untere Hälfte von Karte 1 und obere Hälfte von Karte 2 (dieselbe Marke, dasselbe Ergebnis), „Teil 2 anhängen“ ergibt eine Kombi, Zeilen umsortieren. Nicht getestet: Touch, Mitrollen bei langen Listen.

79. **Python: Roboter-Garten (Prototyp)** (gewünscht 09.12., Branch `beta`, noch nicht auf `main`)
    Rätselumgebung zu IT 2.6.1, Konzept in `~/austausch/Python-Roboter Konzepte.md` (Konzept A Gartenroboter, englische Befehle, for erst am Ende). Seite `IT/python/roboter.html`, alles in der Seite (Rätsel als Daten in LEVEL). 19 Rätsel in 8 Stufen: Reihenfolge (Zeilen sortieren), Sequenz, if/else/elif, while True vorgegeben (Spiel stoppt bei Ziel), while True selbst, while mit Bedingung (Programm muss selbst enden, Zähler mit print), Funktionen (ohne/mit Parameter, mit return), for. Ab if Zufallsgärten: nach dem sichtbaren Lauf wird still in 10 weiteren Gärten geprüft, ein fehlschlagender Garten lässt sich anzeigen. `move(n)` fährt n Felder (gewünscht 09.12., jedes Feld einzeln animiert; 7b deshalb mit eigener Funktion `harvest_row(n)` statt `go(n)`). Schritt (F10), Pause, Stopp, Tempo, aktuelle Zeile markiert, Fehlerzeile rot, Sterne nach Zeilenzahl.
    Getestet in Chromium: Musterlösungen aller Rätsel in 15 Gärten, falsche Lösungen scheitern, Ausführen/Schritt/Weiter über die Oberfläche. Offen: Kommode einbinden, Touch beim Sortieren (▲▼ geht), Eintrag in katalog.js nur auf beta.

80. **Python-Editor: Zahnrad-Menü, Debugger mit Stopppunkten, Vorschläge, Anordnung** (gewünscht 09.12., Branch `beta`)
    Werkzeugleiste aufgeräumt: Kommode („Variablen als Kommode“), Blöcke („Zu Blöcken wechseln“ zeigt erst dann den Schalter), Debugger und „Beispiel laden“ stehen im Zahnrad (im Blockmodus unten links). „Terminal leeren“ ist der Knopf „Leeren“ unten rechts im Terminal. Debugger-Zeile unter der Werkzeugleiste (Schritt F10, Weiter F8, Abspielen, Tempo), erscheint auch, sobald ein Stopppunkt gesetzt ist oder das Programm anhält. Stopppunkte per Klick auf die Zeilennummer; „Ausführen“ läuft dann bis zum Stopppunkt ohne Kommode-Animation (`Kommode.lauf` Option `frei`). Strg+L markiert die Zeile, weiteres Strg+L nimmt die nächste dazu. Vorschläge beim Tippen (Option): CodeMirror-Addon show-hint (`lib/codemirror-hint.js/.css`, 5.65.16, MIT) mit eigenen Python-Vorlagen (`while |:` setzt den Cursor vor den Doppelpunkt), Namen aus dem Programm und Methoden nach `random.`, `math.` usw.; Tab übernimmt, Enter bleibt neue Zeile. Anordnung untereinander/nebeneinander, Editor und Terminal füllen das Fenster (Impressum darunter). Standard: alle Haken aus (auch für alte Stände mit py-kommode oder py-modus = bloecke; ohne Haken bei Blöcke startet der Editor mit Python, die Blöcke bleiben gespeichert).
    Getestet in Chromium (Webseite und Einzeldatei): Optionen und Speichern über Neuladen, Stopppunkt + Weiter mit Kommode, Strg+L, Vorschläge, Blöcke ein/aus, Leeren. Nicht getestet: ob ein echter Browser Strg+L an die Seite durchlässt (in Chromium headless ja), Touch.

81. **Python-Editor: Turtle als eigene Ansicht, Option ganze Breite** (gewünscht 09.12., Branch `beta`)
    Turtle stand bisher neben dem Text im Terminal (feste Größe 300–480 px): untereinander abgeschnitten und vom Knopf „Leeren“ verdeckt, nebeneinander blieb für den Text kaum Platz. Außerdem wurde die Größe erst nach dem Start gesetzt, deshalb lag der Mittelpunkt bei (200, 200) statt in der Mitte. Jetzt: Bei Programmen mit turtle erscheint im Terminal-Kopf der Umschalter Text | Turtle, die Zeichnung füllt die ganze Fläche (Größe vor dem Start gesetzt). input() und Fehler schalten auf Text, nach der Eingabe zurück zur Turtle; neue Ausgaben während der Turtle-Ansicht zeigen einen Punkt an „Text“. Zahnrad: „Ganze Bildschirmbreite nutzen“.
    Getestet in Chromium: beide Anordnungen, input() mit Turtle, Stopp bei langsamer Zeichnung, Programm ohne turtle, Breite über Neuladen. Nicht drin: Turtle im Vollbild der Kommode.

## Erledigt

82. **Nachtschicht (Spiel): Python-Spiel im Spukhotel** (gewünscht 17.12., Demo mit 2 Stockwerken)
    `IT/python/nachtschicht.html`, Technik in `IT/python/nachtschicht/` (welt, gehirn, bild, ton, spiel). Idee „Endboss“ aus `~/austausch/Python-Spiel Ideen`: Man programmiert den Geist, andere spielen den Nachtportier mit Pfeiltasten und Staubsauger. Fertig: Empfang (Reihenfolge), Flur (if/else); vier weitere Stockwerke sind als „wird renoviert“ gesperrt. Texturen sind Platzhalter (`NachtBild.TEXTUREN`, je Eintrag `src` setzen). Noch nicht auf Schulrechnern getestet.
    Umbau 17.12. nach Rückmeldung (Kampf gegen echte Gegner trägt nicht): Jetzt allein gegen den Azubi. Er muss überleben, der Geist darf nicht eingesaugt werden; Punkte, 9 Boni, Highscore, Sterne. Kraft-Regel: Pause nur sicher, wenn er liegt oder Angst hat. Azubi leidet sichtbar (Pflaster, blaues Auge, Nasenbluten, Verband, Schlinge, Humpeln, Heulen; Schalter „Ohne Blut“). Pfeiltasten-Modus entfernt.
    Dazu: Reiter „So denkt der Azubi“ zeigt sein Verhalten als Python (NachtWelt.SKRIPT, bei Regeländerungen mitpflegen), die gerade geltende Zeile leuchtet. Sterne 1–3 nach Programmlänge, sobald die Schicht das Punkteziel schafft; Highscore getrennt. Alter Pfeiltasten-Kampf versteckt mit #duell, kein Designelement mehr.
    18.12. Stockwerk 2 „Flur im 2. Stock“ (Variablen, Idee der Lehrkraft): Kind auf dem Dreirad child(feld) erschreckt ihn (30 Nerven), PUFF, er taucht gegenüber auf (place = 10 - place, steht in seinem Programm). Bausteine brick(feld) bleiben liegen und kosten ein Herz, wenn er hineintritt. Ersetzt den gesperrten Speisesaal (while True kommt schon im Flur). Kürzeste Lösung mit Variable 7 Zeilen = ★★★, fest eingetippte Felder brauchen 9.
    21.12. Das Dreirad-Stockwerk vom 18.12. ersetzt (Rückmeldung: „wirklich schlecht“). Jetzt programmiert man **das Kind selbst**, Hotel isometrisch (`kind.js` Regeln in Takten, `kindbild.js` Bild): Azubi sitzt an der Rezeption, geht Geräuschen nach, sieht nur geradeaus (Wände verdecken, sein Blick schimmert). „Unmöglich“: Er hatte das Kind fast, schaut in eine andere Richtung und sieht es dort wieder → erstarrt, flieht zur Rezeption (über Bausteine). Befehle teleport(zimmer), squeak, laugh, spin_head, brick, say, wait; Fühler porter_distance, porter_sees_me, porter_hearts. Stockwerk 2 „Altbau“ (Orte in Variablen, mitte = mitte + 2), Stockwerk 3 „Ringflur“ (Rundgang wechselt die Richtung → vorne/hinten tauschen). Töne: Quietschen, Kinderlachen mit Echo, Knacken, Schreckakkord, Spieluhr. Wäscherei usw. jetzt 4–7. Balance per Node-Simulation: Lösungen ohne Variablen höchstens ~1450 Punkte, Ziele 2300 / 1800.
    Später (Idee der Lehrkraft, noch nicht gebaut): Geist und Statue programmieren, der Azubi springt zwischen beiden hin und her, vorhersehbar. Im Aufzug als „Galerie“ gesperrt.

### Version vom 03.12.

78. **Tools: Abschrift-Vorlage** (gewünscht 03.12.)
    Neue Seite `IT/tools/abschrift.html` (Tool `abschrift`, Gruppe Arbeitsblätter) mit Bibliothek `abschrift.js`. Text eingeben → A4-Vorlage wie 10-Minuten-Abschrift/Fit-for-IT-Übungsblätter: Courier New 12 pt, Umbruch auf feste Zeichenzahl, Anschläge kumuliert (BSLS: jede Taste, Großbuchstabe 2, Zeilenende 1, oder Zeichen) und Zeilennummern links/rechts mit Farben, Abschnitte mit Balken (Nummer, Titel, Zusatz, Bild), Blöcke Fließtext/Übungszeilen/Zwischenüberschrift/Aufgabentext, Logo, Fußzeile mit {seite}/{seiten}, Seitenumbruch. Export PDF (eigener PDF-Schreiber, Standardschriften), HTML, Drucken, JSON; JSON-Import ersetzen/anhängen; Prompt-Generator für KI-Texte im Import-Format.

### Version vom 01.12.

77. **Excel: WENN verschachtelt** (gewünscht 01.12.)
    Neue Seite `IT/excel/wenn-verschachtelt.html` (Tool `wennv`, Katalog-Stufe „Übung“). Jede Verzweigung im Struktogramm hat eine Farbe, die zugehörige WENN-Funktion in Blöcken, Formel und Live-Vorschau dieselbe. Eigener Aufgabentyp `wennbaum` nur in der Seite: große Blöcke (ganze WENN), mittlere (Hülle, Prüfung, Werte; Hülle färbt sich nach ihrer Stelle), kleine (Prüfung aus Zelle, Zeichen, Wert), Struktogramm füllen, Freitext mit Hinweisen (Struktogramm, Live-Farben, Cursor-Ort, Klammern, Fall mit grünem Weg) und ohne Hinweise (nur Text). Geprüft wird das Ergebnis an Testwerten um alle Grenzen, gleichwertige Formeln zählen.
    Erarbeitung 8 Schritte mit „Probier's aus“ (Weg im Struktogramm, Formel blass), Übung 10 Aufgaben (Blöcke → Freitext ohne Hinweise), Endlos einfach (2 WENN) und mehrfach (3–4 WENN, auch in beiden Zweigen) mit je 5 Stufen.
    Getestet in Chromium: 600 Zufallsaufgaben (Musterlösung besteht die Prüfung), Ziehen und Antippen in Schritt 2/3, Struktogramm füllen, Freitext (fehlende Klammer, falscher Fall, gleichwertige Lösung), Endlos-Stufen, Handybreite dunkel ohne Querscrollen. Nicht getestet: echtes Tablet/Handy, Firefox/Safari, PocketBase, ByCS.

### Version vom 30.11.

76. **BWR 9 Finanzierung: Kredittabellen** (gewünscht 30.11.)
    Neue Seite `BWR/9II/finanzierung/kredittabellen.html` (Tool `kredittab`, Katalog-Stufe „Übung“). Erarbeitung: je Darlehensart ein Schritt, erst die gleichbleibenden Felder markieren (Abzahlung: Tilgung, Annuität: Rate, Fest: Restschuld am Jahresanfang und Zinsen; Tilgung/Rate/Restschuld Ende vor dem letzten Jahr dürfen mit), dann die Tabelle mit eingetragenen Konstanten ausfüllen, Überblick. Übung: 6 feste Aufgaben (Art in der Angabe, Art aus der Angabe ablesen, Art aus drei Tabellen). Endlos: 5 Flammen an-/abwählbar, anfangs alle an (Art aus Tabelle, Angabe + Tabelle teils gegeben, wenig Angabe, nur Tabelle mit Zinssatz, nur Angabe). Rechenkern mit dem Arbeitsblatt „Kredittabellen berechnen“ verglichen (80.000 €/4 %/4 J., 36.000 €/4,5 %/4 J., 20.000 €/5 %/3 J.), 5.000 Zufallspläne ohne Fehler.
    `lib/aufgaben.js`: neuer experimenteller Typ `bereich` (Zellen markieren wie in Excel: Ziehen = Rechteck, Klick, Spaltenkopf; `{m:true}` / `{m:'egal'}`), neuer Typ-Haken `zeiger`; `Aufgaben.endlos` mit `auswahl:true` (Flammen als Schalter, Rekord je Auswahl); `Aufgaben.sequenz` mit `modus`/`stufe` (zweite Sequenz als Übung). Dazu `lib/seite.js`, Baukasten-Formular (`vorlage-typen-beta.js`), Demoseite (Seite „Bereich“), Skill (typen.md, pruefe.py).
    Getestet in Chromium: Erarbeitung alle drei Darlehensarten (falsch markiert → rot, Ziehen, Spaltenkopf, Tabelle), Übung 6/6, Endlos jede Stufe einzeln (je 4 Aufgaben) und 1+3+5 gemischt, Rekord nach Neuladen; Touch-Ziehen in Handybreite dunkel (Tabelle passt in die Breite, kein Querscrollen); Endlos von Effektiver Zinssatz, Zinsrechnung, Kalkulationen unverändert; Demoseite und Baukasten-Formular. Nicht getestet: echtes Tablet/Handy, Firefox/Safari, PocketBase, ByCS.

### Version vom 24.11.

75. **Python-Editor: Programmieren mit Blöcken (Jgst. 7)** (gewünscht 24.11., „Weg 2 mit Blockly, Jahrgangsstufe 7, ohne Bühne, als Toggle“)
    Schalter „Blöcke“ im Python-Editor (`py-modus`). Blockly 13.5.0 (Apache-2.0) liegt unverändert in `IT/python/lib/blockly/`, mit deutscher Sprachdatei, Darstellung `zelos` wie bei Scratch (der Name Scratch wird nicht verwendet). Neue Bibliothek `IT/python/lib/bloecke.js` mit den Blöcken nach Lehrplan 1.2: wenn ▶ angeklickt, setze, ändere um, sage, frage … und speichere die Antwort in, wiederhole … mal, wiederhole solange (Anfangsbedingung), falls … dann (sonst), + − · :, < > =, und/oder/nicht, Zufallszahl, verbinde. „Neue Variable“ wie bei Scratch, und „frage“ gibt es erst, wenn eine Variable existiert.
    Die Blöcke werden zu Python übersetzt: Antworten von „frage“ werden zur Zahl, wenn möglich; Hilfsnamen mit `_` zeigt die Kommode nicht; Umlaute im Namen werden für Python umgeschrieben, auf dem Post-it steht der Originalname. `Kommode.lauf` hat dafür die Optionen `halt`, `namen` und `bloecke` (Texte ohne Zeilennummern, „Der Computer schaut …“). Der aktuelle Block pulsiert gelb, ein fehlerhafter Block wird rot umrandet, und die Fehlermeldung ist für Kinder umformuliert. „Python anzeigen“ zeigt den erzeugten Code. Im Vollbild stehen die Blöcke (größer) links. Speichern und Öffnen als `.bloecke.json`. Beispiele: Hallo Welt, Begrüßung, Zählen, Sparen, Zahlenraten. Der Python-Code des Editors bleibt getrennt (`py-code` und `py-bloecke`).
    Änderung 24.11. („wenn ich zwischen Blöcken und Code wechsle, kommt nicht derselbe Code“): Der Schalter wandelt jetzt um. Blöcke → Python ersetzt den Code im Editor durch den erzeugten (Strg+Z holt den alten zurück). Python → Blöcke nutzt den Parser von Skulpt (`Bloecke.ausPython`) und versteht Zuweisungen, `+=`/`-=`, `input`/`int(input())`, `print` (mehrere Werte werden zu „verbinde“), f-Strings, `for … in range(n)` (ohne die Zählvariable zu benutzen), `while`, `if/elif/else`, `<= >= !=` (über „nicht“) und `random.randint`. Bei anderem Code (Listen, def, break, `while True` …) kommt eine Nachfrage mit Zeile und Grund; die Blöcke bleiben dann unverändert. Ist nichts geändert, bleibt die Anordnung der Blöcke erhalten. Rundlauf Blöcke → Python → Blöcke ergibt bei allen Beispielen denselben Code.
    Getestet in Chromium: alle Beispiele übersetzt, Schrittmodus mit Eingaben und Umlaut-Variable, Fehler ohne Wert, fehlender Startblock, Vollbild hin und zurück, neue Variable über das Blockly-Fenster, hell/dunkel, Python-Modus unverändert (Regressionstests), Einzeldatei. Nicht getestet: Touch/Tablet (Ziehen mit dem Finger), Firefox/Safari, PocketBase, ByCS.

74. **Excel: Seite NICHT entfernt** (gewünscht 24.11.: „war nicht gut und keine gute Idee“)
    `IT/excel/nicht.html` gelöscht, Eintrag in `katalog.js` entfernt, Einzeldatei und ByCS-Paket weg. `wennbau.js` und `uo-szenarien.js` bleiben für UND/ODER, nur die Kopfkommentare sind angepasst. Gespeicherter Fortschritt zu `nicht` bleibt in alten Browsern/PocketBase liegen, wird aber nirgends mehr angezeigt.

73. **Python-Editor: Variablenmodell „Kommode“ und schrittweise Ausführung** (gewünscht 24.11.)
    Neue Bibliothek `IT/python/lib/kommode.js` + `kommode.css`. Jede Variable ist eine Schublade mit Post-it (Name) und Schiefertafel (Wert, Datentyp klein, Text in "…"). Anlegen = Post-it aufkleben und Tafel beschreiben, neuer Wert = Tafel putzen (Schwamm) und neu beschreiben, Verwenden = auf die Tafel schauen (Auge). `Kommode.lauf` nutzt den Debug-Modus von Skulpt (Halt vor jeder Zeile, `Sk.delay` an Schleifenköpfen) und zeigt pro Zeile die Teilschritte: erst lesen, dann putzen/schreiben. Dazu kommt die letzte Prüfung der while-Bedingung als eigener Schritt, und bei for wird der nächste Wert dem Schleifenkopf zugeordnet.
    `editor.html`: Schalter „Variablen“ (gespeichert in `py-kommode`, Tempo in `py-kommode-tempo`), Kommode klein oben rechts im Editor (einklappbar), ⤢ öffnet ein Vollbild-Fenster mit Code, Kommode und Terminal (input() geht dort auch). Schritt (F10), Abspielen/Pause und Tempo. Normales „Ausführen“ zeigt am Ende den Endzustand, auch nach einem Fehler.
    Grenzen: Lokale Variablen in Funktionen werden nicht gezeigt (Hinweis im Satz unter der Kommode). Listen erscheinen als Text auf der Tafel. Umlaute in Namen kann Skulpt ohnehin nicht.
    Getestet in Chromium (Webseite und Einzeldatei): Zuweisungen, `x = x + 1`, `+=`, for, while mit Ende, while True mit break und input(), Funktion, Fehler, Stopp mitten im Schritt, Vollbild hell/dunkel. Nicht getestet: PocketBase, Touch, ByCS-Paket in ByCS, Firefox/Safari.
    Änderung 24.11. (schöner animiert): Die Schubladen sind zu, man sieht nicht hinein. Zum Lesen oder Schreiben fährt die Schublade mit Schwung auf (die Front kommt nach vorn, das Innere mit Boden wird sichtbar, das Post-it wackelt). Die Tafel liegt flach darin und stellt sich zum Lesen oder Schreiben auf. Danach legt sie sich wieder hin, und die Schublade geht zu. Neu sind außerdem Holzmaserung (SVG-Rauschen), Sockel, Füße, Schatten, Post-it mit Eselsohr, ein blinzelndes Auge und Kreidestaub. Ein Klick (oder Enter) auf eine Schublade öffnet sie, ein zweiter schließt sie; selbst geöffnete Schubladen bleiben bei Programmschritten offen. Alle Bewegungen richten sich nach dem Tempo (`--t`).
    Fehler behoben: Beim Schließen lag kurz die Schublade darunter über dem Post-it (z-Index jetzt verzögert zurück).
    **Später:** Seite `variable.html` zur Erarbeitung und Übung, die die Bibliothek mitnutzt.

### Version vom 19.11.

72. **BWR Gesamt: Seite Kalkulationen** (gewünscht 19.11.)
    Neue Stufe `gesamt` (Fach-Menü „Gesamt“) mit Bereich `kalkulation`, Tool `kalk` (`BWR/gesamt/kalkulation/kalkulationen.html`). Erarbeitung in 8 Schritten: Überblick (vorwärts/rückwärts/Differenz, Korrekturregeln der ISB-Handreichung) → Einkaufskalkulation vorwärts, rückwärts, Differenz (gesucht: Rabatt in € und %) → Verkaufskalkulation vorwärts, rückwärts, Differenz (gesucht: Gewinn in € und %) → Zusammenfassung; je Schritt Beispiel mit Schema und Nebenrechnungen, Übung als Tabelle (Typ tabelle), dazu Fachbegriffe ziehen und MC zum verminderten/vermehrten Grundwert. Schema mit Prozent-Treppe, Einheit € im Kopf, jeder Schritt auf Cent gerundet.
    Änderung 19.11.: Aufgaben eines Schritts als Kombi nacheinander – erst Schema bauen (Fachbegriffe ziehen) bzw. Rechenweg wählen, erst danach erscheint die komplette Kalkulation.
    Endlos: eine Stufe, Kalkulationen per Kästchen wählbar (gemischt, gespeichert in `kalk-auswahl`). Weitere Kalkulationen: Eintrag in `KALK` + Schritt in `SCHRITTE`, die Auswahl entsteht von selbst.
    Getestet in Chromium: je 500 Zufallsaufgaben pro Kalkulation nachgerechnet, alle Übungen der Erarbeitung (falsch erkannt, richtig gelöst), Endlos mit Teilauswahl, dunkel, Handybreite. Nicht mit PocketBase, nicht auf Touch-Geräten, ByCS-Paket nicht in ByCS.

### Version vom 14.11.

69. **Eigene Seiten einreichen, als „eigener Code“ markiert** (gewünscht 14.11.)
    Übung erstellen → Herunterladen / Einreichen: für angemeldete Lehrkräfte „Eigene Seite mit eigenem Code einreichen“ (Quellseite .html hochladen, z. B. aus dem Skill vibe-learning-seite-erstellen). `Seite.eigeneSeite` (lib/seite.js) prüft nur die eingebundenen Dateien (nur Bausteine aus pb_public, keine externen, keine Einzeldatei) und passt Pfade und data-trainer an den Bereich an. pb_hooks/einreichen.pb.js nimmt `html` statt `json`; der Pull Request heißt „⚠️ Eigener Code – Neue Übung: …“, hat oben eine Warnung (Script-Blöcke, Zeilen) und bekommt das Label `eigener-code` (falls das Token es darf). Getestet mit VIBE_GITHUB_DRYRUN, nicht gegen GitHub.

68. **IT: Bereich Grundlagen mit Zahlensystemen (Jgst. 6)** (gewünscht 14.11.)
    Neuer Bereich `IT/grundlagen` (erster Reiter in IT), Seite `zahlensysteme.html` (Tool `zahlensysteme`): Einführung (Stellenwerte im Dezimalsystem, Strom an/aus), Übung Dezimal, Binärsystem mit Bits zum Anklicken (Lampen, Summe live), Merkkästen zum Umrechnen (Werte der Einsen addieren; größten passenden Stellenwert abziehen), Übung Binär, Hexadezimalsystem (A–F, 16er-Stelle, 4 Bit = 1 Hex-Ziffer, Farben in HTML), Übung Hex, Endlos-Modus mit vier Stufen: Auswählen, Auswählen auf Zeit, Eintippen, Eintippen auf Zeit (zufällig dezimal↔binär bis 63, dezimal↔hex und binär↔hex bis 255; Ablenker ±1, ±2, ein Bit, Ziffern vertauscht; Eingabe mit führenden Nullen, Kleinbuchstaben, 0x).
    - `lib/aufgaben.js` Training: je Stufe eigene `antwort` und `zeit`, eigene Aufgaben über `stufe.neu({mc})` (nur Seiten mit Code). `lib/seite.js` und Skill (pruefe.py, typen.md) prüfen `antwort`/`zeit` je Stufe auch im JSON.
    - `Englisch/englisch.css` wird `lib/basis.css` (für handgebaute Seiten aller Fächer, gleich mit BASIS_CSS in lib/seite.js).
    - Endlos-Modus: Schalter Dezimal / Binär / Hexadezimal (mind. zwei an, gemerkt in `zahlensysteme-systeme`); es kommen nur Umrechnungen zwischen eingeschalteten Systemen.
    - Bestleistung je Kombination getrennt: `training.variante()` in lib/aufgaben.js (Ereignis `af-variante` setzt aufs Startbild zurück); alle drei Systeme = bisherige Bestleistung.
    - „Advanced“ (aufklappbar unter den Schaltern): beliebige Basen 1–32 als Raster, gleiche Auswahl wie die Schalter. Basis 1 = Unär (Einsen in Fünfergruppen), größte Zahl mit Unär 20, mit Binär 63, sonst 255; kleinste Zahl = kleinere Basis (sonst sähe sie in beiden Systemen gleich aus). Ablenker allgemein (±1, ±2, ± Basis, Bit, Ziffern vertauscht).
    Getestet in Chromium (Server und Einzeldatei): Bits, Übungen richtig/falsch, alle vier Endlos-Stufen (je 6 richtig, Zeitbalken nur in 2 und 4), Fehler beendet Serie, 300 erzeugte MC-Aufgaben mit 4 verschiedenen Antworten; Vokabel-Demo und Vokabeltrainer weiter in Ordnung.

67. **Design im Kontomenü mit Untermenü** (gewünscht 14.11.)
    sync.js: statt Auswahlliste „Design ›“ mit Untermenü aller Designs, darin „Titelkarte ›“ mit Farbfeldern (wie in Übung erstellen). Öffnet nach links (Menü steht am rechten Rand), bis 760 px Breite eingerückt im Menü. Maus (Darüberfahren), Tippen, Esc.
    Getestet in Chromium mit nachgebautem Server (Anmeldung simuliert): Auswahl, Neuladen mit gewähltem Design, zurück auf Standard, Handy. Nicht mit echtem PocketBase.

66. **Vokabeltrainer für Schüler** (gewünscht 14.11.)
    `Englisch/vokabeltrainer.html` (Tool `vokabeltrainer`; zuerst in Stufe 1/Wortschatz, auf Wunsch für alle Jahrgangsstufen ins Fach verschoben: katalog.js kennt dafür `tools` am Fach, nav.js zeigt sie im Fach-Menü unter den Stufen und auf der Fachseite unter „Für alle Jahrgangsstufen“): 1 Eintragen (Tabelle, Enter springt weiter, neue Zeile entsteht von selbst, Sprachen benennbar und tauschbar, Liste einfügen aus Excel/Quizlet mit Tab, ;, = oder „ - “, Beispiel laden, leeren) → 2 Modus wählen (Richtung, Schreiben/Auswählen ab 4 Paaren, einmal alle/Endlos-Serie, ohne/auf Zeit, beim Schreiben Tippfehler und zweiter Versuch) → 3 Üben („Los geht’s!“, dann Aufgaben.training aus lib/aufgaben.js). Liste und Modus im Browser gespeichert (mit Anmeldung auf dem Server, Datenschutz ergänzt), Bestleistung je Modus. Grundaussehen aus `lib/basis.css` (zuerst als Englisch/englisch.css angelegt).
    Getestet in Chromium (Server und Einzeldatei, auch Handybreite): Tippen mit Enter, Einfügen (vier Trennzeichen, Zeile ohne Trennung wird übergangen), Löschen, Auswählen auf Zeit (6 von 6), Schreiben, Neuladen behält Liste und Modus. Nicht mit PocketBase.

65. **Fach Englisch mit Vokabel-Demo** (gewünscht 14.11.)
    Neues Fach `Englisch` mit den Jahrgangsstufen 1–5 (`pb_public/Englisch/1` … `/5`, Übersichtsseiten, katalog.js). Stufen 2–5 noch ohne Bereiche. In Stufe 1 Bereich „Wortschatz“ (`wortschatz-1`) mit „Vokabel-Demo“ (`vokabel-demo`): 50 Grundwörter in fünf Themen (Familie, Schule, Tiere, Essen, Farben und Zahlen), erzeugt mit lib/seite.js aus Aufgaben-JSON: Wortliste, Anklicken (Englisch → Deutsch, Runden zu 10, Thema über die Stufen), Schreiben (Deutsch → Englisch, Tippfehler zählen, auch „Alle 50“), gemischt auf Zeit (endlos, Bestleistung). `werkzeuge/einzeldateien.py` kennt das Fach (Einzeldatei und ByCS-Paket).
    Getestet in Chromium: Fach-, Stufen- und Bereichsseiten, alle Übungsteile auf dem Server und als Einzeldatei; nicht mit PocketBase (Speichern, Lehrerbereich).

62. **Weitere Designs** (vorgeschlagen 13.11., umgesetzt 14.11.)
    In `lib/designs.js` 12 neue Einträge (gemeinsame Bausteine `grund`, `schrift`, `flamme`, `eigene`, `ausruf`). Eigene Flammenform nur, wo sie passt; sonst bleibt die Flamme und wird im Stil gezeichnet.
    - Comic (`comic`): Rasterpunkte, dicke Konturen mit hartem Schatten, Rückmeldung als Sprechblase mit „ZACK!“, Flamme mit dicker Kontur. Schriften eingebettet (Bangers, Comic Neue; OFL, ca. 80 KB, nur in Seiten mit diesem Design).
    - Titelkarte (`titelkarte-pink`, `-rosa`, `-mint`, `-senf`, `-himmelblau`, `-bordeaux`; am 14.11. auf Wunsch alle im Stil der Kapitelkarten in `~/austausch/titelkarten`, die erste Serifen-Fassung ersetzt): farbiges Raster, weiße Karte mit cremefarbenen Querstreifen, fette geometrische Versalien (Jost eingebettet, OFL, ca. 28 KB), Briefmarke mit Zähnung schräg an der Ecke (eigenes Motiv), Farbbalken oben an den Karten, Akzentfarbe je Hintergrund. Im Design-Menü als Untermenü „Titelkarte ›“. Hintergrund umschaltbar (14.11., gewünscht): der Hell/Dunkel-Knopf wechselt zwischen Punkten in der Farbe auf Cremeweiß (hell) und dem Raster (dunkel); Seiten ohne diesen Knopf (Einzeldatei, ByCS) bekommen vom Design einen runden Knopf ◐ oben rechts. Die Karten bleiben in beiden Fällen hell.
    - Secondhand (`secondhand`): Sakko-Karo mit blauen und roten Linien, Karten/Antworten als Preisetiketten mit Loch, Knöpfe mit Steppnaht, Zeitbalken als Maßband, Flamme gesteppt.
    - Trattoria (`trattoria`): karierte Tischdecke, Speisekarte (N°, gepunktete Linien, Ornamente), „Perfetto!“.
    - Chemielabor (`chemielabor`): Millimeterpapier, Laborblatt, Reagenzgläser als Stufen, Zeitbalken als Messzylinder.
    - Videothek/Kino (`kino`): Filmstreifen an beiden Rändern, Antworten als DVD-Hüllen, Filmklappen als Stufen (klappen, wenn aktiv). Immer dunkel.
    - Candy Factory (`candy`): Zuckerstangen-Rahmen, laufender Zuckerstangen-Zeitbalken, Lollipops als Stufen.
    - Musik (`musik`): Notenpapier, Knöpfe als Klaviertasten, Noten als Stufen.
    Alle mit festem Hell/Dunkel-Modus. Skill (SKILL.md, pruefe.py) ergänzt. Getestet in Chromium mit einer Testübung (Info, MC, Zahlen, Zuordnen, Chat, Training mit Stufen, Vokabel-MC) und als Konto-Einstellung auf einer Excel-Seite; nicht in Firefox/Safari, nicht auf dem Handy.

### Version vom 13.11.

63. **Designs: Unterbau + Kommandozeile** (gewünscht 13.11.)
    Neu `lib/designs.js`: Design = CSS unter `html[data-design]` (überschreibt die Farbvariablen), Flammen-Vorlage (`window.PF_FLAMME`, genutzt von `aufgaben.js` und Excel `basis.js`), fester Hell/Dunkel-Modus (dann kein Knopf). Erstes Design „Kommandozeile“: schwarz, grüne Monospace-Schrift, Scanlines, `~/ `-Titel mit blinkendem Cursor, `> `-Aufgaben, `[ Knöpfe ]`, Flammen als `[1]`, gestrichelter Zeitbalken, immer dunkel.
    - Aufgaben-JSON: `"design": "kommandozeile"` (oben), `Seite.pruefe` kennt die Designs, `seiteHTML` bettet CSS ein (Vorschau, Download, ByCS, Einreichen). Editor: Auswahl „Design“ neben „Vorschau“ (auch im JSON-Modus). Skill (SKILL.md, pruefe.py) ergänzt.
    - Angemeldete: im Konto-Menü „Design“ mit Hinweis „Experimentell – nicht alle Übungen sind dafür gebaut. Gilt auf diesem Gerät.“ (localStorage `pf-design`, nav.js lädt designs.js nach; Seiten mit eigenem Design behalten es; beim Abmelden zurück auf Standard). Datenschutz ergänzt.
    Getestet in Chromium: Editor-Auswahl → JSON, Vorschau mit Training (Flammen, Zeitbalken), MC, Zahlen, Zuordnen, Buchungssatz, Lückentext; mit PocketBase (leere Testdatenbank, vorgetäuschte Lehrersitzung): Menü, Wechsel, BWR-Erarbeitung, Excel WENN, SQL, Startseite, Abmelden setzt zurück. Nicht auf Touch-Geräten, nicht mit echter Schüleranmeldung.

61. **Training: Eingabe ließ sich in der Vorschau nicht bestätigen** (gemeldet 13.11.)
    Die Vorschau von „Übung erstellen“ läuft im iframe mit `sandbox="allow-scripts"`; dort schickt der Browser kein `<form>` ab, Enter und „OK“ taten nichts (heruntergeladen ging es). Jetzt ohne Formular: Enter im Feld und Klick auf „OK“ direkt verdrahtet – geht auch in anderen abgeschotteten Einbettungen (z. B. Moodle). Getestet in der Vorschau und als Einzeldatei.

60. **Training: Aufgaben auf Zeit und/oder endlos, im Aufgaben-JSON und im Editor** (gewünscht 13.11.)
    Schritt mit `"training"` statt `"aufgaben"` (Format im Kopf von `lib/seite.js`): Antwort eintippen oder Multiple Choice; `anzahl` (Runde mit Ergebnis + Bestleistung) oder endlos (Fehler beendet die Serie, Bestleistung); `zeit` {start, schritt, min} unabhängig davon (Balken läuft ab); `versuche` (Standard aus); optional `stufen` (Flammen). Inhalt: Zahlen-Szenarien (Werte als Bereich/Schritt/Liste/Formel, Bedingung, Lösung, Runden, Einheit, typische falsche Antworten) oder Wörterbuch (Sprachen, Richtung a→b/b→a/beide, mehrere richtige Antworten mit |, Tippfehler optional).
    - Neu `lib/formel.js`: sicherer Ausdrucksparser (ohne eval) + Würfeln, genutzt von `aufgaben.js` (Aufgaben.training, auch in sequenz) und `seite.js` (Prüfung mit deutschen Meldungen, Probewürfeln der Bedingung); `seiteHTML` bindet formel.js ein.
    - Editor: Baustein „⏱ Training“ (neuer Schritt), Formular `vorlage-training.js`: Schalter Zeit/Endlos/Multiple Choice/Mehrere Versuche, Stufen als Reiter, Szenarien mit Werte-Textfeld („a: 1 bis 10“, „c = a * b“), Wörterbuch-Textfeld („house = Haus | Gebäude“), Import (Datei oder Einfügen: Tab aus Excel/Quizlet/Anki, ; oder , CSV mit Anführungszeichen, „ = “; Überschrift erkannt, UTF-8/Windows-1252, Vorschau, Spalten tauschen, ersetzen/anhängen), Export als CSV, „🎲 5 Beispiele würfeln“. Editor-Beispiel und Skill (typen.md, beispiel.json, pruefe.py mit Formel-Prüfung) ergänzt.
    - Ergebnisse: je Runde/Serie TrainerSync-Ereignis modus 'endlos' (Server kennt nur erarbeitung/uebungen/endlos), Schritt erledigt nach erster Runde bzw. Serie ab 10 (`ziel`).
    Getestet in Chromium: Runde mit Zeit (richtig, falsch, Zeit abgelaufen, schneller werdend), Ergebnis/Bestleistung nach Neuladen, Stufenwechsel, endlos MC mit Tasten 1–4, Vokabeln mit Versuchen und Tippfehler, Vokabel-MC beide Richtungen, Handybreite; Editor (Schalter, Werte, Fehler, Würfeln, Stufen, Import Windows-1252-CSV, Textfeld, Vorschau), Einzeldatei; Kombi/Kontenplan/JSON-Editor/SQL-Erarbeitung ohne Fehler. Nicht auf Touch-Geräten, nicht mit PocketBase/Einreichen.

59. **Übung erstellen: Konten für den Buchungssatz aus dem Kontenplan wählen** (gewünscht 13.11.)
    Neu `pb_public/BWR/kontenplan.js`: ISB-Kontenplan LehrplanPLUS (77 Konten, vier Spalten wie im PDF, Kennzeichen * für KLR, `finde('bk'|'2800'|'2800 BK')`, `text(konto, jgst7)`). Daraus `werkzeuge/kontenplan-md.js` → `~/austausch/kontenplan.md` (für Chats; nur in kontenplan.js ändern).
    Editor, Buchungssatz: Konten als Liste (Chips mit ×) statt Textfeld; Feld „Konto hinzufügen“ mit Vorschlägen aus dem Kontenplan („bk“, „2800“ → 2800 BK bzw. in Jgst. 7 BK); Knopf „📒 Konten auswählen …“ öffnet den Kontenplan im Overlay (vier Spalten, Suche, Konten anklicken/abwählen, ausgewählte mit ✓, unten „Weitere Optionen hinzufügen“ für Konten außerhalb des Plans). Liste und Overlay zeigen denselben Stand; Liste nach Kontenplan sortiert. Schalter Jgst. 7 aus: Nummern kommen aus dem Kontenplan zurück. Meldung „Das Konto „…“ steht in der Lösung, aber nicht in der Kontenauswahl“ statt JSON-Sprache (auch pruefe.py).
    Getestet in Chromium: Hinzufügen per Enter/Knopf, Overlay an/ab, Suche, eigene Konten, Jgst. 7 an/aus, Strg+Z, Chip entfernen, Einzeldatei.

58. **Übung erstellen: JSON-Modus mit Syntaxhervorhebung; Beträge ohne Bezeichnung** (gewünscht 13.11.)
    Neues `pb_public/vorlage-json.js`: CodeMirror 5 (aus `IT/python/lib/`) statt Textfeld, eigener Modus `vljson`: Feldnamen, Texte, HTML-Tags in Texten, Zahlen, true/false/null, Wert von "typ" hervorgehoben; Klammern in drei Farben je Tiefe; Klammer am Cursor + Gegenstück markiert, sonst das umschließende Paar (gestrichelt, Balken in der Zeilenleiste); Klammern/Anführungszeichen schließen selbst, Einrückung, Tab = 2 Leerzeichen, aktive Zeile, Zeilennummern, Strg+F des Browsers findet alles (viewportMargin Infinity). Eigener JSON-Prüfer: Stelle unterkringelt, Zeile markiert, deutsche Meldung unter dem Editor zum Anklicken (Komma zu viel/zu wenig, fehlender Doppelpunkt, offener Text, '…' statt "…", 8,5 statt 8.5 …), auch beim Wechsel in den Editor-Modus. Helles und dunkles Thema.
    `betraege`: Bezeichnung darf leer sein (`["", 238]`), dann zeigt die Karte nur den Betrag; Prüfungen in seite.js/pruefe.py angepasst.
    Getestet in Chromium: Farben, Klammerpaare (daneben/umschließend), Fehler mit Sprung, Bearbeiten → Entwurf/Titelfeld, Einrückung/Autoclose, Wechsel in den Editor, Vorschau mit Betrag ohne Bezeichnung, dunkel, Einzeldatei per file://.

57. **Editor: Fehler bei neuer Zuordnen-Karte blieb stehen** (gemeldet 13.11.)
    Der Fehlerkasten im Formular wurde nur beim Neuzeichnen des Panels erneuert – nach dem Eintippen stand der behobene Fehler weiter da. Jetzt wird er nach jeder Eingabe aktualisiert (ohne Fokusverlust). Ortsangabe sauber abgeschnitten (vorher „, Karte 5: …“). Meldungen verständlich: „Karte 3 im Feld „Feld 3“: Die Karte hat noch keinen Text.“ bzw. „Karte „…“: Die Karte gehört zu keinem Feld.“ (auch in `pruefe.py`).

56. **Aufgabentypen: Kombinierte Aufgabe, Buchungssatz mit Beträgen zum Ziehen, Buchungssatz Jgst. 7** (gewünscht 13.11.)
    - Neuer Typ `kombi` (`teile:[…]`, beliebig viele, keine Kombi in der Kombi) ersetzt `danach`. Alle Seiten mit `danach` umgestellt (darlehensarten, kurzfristige-kredite, effektiver-zinssatz, zinsrechnung, und_oder_datenight). Alte JSONs mit `danach` wandelt `Seite.normalisiere`/`Seite.ohneDanach` um (Einreichen, Editor, Vorschau); `pruefe.py` des Skills meldet `danach` als veraltet.
    - Editor: Kombi als Block wie „falls“ in Scratch (Kopf, Teile im Bauch, unten Zone „＋ Teil n“); „＋ Teil 2 anhängen“ an jeder Aufgabe macht daraus eine Kombi; Baustein anklicken bei markierter Kombi = nächster Teil; Teile ↑/↓, „Aus der Kombi lösen“, „Auflösen“. Buchungssatz in der Leiste nur einmal; oben im Formular Schalter „Jgst. 7“ (entfernt beim Einschalten die Kontonummern) und „Beträge ziehen“ (Liste mit „Beträge der Lösung dazu“ / „Ergebnisse der Rechnung davor dazu“). Meldungen zu fehlenden Bezeichnungen der Beträge verständlich.
    - Buchungssatz: `jgst: 7` (Konten nur Kürzel, Prüfung lehnt Nummern ab); Konto-Feld mit Suche nach Nummer oder Kürzel („ve“ → 4400 VE, Enter/Tab/Klick); „an“ steht nach `buchungssatz-syntax.md` auf der Zeile des letzten Soll-Kontos neben dem ersten Haben-Konto, „+ Soll-Konto“/„+ Haben-Konto“ darunter.
    Getestet in Chromium: 7.3 (Suche, Positionen, Lösung, Zurückblättern), Datenight-Kontrollfrage, Darlehensarten, Editor (Ziehen in Kombi, Klick-Anhängen, Varianten, Beträge übernehmen, Jgst-7-Prüfung, Herausziehen, keine Kombi in Kombi, altes danach), Vorschau mit Jgst. 7 und zwei Soll-Konten, Handybreite, SQL-Erarbeitung ohne Fehler. Nicht auf Touch-Geräten, nicht mit PocketBase/Einreichen.

55. **Kurzfristige Kredite 7.3: Buchungssatz für die Zahlung mit Skonto** (gewünscht 13.11.)
    Nach richtiger Kalkulation erscheint (als `danach`) der Buchungssatz `4400 VE 11.900,00 an 2800 BK 11.662,00 / 6002 NR 200,00 / 2600 VORST 38,00`. Die Beträge aus der Kalkulation (Rechnungsbetrag, Bruttoskonto als Ablenker, Nettoskonto, Steuerberichtigung, Überweisungsbetrag) lassen sich auf die Betragsfelder ziehen oder antippen. Rechnung jetzt über „Holz (Mahagoni)“ statt „20 Hälse aus Ahorn“.
    - `lib/aufgaben.js`: Typ `buchungssatz` mit neuer Option `betraege:[[Text, Betrag], …]`; Prüfung in `lib/seite.js`, Skill `vibe-learning-seite-erstellen` (typen.md, pruefe.py). Noch nicht im Baukasten von vorlage.html.
    Getestet in Chromium: Buchungssatz erst nach richtiger Kalkulation, Ziehen und Antippen, fehlende VORST, Lösung, Schritt erledigt. Nicht auf Touch-Geräten.

54. **Datenbanken: Erarbeitung für abfragen.html und Tooltipps** (gewünscht 13.11.)
    `abfragen.html` hat jetzt „Erarbeitung | Übungen | Endlos“. 18 Schritte: Überblick über SELECT/FROM/WHERE/ORDER BY → drei fertige Abfragen ausführen (SELECT+FROM, WHERE, ORDER BY) → Zuordnen der vier Teile → Abfrage lesen (MC) → fünf Abfragen abändern (Feld tauschen, Wert, Vergleichszeichen, Sortierrichtung, Sortierung ergänzen) → Merkkasten Bedingungen → fünf Abfragen mit Bedingung per Drag & Drop aus Bausteinen mit Ablenkern (Text, Grenzwert, mit Sortierung, LIKE, Text ohne Anführungszeichen) → Abschluss. SELECT immer durch Anklicken in der „Übersicht über die Felder der Tabelle“.
    - `abfragen.js`: neuer Schritt `entwurf` mit `ui:'block'|'zieh'`, `vorgabe` (vorausgefüllt), `zeigen` (mit Ausführen erledigt), `bausteine` (Ablenker), `auftrag`.
    - Tooltipps: Schalter `#ttBtn` in der Kopfzeile (nur abfragen.html), Erklärungen zu Begriffen (auch in der SQL-Vorschau), Feldübersicht, Feldern, Bausteinen, Knöpfen; gespeichert unter `sql-tooltipps`. Datenight hat (noch) keinen Schalter, für die Access-Ansicht fehlen Texte.
    Getestet in Chromium: alle 18 Schritte mit Lösung und je einem Fehlversuch (auch echtes Ziehen), Tooltipps an/aus, Neuladen, Übungen Stufe 1 und 5, dunkel, Handybreite, Datenight und Filmdatenbank ohne Fehler, Einzeldatei per file://. Nicht in Firefox, nicht mit PocketBase, nicht auf Touch-Geräten.

### Version vom 11.11.

50. **Datenbanken: Erarbeitung UND / ODER für Access** (gewünscht 11.11.)
    `datenight.html` hat jetzt den Modus „Erarbeitung | Übungen | Endlos“ (Erarbeitung nur in der Ansicht Access). 15 Schritte nach dem Merkblatt „Kriterien bei Abfragen“ der Lehrkraft: Wiederholung Kriterien (Text/Zahl) → ein Kriterium im Entwurf → UND (Herr Dienstag: ab 2000 und unter 120 Minuten; Filme auswählen, Tabelle ja/nein, Entwurf) → ODER (Frau Montag: eigene Bewertung ≥ 9 oder IMDb ≥ 8,5) → allgemeine Wahrheitstabelle UND/ODER mit Merkkasten → Kontrollfrage zwei Entwürfe (dieselbe Zeile / verschiedene Zeilen) → UND oder ODER zuordnen (Falle „Miniserien und Fernsehserien“) → Kriterien selbst eintippen (UND; ODER mit demselben Feld) → Abschluss mit Ausblick.
    Bewusst weggelassen (Advanced im Merkblatt): Und/Oder in einer Zelle, ein Feld zweimal im Entwurf; nur als Satz im Ausblick, geübt wird es in Woche 2/3 der Übungen.
    - `abfragen.js`: Modus „lernen“ über `erarbeitung` (auch je Ansicht); Schritte als Info, Baustein aus `lib/aufgaben.js` oder Access-Abfrage mit fester Kriterien-Stufe. Stand unter `sqluo-access-lernen`, Meldung modus 'erarbeitung'. Ohne Erarbeitung (abfragen.html, filmdatenbank.html) unverändert.
    - Neuer Aufgabentyp `wahrheit` in `lib/aufgaben.js` (ja/nein-Tabelle zum Anklicken), Prüfung in `lib/seite.js`, Skill `vibe-learning-seite-erstellen` (typen.md, pruefe.py) ergänzt. Noch nicht im Baukasten von vorlage.html (`vorlage-typen.js`) und nicht in Excel `und-oder.html` (dort weiter eigener `truth`-Schritt).
    Getestet in Chromium: alle 15 Schritte mit Musterlösung und je einem Fehlversuch, Fortschritt nach Neuladen, Wechsel Access ↔ Blöcke/SQL und Übungen/Endlos, dunkles Thema, Handybreite; abfragen.html und filmdatenbank.html ohne Fehler. Nicht in Firefox, nicht mit PocketBase.

### Version vom 10.11.

49. **Excel: WENN mit $** (gewünscht 10.11.)
    Wie Nr. 48 für WENN: neue Seite `IT/excel/wenn-bezuege.html` mit „Übungen $“ (10 Aufgaben) und „Endlos $“, Technik `uebertragen.js`. Gruppen: Grenzwert festhalten (Kino, Klassenarbeit, Achterbahn, Lager, Freibad), Beträge aus festen Zellen (Versand, Rabatt, Überstunden), in zwei Richtungen (Prüfungen je Fach `B$4`, Filmabend `$B6>=C$4`). Moduswahl von wenn.html und der neuen Seite verlinkt beide („Übungen | Endlos | Übungen $ | Endlos $“). Eigener Katalogeintrag `wbz`.
    Getestet in Chromium: 400 Zufallsaufgaben (Musterlösung richtig, jeder $-Fehler fällt sofort auf, Ergebnisse gemischt), alle Übungen auf allen 6 Stufen, Endlos, Rückmeldung ohne $, Verlinkung mit wenn.html. Nicht in Firefox.

48. **Excel: UND / ODER mit $** (gewünscht 10.11.)
    Neue Seite `IT/excel/und-oder-bezuege.html` mit „Übungen $“ (10 Aufgaben) und „Endlos $“: WENN mit UND/ODER auf eine Spalte bzw. einen Bereich übertragen, Grenzwerte mit $ festhalten (Pizza-Kette Domi-No’s wie in der Erarbeitung). Bedienung wie bei Zellbezüge/SUMME: Zellen und Bereiche in der Tabelle anklicken bzw. ziehen, F4 für $, Stufen 1–6 ($ setzen … freie Eingabe ohne Hinweise). Die Moduswahl von und-oder.html und der neuen Seite verlinkt beide („Erarbeitung | Übungen | Endlos | Übungen $ | Endlos $“).
    - Technik von bezuege.html nach `uebertragen.js`/`uebertragen.css` ausgelagert (beide Seiten nutzen sie). Neu: Aufgaben werden neu gewürfelt, bis jeder einzelne falsche $-Bezug schon in der gezeigten Tabelle auffällt; die Aufgaben der Zellbezüge-Seite bleiben dabei unverändert (geprüft).
    - `tabelle.js`: `logikAn()` schaltet Vergleiche (= <> < > <= >=, WAHR/FALSCH) und WENN/UND/ODER ein; SUMME/MIN/MAX und Zellbezüge rechnen unverändert.
    - Eigene Seite statt neuer Modi in und-oder.html, weil `tabelle.js` und die Bausteine-Technik dort 19 gleiche globale Namen haben. Eigener Eintrag im Katalog (`uobz`, Auswertung getrennt).
    Getestet in Chromium: 400 Zufallsaufgaben (Musterlösung richtig, jeder $-Fehler fällt auf), alle Übungen auf allen 6 Stufen, Endlos, Rückmeldungen, Klick in die Tabelle und F4; Zellbezüge (Erklärung und Übungen), SUMME/MIN/MAX und UND/ODER weiter in Ordnung. Nicht in Firefox.

47. **Python: Fehlersuche** (gewünscht 10.11.)
    Neue Seite `IT/python/fehlersuche.html` nach dem Vorbild der HTML-Fehlersuche: Endlosmodus, das Skript baut in 15 richtige Programme (Eingabe/Ausgabe, Rechnen, if/elif/else, and) je einen von 22 Fehlerarten ein, rund 340 verschiedene Aufgaben. Schalter Syntax | Laufzeit | Logik | Gemischt; zu jedem Programm steht, was es tun soll (nötig für Logikfehler). Erst Zeile anklicken, dann verbessern; geprüft wird mit Skulpt über Testeingaben (gleiche Ausgabe wie das richtige Programm). „Ausführen“ zeigt Ausgabe bzw. Python-Fehlermeldung, zählt vor dem Anklicken als Hilfe (Serie beginnt neu). Getestet in Chromium (alle Kombinationen, Ablauf je Fehlerart), nicht in Firefox.

### Version vom 09.11.

46. **HTML-Editor: Grenze ziehen, Vorschau ausblenden** (gewünscht 09.11.)
    Die Grenze zwischen Editor und Vorschau lässt sich mit der Maus ziehen (Doppelpfeil als Zeiger, Doppelklick: halb und halb; auch im Kurs, dort nach oben und unten). Das Verhältnis bleibt im Browser gespeichert (`hw-teiler`). Neue Option im Zahnrad: „Vorschau ausblenden“, gilt nur bis zum Neuladen der Seite. Getestet in Chromium.

45. **HTML: Zahnrad mit Editor-Optionen und Fehlersuche** (gewünscht 09.11.)
    Unten rechts im Editor (freier Editor und Kurs) öffnet ein Zahnrad die Optionen: Tags automatisch schließen (aus), lange Zeilen umbrechen (an), große Schrift (aus); gespeichert im Browser unter `hw-optionen`, weitere Optionen in `OPTIONEN` in htmlwerk.js. Neue Seite fehlersuche.html: Endlosmodus, das Skript baut in 16 richtige Beispiele je einen von 21 Fehlerarten ein (über 350 verschiedene Aufgaben); erst Zeile anklicken, dann verbessern. Getestet in Chromium.

44. **Neuer Bereich IT → HTML** (gewünscht 09.11.)
    Freier HTML-Editor (Schalter HTML/CSS, Vorschau beim Tippen, Regelprüfung, Handy-Ansicht, Download als eine Datei) und Kurs in sechs Seiten nach Lehrplan (Aufbau, Text, Links und Bilder, CSS-Grundlagen, Klassen und Abstände, Design und Projekt), je 6 Aufgaben mit automatischer Prüfung. Durchgehendes Beispiel: Webseite der Band Mouse Rat. Aus den „z. B.“-Inhalten des Lehrplans bewusst weggelassen: Audio, Video, Tabellen, Formulare. Getestet in Chromium (36 Aufgaben mit Startcode und Musterlösung, auch als Einzeldatei und über PocketBase), nicht in Firefox.

43. **Formeln in Erinnerungen nicht mit „·“ trennen** (gefunden 09.11.)
    Der Trennpunkt zwischen zwei Formeln sah aus wie ein Malpunkt (z. B. „Zinsen = Restschuld · Zinssatz / 100 · Rate = Zinsen + Tilgung“). Jetzt Zeilenumbruch: darlehensarten.html (4 Erinnerungen), zinsrechnung.html (Lückentext Umstellen), kredite-bank.html, kurzfristige-kredite.html.

42. **Übungs-Editor mit Ziehen und Ablegen** (gewünscht 09.11.)
    - `vorlage.html` („Übung erstellen“) mit Umschalter **Editor | JSON**: beide bearbeiten dieselbe Übung; JSON aus dem Claude-Chat einfügen → im Editor weiterbearbeiten → JSON kopieren oder „Speichern“ (.json), „Öffnen“. Vorschau und Herunterladen/Einreichen als Dialog, Einreichen technisch unverändert (Pull Request).
    - Baukasten wie beim Struktogramm-Editor (`vorlage-editor.js`, Formulare je Typ in `vorlage-typen.js`): Bausteine aus der Leiste ziehen oder anklicken, Schritte als Reiter (verschiebbar), Aufgaben als Karten (verschiebbar, auch auf einen anderen Reiter), Folgeaufgabe (`danach`) per Ablegen, Rückgängig/Wiederholen, laufende Prüfung mit Sprung zur Fundstelle. Texteditor mit Fett, Liste, Tabelle, Bruch; Eingefügtes (z. B. aus Word) wird auf die Erlaubtliste bereinigt. Unbekannte Felder aus dem JSON bleiben erhalten.
    - Lückentext im Editor: Wort doppelklicken oder `/Lücke(richtig, falsch, …)` tippen → Lücke als Chip (verschiebbar, anklicken zum Bearbeiten). Zuordnen: Karten in die Felder ziehen. Tabelle: je Zelle Text, Zahl oder Eingabefeld.
    - Neu für Schüler: Lückentext mit Wortbank (`luecken`, `ziehen:true`, optional `extra`) in `lib/aufgaben.js`, Ziehen-Code gemeinsam mit Zuordnen; Prüfung in `lib/seite.js`; Skill `vibe-learning-seite-erstellen` ergänzt.

### Version vom 08.11.

41. **Effektiver Zinssatz (BWR 9, Finanzierung)** (gewünscht 08.11.)
    - `effektiver-zinssatz.html`: drei Angebote mit/ohne Disagio (Saitgig, 30.000,00 €, 240 Tage), Disagio wiederholen, tatsächliche Kreditkosten, Formel aus der Zinssatzformel, berechnen, vergleichen, Laufzeit in Jahren, Kreditaufnahme mit Disagio buchen (7510 ZAW, 4200 KBKV/4250 LBKV), Grenzen; Endlos mit 6 Stufen; dazu Selbstlernheft „Effektiver Zinssatz“.
    - Zinsrechnung: Umstellen nach K, p und t (Erarbeitung, 3 Endlos-Stufen, Heft Kap. 5).

40. **Zinsrechnung (BWR 9, Finanzierung)** (gewünscht 08.11.)
    - `zinsrechnung.html`: Erarbeitung nach dem Unterrichtsentwurf „Einführung Zinsrechnung“ (Jonas, 2.500,00 €, 5,35 %): Prozentrechnung → Jahreszinsen → Begriffe K, p, Z → Jahreszinsformel → Teil des Jahres (Lern-Chat) → Tageszinsformel → Zinstage → Dispo oder Kredit → Überblick; dazu Selbstlernheft „Zinsrechnung“.
    - Endlos-Modus mit 6 Stufen (Prozentrechnung, Jahreszinsen, Tageszinsen, Zinstage, Zinstage und Zinsen, Textaufgaben), Zufallsaufgaben mit Rechenweg.
    - Neu in `lib/aufgaben.js`: `Aufgaben.endlos` (Stufen als Flammen, Serie, Rekord, „Andere Aufgabe“) für weitere Seiten mit Zufallsaufgaben.

39. **Darlehensarten (BWR 9, Finanzierung)** (gewünscht 08.11.)
    - `darlehensarten.html`: Abzahlungs-, Annuitäten- und Festdarlehen (40.000,00 €, 4 Jahre, 5 %), Tilgungspläne als Formular, Säulendiagramme, Vergleich (Zuordnen), Zinskosten und Entscheidungen; dazu Selbstlernheft „Darlehensarten“.
    - Neuer Aufgabentyp `tabelle` in `lib/aufgaben.js` (Zellen vorgegeben oder Eingabefeld, Hinweise je Spalte), Prüfung in `lib/seite.js`, Skill `vibe-learning-seite-erstellen` ergänzt.
    - Formeln mit Bruchstrich: `.bruch` in `lib/aufgaben.css` (alle Fächer, auch im Aufgaben-JSON); Zinsformel in `darlehensarten.html` als Bruch.

### Version vom 06.11.

38. **Übungen aus dem Claude-Chat erstellen und einreichen** (gewünscht 06.11.)
    - `lib/seite.js`: Aufgaben-JSON prüfen und daraus Seiten bauen (Browser und Server). `vorlage.html`: einfügen, prüfen, Vorschau im abgeschotteten iframe, Download; Einreichen für Lehrkräfte. `pb_hooks/einreichen.pb.js`: Pull Request über die GitHub-API (Seite + katalog.js-Abschnitt EINREICHUNGEN), höchstens 10 pro Lehrkraft und Tag, Testmodus `VIBE_GITHUB_DRYRUN=1`.
    - Skill `vibe-learning-seite-erstellen` im Repo vibe-learning-skills; fehlende Aufgabentypen als Issue in vibe-learning.
    - Token (klassisch, Bot-Konto admin-nimals) auf dem VPS hinterlegt, echter Pull Request am 06.11. getestet.
    - Härtung 07.11.: HTML in Einreichungen nur nach Erlaubtliste (`Seite.ERLAUBT`, je `<` geprüft, nur class/colspan/rowspan); der Hook führt keinen Code aus GitHub mehr aus (Bereich wird über `pfad` und die lokale Bereichsseite geprüft). Offen: Branch-Schutz für main und live in GitHub (nur Nico darf mergen/pushen).

### Version vom 05.11.

37. **Impressum und Datenschutzerklärung** (gewünscht 05.11., vor dem Umzug auf den netcup-VPS)
    - `pb_public/impressum.html`, `datenschutz.html`, unten auf jeder Seite verlinkt (nav.js, nicht in Einzeldateien). Kein Cookie-Banner nötig: geprüft am 05.11., keine Cookies und keine Anfragen an fremde Server, auch nicht in pockettype (Firebase-SDK ist nur mitgebaut, startet nicht).
    - E-Mail (admin@nimals.de) und Standort (Nürnberg) eingetragen. Offen: Rechtsgrundlage Einwilligung mit Schulleitung/Datenschutzbeauftragtem abstimmen.

### Version vom 04.11.

36. **Lern-Chat nach dem Vorbild von LearningSnacks** (gewünscht 04.11.)
    - Neuer Aufgabentyp `chat` in `lib/aufgaben.js`: Bot-Nachrichten mit Tipp-Animation (Klick überspringt), Antwortknöpfe, Zahl oder Freitext; bei Fehlern erklärt der Bot und macht weiter; am Ende Punkte und „Noch einmal“.
    - Neue Jahrgangsstufe BWR 7 (`BWR/7II/`) mit Bereich „Aufwendungen und Erträge“ und erstem Chat `verkauf-uefe.html`: Merkkasten UEFE, Buchungssatz BK an UEFE, UST ohne Kontonummern (Jgst. 7).

35. **BWR Finanzierung: Kredite bei der Bank** (gewünscht 04.11., Heft Kap. 5)
    - `BWR/9II/finanzierung/kredite-bank.html`: Kredit (Grafik Kreditablauf), Kreditprüfung, 5.1 Beispiele Kreditfähigkeit/-würdigkeit zuordnen, Sicherheiten, 5.2 zwei Sicherheiten als Freitext, Disagio, 5.3 Disagio und Auszahlungsbetrag, 5.4 Tilgungsbetrag, Überblick als Lückentext mit Auswahllisten.
    - Neuer Aufgabentyp `freitext` in `lib/aufgaben.js`: Begriff muss im Feld vorkommen (Groß/klein und ä/ae egal), jedes Feld ein anderer Begriff, Tippfehler (Damerau-Levenshtein, bis 45 % bei langen Wörtern) gelten als „fast richtig“ mit Hinweis; `tippfehler:'ok'` zählt sie als richtig. Dazu `erinnerungZu` (Erinnerung startet zugeklappt).

34. **Aufgabenbausteine für alle Fächer** (gewünscht 04.11.)
    - `pb_public/lib/aufgaben.js` + `aufgaben.css`: Multiple Choice (Format der Excel-Erklärungen), Zahlenfelder, Lückentext mit Auswahllisten, Zuordnen per Ziehen/Antippen, Buchungssatz mit Prüfung (Drehfehler, fehlende Steuer, Betrag), Erarbeitung aus Schritten. Aufgaben stehen als Daten in der Seite.
    - kurzfristige-kredite.html darauf umgestellt (496 → 247 Zeilen, Verhalten gleich). Excel funktionen/bezuege/und-oder zeichnen und prüfen Multiple Choice über `Aufgaben.mc` (Daten unverändert). bilanz.html noch mit eigenem Buchungssatz-Baukasten.

33. **BWR Finanzierung: Erarbeitung kurzfristige Kredite** (gewünscht 04.11., Ergänzung zum Heft Kap. 7)
    - `BWR/9II/finanzierung/kurzfristige-kredite.html`: Kontokorrentkredit (Grafik Kontostand mit Kreditlinie), Dispositionskredit, Lieferantenkredit mit interaktiver Zeitleiste (Zahlungsdatum eingeben oder Regler → Dauer von Lieferanten- und Kontokorrentkredit, drei Ablesefragen).
    - 7.1 Merkmale zuordnen (Ziehen oder Antippen), 7.2 Multiple Choice, 7.3 Skonto-Ergebnisse prüfen, 7.4 Kostenvergleich und danach Handlungsempfehlung (Multiple Choice), 7.5 Lückentext mit Auswahllisten. Vor jeder Aufgabe eine Erinnerung, alle Werte auf derselben Seite.
    - Gemeinsames Grundlayout der BWR-Seiten in `BWR/bwr.css` (auch für bilanz.html).

32. **BWR Finanzierung: Bilanz-Modell** (gewünscht 04.11.)
    - `BWR/9II/finanzierung/bilanz.html`: Bilanz von Saitgig (Selbstlernheft Finanzierung, Kap. 2) verändert sich mit jeder Buchung, Tabelle mit +/− und maßstäbliches Bild.
    - 19 Geschäftsfälle: 7 Aktiv-Passiv-Mehrungen (Schwerpunkt), 3 Minderungen, 4 Aktivtausch, 2 Passivtausch, teils mit Vorsteuer.
    - „Komplexere Buchungen“: Verkauf von Anlagegütern zum Buchwert mit Umsatzsteuer (Maschine bar, Maschine auf Ziel, Lieferwagen per Bank), z. B. 2880 KA an 0700 MA, 4800 UST. In b) werden beide Arten gewählt (Aktivtausch und Aktiv-Passiv-Mehrung). 4800 UST steht als kurzfristiges FK in der Bilanz. Keine Aufwand/Ertrag, keine Teilzahlungen (Wunsch der Lehrkraft).
    - Einteilungen: Bilanzposten, AV/UV · EK/FK (mit Eigenkapitalquote), Goldene Regel (langfristig/kurzfristig, Prüfung AV ≤ EK + langfr. FK).
    - Erkunden (buchen, zurücknehmen) und Üben: a) Buchungssatz bilden, b) Art der Bilanzveränderung angeben, c) je nach Einteilung Bilanzsumme, Eigenkapitalquote oder Goldene Regel.
    - Offen zur Prüfung durch die Lehrkraft: Kontennummer 0530 BVG, Einlage des Inhabers direkt auf 3000 EK (ohne 3001 P).

13. **Funktionen: Erarbeitung MITTELWERT neu ordnen** (gewünscht 22.10.)
    Aufgabe „MITTELWERT nach unten“ direkt nach der Einführung, danach erst „Leere Zellen“ mit Extrazeile =SUMME(B4:B9)/5 neben /6 und MITTELWERT. Schrittzahl gleich (7), Schritt 3 und 4 haben die Plätze getauscht.

14. **Funktionen: Aufgabe 24 akzeptierte =8-ANZAHL(B4:B11)** (gefunden 20.10.)
    Szenario-Option `leer:true` (Sponsorenlauf): In den Prüfvarianten fehlen 1–3 ganze Zeilen, die abgeschriebene 8 fällt jetzt auf.

15. **Verknüpfte Aufgaben mit Funktionen** (gewünscht 22.10.)
    - Funktionen: Übungen 26 Spannweite =MAX(…)-MIN(…) (Bundesjugendspiele) und 27 Abweichung einer Zeile =B6-MITTELWERT(B4:B9) (Wetterstation), auch im Endlos-Modus.
    - Zellbezüge: Übung 19 „Weitsprung ohne Durchschnitt“ =B5-MITTELWERT($B$5:$B$10).

30. **Versuch: Berichte im Browser** (gewünscht 04.11., bleibt als Versuch in main)
    - `IT/datenbanken/bericht.html` („Bericht (Versuch)“ im Menü): Bericht aus einer Abfrage an `filme`, Entwurf mit pdfme (MIT, `lib/pdfme.min.js`, gebaut mit `werkzeuge/pdfme/bauen.sh`), Seitenansicht als PDF.
    - Arten: Liste (Tabelle, Seitenumbruch automatisch) und eine Seite je Datensatz (Textfelder mit Feldname = Spalte).
    - Bekannte Grenzen: keine Gruppierung, pdfme.min.js 7,5 MB (2,5 MB gepackt), PDF mit 888 Zeilen dauert etwa 13 s, keine Einzeldatei (`data-einzeldatei="nein"`).

31. **Fächer: IT und BWR** (gewünscht 04.11.)
    - Vorne in der Menüleiste das Fach-Menü (IT, BWR › Jahrgangsstufe 9), danach nur die Bereiche dieses Fachs. Das zuletzt gewählte Fach merkt sich der Browser für die Startseite.
    - Ordner: alles Bisherige nach `pb_public/IT/` und `standalone/IT/`; neu `BWR/9II/` mit Unternehmensführung, Anlagen, Finanzierung, Kapitalanlage, Forderungen (noch ohne Übungen).
    - katalog.js mit `faecher`/`stufen`, `KATALOG.gruppen` und `KATALOG.bereiche` (mit `pfad`); Tool-ids unverändert, gespeicherter Fortschritt bleibt.
    - Alte Adressen leitet `pb_hooks/weiterleitung.pb.js` weiter. Skripte (einzeldateien.py, skill-bauen.py, filme-aus-csv.py, pdfme/bauen.sh, pockettype nach-vibe-learning.sh) angepasst. `bericht.html` bekommt keine Einzeldatei (`data-einzeldatei="nein"`).

### Version vom 03.11.

29. **Struktogramm-Editor: Einfügemarke und Tastatur** (gewünscht 03.11.)
    - Beim Ziehen pulsierende orange Marke an der künftigen Stelle (leeres Feld: gestrichelter Kasten), das verschobene Bauteil gestrichelt; Marken in eigener Farbe `--marke`.
    - Tastatur: ↑ ↓ abwechselnd Lücken und Bauteile (in Verzweigung/Fallauswahl links), ← → Spalte wechseln; in einer Lücke A V F K U R X B fügen ein; Enter bearbeitet den Text, nochmal Enter zurück; Entf löscht, danach ist die Lücke ausgewählt.
    - Fußgesteuerte Schleife hat U (F ist die Fallauswahl).
    - Nachbesserung: Schreibzustand sichtbar (Bauteil gestrichelt, Textfeld orange umrandet, Hinweis „Du schreibst gerade“), Enter/Esc in den Textfeldern zentral abgefangen, Doppelklick öffnet das Textfeld, D dupliziert.
    Betrifft tools/struktogramm.html, struktogramm.css.

28. **Menü, Farben, Exportfarben** (gewünscht 03.11.)
    - Untermenü: Tools mit `gruppe` (katalog.js) stehen in nav.js in einem Untermenü, das beim Darüberfahren aufklappt (z. B. Tools → Struktogramm → Editor / Python).
    - Tools grau (#4c566a / #b4bdcc), Tippen blau wie Textverarbeitung (#2b579a / #8db3ee), auch in pockettype selbst. Tippen soll später auch Textverarbeitung aufnehmen.
    - Logische Schaltungen vorerst entfernt (leere Bereichsseite, aus dem Katalog).
    - Struktogramm-Export: ⚙ für Hintergrund- und Linienfarbe (Standard weiß/schwarz, pro Gerät), Export gegen Dunkelmodus von Browser/Erweiterungen gesperrt.
    Betrifft katalog.js, nav.js, tools/struktogramm.*, pockettype (themes.ts).

27. **Tools → Struktogramm: Editor und Python-Renderer** (gewünscht 03.11.)
    - Neuer Bereich „Tools“ (katalog.js `auswertung: false`, nicht im Lehrerbereich) mit Untergruppe „Struktogramm“ (katalog.js `gruppe`, nav.js zeigt Zwischenüberschriften).
    - `tools/struktogramm.html`: Editor nach dem Vorbild von strukto.io, eigene Umsetzung ohne Build-Schritt. Elemente ziehen oder anklicken, verschieben, Text im Feld rechts, Fallauswahl mit beliebig vielen Fällen, Rückgängig, als .json speichern/öffnen. Stand im Browser und über sync.js auf dem Server.
    - `tools/python-struktogramm.html`: Python-Code (wie render.py) → Struktogramm, live; Fehler mit Zeilennummer; „Im Editor bearbeiten“.
    - Export SVG, HTML, JPG immer weiß mit schwarzen Linien; am Bildschirm Nord-Farben hell/dunkel. Breite automatisch (kein Wort wird getrennt) oder fest.
    Betrifft tools/, katalog.js, nav.js, seite.css, lehrer.html, werkzeuge/.

26. **Tipp-Aufgabe: Fortschritt speichern, kein versehentlicher Neustart** (gewünscht 03.11.)
    - Fortschritt nach jedem Wort (localStorage `tippaufgabe-stand`, über sync.js auf dem Server); weiter beim nächsten Wort nach Verlassen, Neuladen oder an einem anderen Rechner. Die Teile ergeben zusammen einen Durchgang.
    - Neustart während des Durchgangs gesperrt (Hinweis), Tab ohne Wirkung, Neustart-Hinweis ausgeblendet. Nach dem vollständigen Text nur „Verbesserungsversuch starten“.
    Betrifft pockettype (aufgabe.ts, test-logic.ts, test-result.html).

25. **Tippen: Aufgabe zum Abschreiben** (gewünscht 03.11.)
    - Verwaltung → Auswertung → Tippen → Übung „Aufgabe“: Aufgaben der Klasse anlegen (Titel, Text, Abgabe bis), beenden/wieder öffnen, löschen. Statistik je Schüler: fertig, Durchgänge, Bestwert und Ø Wörter/min, Bestwert Anschläge/min, Genauigkeit, schnellste Zeit, rechtzeitig, erster Durchgang, abgebrochen.
    - Menüpunkt „Aufgabe“ unter Tippen nur, wenn die Klasse eine aktive Aufgabe hat: katalog.js `bedingt: true`, nav.js blendet aus, sync.js fragt /api/trainer/sichtbar.
    - pockettype `aufgabe.html`: Text einmal komplett, beliebig oft; Zeilenumbruch = Enter; mehrere Aufgaben über den Hinweis über dem Text wechseln.
    - Fehler behoben: neue Felder im Ergebnis mit `undefined` haben das Speichern verhindert.
    Betrifft pockettype, katalog.js, nav.js, sync.js, lehrer.html, pb_hooks/tippen.pb.js, pb_migrations/1793720000_tippen_aufgaben.js.

24. **Tippen: Lektion üben (TIPP10)** (gewünscht 03.11.)
    - Lektionen 1–17 (Deutsch, QWERTZ) aus dem Quellcode von TIPP10 2.1.0, Inhalt und Reihenfolge wie dort (ohne „intelligente“ Auswahl): Wortlektionen 1–6 mit Zeilenumbruch nach 35 Zeichen, Satzlektionen ab 7 mit Enter nach jedem Satz; danach wieder von vorn. Dauer 1/2/5/10 min oder ganze Lektion (Standard 5 min wie TIPP10).
    - Neue Seite `tippen/lektionen.html` („Lektion üben“ im Menü), gleiche Oberfläche, Titel „pockettype Lektionen“; Lektion wählen über den Hinweis über dem Text wie die Sprache.
    - Ergebnis merkt die Lektion (Feld `lektion`); Auswertung Tippen mit Auswahl pockettype/Lektion üben und Spalte „Lektionen“.
    - Lizenz: TIPP10 ist GPL-2.0 (ohne „oder später“), die Lektionen liegen deshalb als eigene Datendatei mit eigener Lizenz in `tippen/lektionen/`.
    Betrifft pockettype, katalog.js, lehrer.html, pb_hooks/tippen.pb.js, pb_migrations/1793710000_tippen_lektion.js.

23. **Auswertung nach Bereichen, Bestenliste Tippen, Stand je Stufe** (gewünscht 03.11.)
    - Auswertung mit Auswahl Bereich (und Übung): „alle“ = Aktivität im Zeitraum je Bereich; Excel/Python/Datenbanken = Stand je Übung und Stufe über den gesamten Zeitraum (✓ = alle Aufgaben der Stufe, Erarbeitung, Endlos) plus Lösungen im Zeitraum; Tippen = Bestenliste im Zeitraum (Tests, Zeit getippt, Anschläge gesamt, Bestwerte, Durchschnitt, Genauigkeit). Alle Spalten sortierbar, CSV je Ansicht.
    - Server liefert alle Ereignisse der Klasse (bis 50 000), gefiltert wird in lehrer.html.
    - katalog.js: `stufen` je Übung; Bereich „Tastaturschreiben“ heißt jetzt „Tippen“.
    - pykurs.js meldet `gesamt` = Aufgaben der Stufe; abfragen.js zählt bei Ansichten die Stufen durch (Datenight: Access 1–3, SQL 4–8).
    Betrifft lehrer.html, katalog.js, pb_hooks/, python/lib/pykurs.js, datenbanken/abfragen.js.

22. **Tipptrainer pockettype** (gewünscht 03.11.)
    Eigenes Repo auf Basis von Monkeytype (GPL-3.0), ohne Monkeytype-Backend; Ergebnisse, Bestwerte und Auswertung über PocketBase. Wenig Einstellungen, festes Nord-Farbschema hell/dunkel, Rangliste später. Gebaute Dateien nach `pb_public/tippen/`, Ausnahme von der Doppelklick-Regel (siehe CLAUDE.md).
    Betrifft neues Repo pockettype, später katalog.js, lehrer.html, pb_hooks/.
    - 03.11. Schritt 3 erledigt: Tabellen `tipp_ergebnisse`/`tipp_stand` (pb_migrations/1793700000_tippen.js), Schnittstellen in pb_hooks/tippen.pb.js. Gast-Ergebnisse werden beim Anmelden übernommen, wenn das Konto leer ist. Keine Löschfrist: Ergebnisse hängen am Schüler und gehen mit ihm oder der Klasse.
    - 03.11. Schritt 4 erledigt: pockettype in `pb_public/tippen/pockettype.html` mit Menüleiste und Anmeldung, Bereich „Tippen“ in katalog.js, Auswertung in lehrer.html (Seite *pockettype*: Tests, Bestwerte, Ø Wörter/Anschläge pro Minute, Genauigkeit; Details pro Test; CSV), Schüler in eine andere Klasse verschieben (Fortschritt und Ergebnisse ziehen mit).

21. **Alte Weiterleitungen entfernt, ANLEITUNG aktualisiert** (gewünscht 03.11.)
    `wenn-trainer.html`, `und-oder-trainer.html` und `funktionen-trainer.html` gelöscht (nur noch Weiterleitungen nach `excel/`, nichts verlinkte sie mehr). Ordnerübersicht in ANLEITUNG.md um `excel/bezuege.html` und den Bereich Datenbanken ergänzt.
    Betrifft pb_public/, ANLEITUNG.md.

17. **Datenight: SQL mit UND/ODER** (gewünscht 02.11., erweitert 03.11.)
    - Drei Wochen Dates: jeden Tag dieselbe Person wie im Access-Arbeitsblatt der Lehrkraft, Woche 1 sind die Originalwünsche, Woche 2 und 3 werden schwieriger und absurder. Auswahl der Tage in einem Kalender. Dazu Endlos.
    - Zwei Ansichten neben Übungen | Endlos: **Access** (Feld, Tabelle, Sortierung, Anzeigen, Kriterien/oder; gleiche Zeile = UND, verschiedene Zeilen = ODER; Stufe 1 nur nötige Kriterien als Bausteine mit Feldname, 2 mit falschen Bausteinen, 3 eintippen in deutscher Access-Schreibweise) und **Blöcke/SQL** (Stufe 1 UND/ODER-Blöcke spitz wie in Scratch verschachteln, 2–5 wie in der SQL-Übung). Stand je Ansicht getrennt.
    - Tabelle `filme` um die IMDb-Merkliste ergänzt (888 Einträge, ungesehen = keine eigene Bewertung). Texte der SQL-Übung angepasst („in der Sammlung“), Aufgabe 4 jetzt David Fincher.
    - Gleichwertige Lösungen zählen (`auch:`), z. B. Ko-Regie bei Kubrick (Spartacus) und „dieses Jahrtausend“ ab 2000 oder 2001.
    Betrifft datenbanken/datenight.html, abfragen.js, abfragen.css, filme.js, abfragen.html, filmdatenbank.html, werkzeuge/filme-aus-csv.py, katalog.js.

### Version vom 02.11.

20. **Einzeldateien: Ordner `standalone/`, sortiert wie die Webseite** (gewünscht 02.11.)
    Statt `einzeln/excel-wenn.html` jetzt `standalone/excel/wenn.html`. Angepasst: werkzeuge/einzeldateien.py, README, ANLEITUNG, PRINZIPIEN, CLAUDE.md.

19. **Film-Datenbank: freie Abfragen ohne Aufgaben** (gewünscht 02.11.)
    Eigene Seite mit den fünf Stufen der SQL-Übung, Ergebnis als Tabelle, kein Prüfen. Beim Stufenwechsel wird die Abfrage in den SQL-Editor übernommen; leere WHERE/ORDER-BY-Zeilen des Gerüsts werden ignoriert. Auch GROUP BY, LIMIT, Funktionen wie COUNT gehen.
    Betrifft datenbanken/filmdatenbank.html, abfragen.js (Modus ohne aufgaben), abfragen.css, katalog.js.

16. **SQL-Abfragen an einer Filmdatenbank** (gewünscht 02.11.)
    - Tabelle `filme` aus dem IMDb-Export der Lehrkraft (484 Einträge, `werkzeuge/filme-aus-csv.py`), SQLite im Browser (sql.js), läuft auch per Doppelklick.
    - Einfache Abfragen ohne UND/ODER: SELECT, FROM, WHERE (=, <>, <, >, LIKE, IS NULL), ORDER BY. 22 Übungen und Endlos-Modus.
    - Stufen wie bei Excel: 1 Entwurf wie in Access, Bedingung als Baustein · 2 Bedingung eintippen · 3 SQL mit Gerüst und grauer Erklärung · 4 Gerüst ohne Erklärung · 5 leer.
    - Syntaxhervorhebung und Autovervollständigung in jeder SQL-Eingabe, Fehlermeldungen auf Deutsch.
    Betrifft datenbanken/abfragen.html, abfragen.js, abfragen.css, filme.js, katalog.js.

### Version vom 20.10., 23:00

10. **Umbau auf Bibliotheken nach PRINZIPIEN.md** (gewünscht 20.10.)
    - `excel/basis.js` und `excel/basis.css` anlegen. Zuerst die sicher gleichen Teile der vier Excel-Übungen auslagern (Parser, Formatierung, Autovervollständigung, Drag & Drop, CSS), danach den Rest pro Übung. Gleich benannte Funktionen vorher einzeln vergleichen, sie sind teils je Übung angepasst.
    - Jede Bibliothek bekommt oben ihre Kurzbeschreibung.
    - Skript für Einzeldateien (einbetten, Menü aus, Gastmodus), läuft beim ZIP-Bau mit, Ausgabe in `einzeln/`.
    - Skill für neue Seiten, erzeugt aus den Bibliotheksbeschreibungen und einer Beispielseite.
    - Vorher mit dem Thread „Funktionen-Trainer“ abstimmen, damit dort nichts offen ist (betrifft funktionen.html und bezuege.html).

11. **Menüleiste: Hover in der Farbe des jeweiligen Bereichs** (gewünscht 20.10.)
    Bisher färbt der Hover jeden Menüpunkt in der Akzentfarbe der aktuellen Seite (in Excel wird „Python“ grün, in Python wird „Excel“ lila). Künftig hat jeder Bereich beim Hover seine eigene Farbe aus katalog.js. Nur beim Hover, sonst bleibt die Leiste neutral. Betrifft nav.js.

12. **Farbe für Datenbanken: Rot wie Access, passend zu Nord** (gewünscht 20.10.)
    Entschieden 20.10.: Nord-Rot #bf616a im Dunkelmodus und #a3434c im Hellmodus (Kontrast 5,7:1 auf hellem Panel). Im Dunkelmodus hat #bf616a als Schrift nur 2,5:1. Wo es Schrift ist, auf #e0959b aufhellen (4,3:1). Betrifft katalog.js.

### Version vom 20.10., 18:30

5. **Bausteine per Klick statt Ziehen einsetzen** (gewünscht 20.10.)
   Shift+Linksklick auf einen Baustein (entschieden 20.10.: nur Shift+Klick, Geräte sind PCs):
   - Stufen mit Lücken: Baustein in die erste Lücke, in die er passt.
   - Freie Stufen (z. B. UND/ODER Stufe 7): Baustein hinten anhängen, so entsteht z. B. =WENN( durch drei Klicks.
   Betrifft alle drei Excel-Übungen (funktionen.html liegt beim Thread „Funktionen-Trainer“).

6. **Hell/Dunkel-Umschalter nicht spammbar** (gewünscht 20.10.)
   Nach einem Umschalten ist der Knopf 1 Sekunde gesperrt, der Wechsel blendet weich über (ca. 0,3 s). Damit sind höchstens ein Wechsel pro Sekunde möglich, also kein Stroboskop-Effekt (WCAG: max. 3 Blitze pro Sekunde). Betrifft nav.js, lehrer.html und die drei Excel-Übungen.

7. **Anmeldung mit Nutzername und Passwort als Option** (gewünscht 20.10.)
   - Pro Klasse wählbar: Zugangscode (wie bisher) oder Nutzername + Passwort.
   - Nutzernamen legt die Lehrkraft fest und ist selbst dafür verantwortlich, dass keine personenbezogenen Daten darin stehen.
   - CSV-Import: Spalte mit „name“ im Titel = Nutzername, Spalte mit „pass“ im Titel = Passwort (Groß-/Kleinschreibung egal, z. B. „Benutzername“, „Passwort“). Weitere Spalten ignorieren. Trennzeichen ; oder , automatisch erkennen (Excel speichert mit ;).
   - Passen mehrere Spalten auf „name“ (z. B. Vorname, Nachname, Benutzername): die mit „nutzer“/„user“/„login“ nehmen, sonst Import mit Hinweis abbrechen.
   - Leere Passwort-Zelle: Passwort automatisch erzeugen.
   - Passwörter nur gehasht speichern; Lehrkraft kann einzelne Passwörter zurücksetzen.

8. **Rolle Admin: Lehrkräfte anlegen und verwalten** (gewünscht 20.10.)
   - Admin legt Lehrkräfte im Lehrerbereich (UI) an, bearbeitet und löscht sie und kann deren Passwörter ändern.
   - Lehrkräfte: eigene Tabelle `lehrer` (Auth-Collection), sehen nur ihre eigenen Klassen.
   - Admin = PocketBase-Superuser (Konto der Lehrkraft, gmail-Adresse). Sieht alle Klassen, gruppiert nach Lehrkraft, filterbar nach Lehrkraft.
   - Bestehende Klassen werden beim Umbau dem Admin zugeordnet. Admin kann eine Klasse einer anderen Lehrkraft zuordnen.
   - Zweites Superuser-Konto (Kollege), entschieden 20.10.: Kollege bekommt ein Lehrkraft-Konto, das Superuser-Konto löscht die Lehrkraft danach selbst im PocketBase-Dashboard (nicht automatisch).

9. **Anmeldefenster beim Öffnen, Menü oben rechts, Nutzung ohne Account** (gewünscht 20.10.)
   - Beim Öffnen ein Fenster: ein Feld „Code oder Benutzername“. Ist es ein gültiger Code → angemeldet. Ist es ein Benutzername (oder E-Mail einer Lehrkraft/Admin) → im zweiten Schritt Passwort abfragen.
   - Darunter großer Knopf „Seite ohne Anmeldung nutzen“, X oben rechts hat dieselbe Funktion.
   - Benutzernamen dürfen nicht wie ein Code aussehen (Prüfung beim Anlegen/CSV-Import), damit es keine Verwechslung gibt.
   - Menü oben rechts in der Leiste: Anmelden (öffnet dasselbe Fenster); angemeldet als Dropdown mit Abmelden; Lehrkraft/Admin zusätzlich Link zur Verwaltungsseite.
   - Gast sieht in der Leiste deutlich „Nicht angemeldet – Fortschritt wird nicht gespeichert“.
   - Gast-Fortschritt beim Anmelden: übernehmen, wenn das Konto bei dieser Übung noch leer ist (bestätigt 20.10.).

### Version vom 19.10., 20:45

1. **Darkmode: Code-Eingabe bei der Anmeldung kaum lesbar** (gemeldet 19.10.)
   Helle Schrift auf hellem Feld. Ursache: `seite.css` (Start- und Bereichsseiten) definiert `--slot` und `--slot-border` nicht, `sync.js` fällt dann auf das helle `#eef0f5` zurück. Behebung: Farben in `seite.css` ergänzen und in `sync.js` keine hellen Fallbacks für das Eingabefeld.

2. **Farben nach Nord-Theme** (gewünscht 19.10., Vorschau abgenommen 19.10.)
   - Ganze Oberfläche in Nord (Polar Night dunkel, Snow Storm hell), Hellmodus bleibt, darf leicht bläulich sein.
   - Akzent je Bereich: Excel #a3be8c, Python #b48ead; im Hellmodus dunklere Töne derselben Farbe (Lesbarkeit).
   - „Richtig“ wird über den Hintergrund signalisiert.
   - Farben weiterer Bereiche werden bei deren Entwicklung festgelegt.
   - Knöpfe nur mit leichtem Farbstich des Bereichs (keine Signalfarbe), siehe vorschau/nord-farben.png.

3. **Name der Seite: „vibe learning“** (gewünscht 19.10., ersetzt „IT-Trainer“)
   In `katalog.js` bei `name`. Mitändern: Text auf den Code-Zetteln in `lehrer.html` („Dein Zugangscode für vibe learning“), Hervorhebung im Logo in `nav.js` (bisher Teil vor dem Bindestrich), Titel der ANLEITUNG.

4. **„Trainer“ aus den Übungsnamen entfernen** (gewünscht 19.10.)
   Überschrift oben links und Tab-Titel: „Funktionen“ statt „Funktionen-Trainer“, „WENN“ statt „WENN-Trainer“, „UND/ODER“ statt „UND/ODER-Trainer“. Betrifft excel/funktionen.html (Thread „Funktionen-Trainer“), excel/wenn.html, excel/und-oder.html.
