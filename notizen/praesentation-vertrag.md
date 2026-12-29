# Präsentationen-Editor: gemeinsamer Vertrag

## Wunsch der Lehrkraft (sinngemäß vollständig)
- Editor für Präsentationen auf Basis mkslides/reveal.js. Gibt .md aus, dazu Formate, mit denen Kollegen ohne mkslides etwas anfangen können.
- Text hineinziehen oder schreiben ergibt zunächst REINES Markdown. Erst wenn etwas angepasst wird (Ausrichtung, Spalten ...), wird die Ausgabe komplexer (HTML drumherum), und nur an dieser Stelle.
- Optionen wie zwei Spalten, linksbündig, zentriert, rechtsbündig.
- Aussehen und Bausteine wie in den bisherigen Folien: Arbeitsauftrag, Gruppenverteilung, Countdown, Wortspeicher usw.
- Weitgehend ohne Maus bedienbar: Alt drücken zeigt Nummern an den Elementen, Alt+1 springt z. B. in die Überschrift, Alt+2 ins Textfeld. Im Textfeld schreibt man Markdown, kann Überschrift, fett usw. aber auch wie in PowerPoint anklicken.
- Taste/Knopf oben: Wechsel zwischen Folienansicht und Markdown-Ansicht der ganzen Datei.
- Live-Vorschau (entschieden: reveal.js direkt im Browser, dieselbe Technik wie mkslides, kein Programmstart nötig).
- PowerPoint-Export, falls machbar.
- Animationen: festlegen, was nacheinander erscheint. Mit echten reveal-Fragmenten, NICHT mit mehreren Folien.

## Quellen (nur lesen)
- ~/austausch/build_stunde.py : Direktiven GRUPPEN und COUNTDOWN, maßgeblich für Syntax und Aussehen
- ~/austausch/**/slides.md : etwa 20 echte Foliensätze, z. B. "1_6/07_Excel Diagramme/slides/slides.md"
- ~/austausch/Skills/praesentation-zu-mkslides.zip : references/vorlage.md mit den Formatvorlagen
- ~/nimals.de/stunden/vorlage/, ~/nimals.de/stunden-holen.py, ~/nimals.de/Webseite/stunden/technik/ : fertige reveal-Anzeige mit Gruppen im Browser (stunde.js, namen.js) und reveal-Dateien, dürfen übernommen werden (LIZENZEN beachten)
- ~/vibe-learning/CLAUDE.md und PRINZIPIEN.md : zuerst lesen, sie gelten
- ~/vibe-learning/pb_public/IT/html/ : HTML-Editor mit CodeMirror, wiederverwenden
- ~/vibe-learning/pb_public/IT/tools/ : md-arbeitsblatt.html, pixel-editor.html, pdf-anordnen.html als Vorbild für Werkzeugseiten

## Dateien in ~/vibe-learning/pb_public/IT/tools/ und wer sie schreibt
- praesentation-kern.js, lib/reveal-paket.js, lib/reveal/ (Quellen), werkzeuge/reveal-paket.py : Jonas (Kern)
- praesentation.html, praesentation.css, praesentation.js : Miriam (Oberfläche), dazu Eintrag in katalog.js/index und standalone/
- praesentation-pptx.js, lib/ für die pptx-Bibliothek : Tarek (PowerPoint)
- lib/LIZENZEN.md : jeder ergänzt nur seine Zeilen
Fremde Dateien nicht ändern, sondern im Bericht nennen, was fehlt.
Alles muss auch per Doppelklick (file://) laufen: klassische <script src>, kein fetch, keine ES-Module, kein CDN, keine fremden Server.

## Kern: window.Praesentation (in node auch module.exports)
lesen(md) -> Satz ; schreiben(satz) -> md
Unverändertes muss byte-genau wieder herauskommen: schreiben(lesen(md)) === md für alle echten slides.md. Jede Folie und jedes Element merkt sich deshalb `roh`; nur Geändertes wird neu erzeugt. Was der Kern nicht versteht, wird ein Element vom Typ 'html' und bleibt unangetastet.

Satz    = { kopf: {titel, autor, datum, thema, breite, hoehe}, kopfRoh, stilRoh, folien:[Folie] }
Folie   = { id, trenner:'---'|'--', elemente:[Element], notizen:string, attribute:string /* .slide-Kommentar */, roh }
Element = { id, typ, text, opts, kinder?, spalten?, daten?, roh }
  typ 'titel'        text = Markdown inkl. # / ##, auch zwei Zeilen "# A\n## B"
  typ 'text'         text = beliebiges Markdown (Listen, Tabellen, Code ...)
  typ 'bild'         daten {quelle, alt, hoehe}
  typ 'spalten'      spalten [{breite?, elemente:[Element]}], 2 oder 3
  typ 'auftrag'      kinder [Element], Form exakt wie <div class="arbeitsauftrag"> in den Vorlagen; daten {sozialform:'einzel'|'partner'|'gruppe'|''}
  typ 'wortspeicher' daten {titel, begriffe:[string]}
  typ 'gruppen'      daten = JSON der GRUPPEN-Direktive
  typ 'countdown'    daten {zeit, ton}
  typ 'html'         text = roh
opts = { ausrichtung:''|'links'|'mitte'|'rechts', groesse?:number, einblenden: null | {art:'ganz'|'punkte', index?:number, effekt?:string} }
  Ohne opts: reines Markdown. Mit opts: kleinstmögliche Hülle, die mkslides 2.0.24 OHNE Zusatzskript versteht
  ('punkte' = <!-- .element: class="fragment" --> je Listenpunkt, 'ganz' = <div class="fragment"> oder .element-Kommentar).

neuesElement(typ, vorgaben?) -> Element
geaendert(objekt) : nach jeder Änderung an Folie/Element aufrufen, verwirft roh (auch bei den Eltern)
ausText(text) -> [Folie] : hineingezogener Text; bleibt wörtlich, Folientrenner nur bei --- 
einblendungen(folie) -> [{elementId, art, index, punkt?}] : tatsächliche Reihenfolge
html(satz, {bilder: {pfad: dataURL}, folie?: nummer, namen?: bool, bearbeiten?: bool}) -> vollständiges, eigenständiges HTML-Dokument mit eingebettetem reveal (aus REVEAL_PAKET). Ergebnis dient der Vorschau (iframe srcdoc) UND als Export für Kollegen. GRUPPEN und COUNTDOWN funktionieren darin; Schülernamen stehen nie im Export.
  Steuerung der Vorschau per postMessage: {art:'zeige', folie, schritt} hinein, {art:'folie', folie, schritt} heraus; {art:'satz', markdown, bilder, folie} tauscht den Inhalt ohne Neuladen.
stil : der Standard-CSS-Block (arbeitsauftrag) aus den Vorlagen; wird nur in die .md geschrieben, wenn ein Arbeitsauftrag vorkommt und noch kein Stil da ist.

## PowerPoint: window.PraesentationPptx
exportieren(satz, {bilder:{pfad:dataURL}}) -> Promise<{blob, hinweise:[string]}>
hinweise nennt in Lehrersprache, was nicht übernommen werden konnte.

## Rechner schonen (wichtig, die Lehrkraft arbeitet gleichzeitig daran)
- Jeder Aufruf von chromium, soffice oder pdftoppm NUR so:
  flock /tmp/claude-1001/s/786319680057/scratchpad/schwer.lock nice -n 19 <befehl>
  Damit läuft über alle Agenten hinweg immer nur einer. Danach schließen, keine Endlosprozesse, kein Dauer-Watch.
- Screenshots höchstens 1920x1080, Raster höchstens 150 dpi, Zwischendateien gleich löschen.
- Tests: playwright-core@1.56.1 im eigenen Scratchpad-Unterordner, executablePath /usr/bin/chromium, Seiten über ctx.route("http://localhost:8765/**") direkt aus pb_public ausliefern (kein Hintergrund-Server).
- Keine eigenen Unteragenten starten.

## Sonst
- Oberfläche, Kommentare, Namen im Code deutsch wie im Repo. Kurze, klare Texte ohne Werbeton.
- Nicht committen, nicht pushen. Unversionierte Dateien der Lehrkraft (access_aufgaben) nicht anfassen. ~/austausch und ~/nimals.de nicht ändern.
- Temporäres nur in /tmp/claude-1001/s/786319680057/scratchpad/<dein name>/
- Bericht am Ende: was fertig ist, was wie getestet wurde (mit Ergebnis), was nicht geht oder ungetestet ist, Abweichungen vom Vertrag.
