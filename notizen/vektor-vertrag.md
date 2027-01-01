# Vektorgrafik-Editor: gemeinsamer Vertrag

## Wunsch der Lehrkraft
Neben dem Pixel-Editor ein Vektorgrafik-Editor **mit demselben Aufbau** (Menüzeile, Werkzeugkasten und Werkzeugeinstellungen links, Bild in der Mitte, einklappbare Fenster rechts, Statuszeile). Alles aus dem Lehrplan IT 1.5 zur Vektorgrafik soll damit umsetzbar sein. Erste Ausbaustufe: die wichtigen Funktionen, dafür zuverlässig. Zielgruppe: Realschule, Schüler ohne Vorwissen, und ihre Lehrkraft.

## Lehrplan → Funktion
| Lehrplan IT 1.5 | im Editor |
|---|---|
| geometrisch beschreibbare Formen | Fenster „Objekt“ zeigt und ändert die Geometrie (x, y, Breite, Radius …); Fenster „SVG-Code“ zeigt den Code des gewählten Objekts |
| Merkmale, Unterschied zu Pixelgrafik | „Pixel-Vergleich“: derselbe Ausschnitt als Vektor und als Pixelbild nebeneinander, stufenlos vergrößerbar |
| Anwendungsgebiete: Schrift, Logo, Karte, technische Zeichnung | Text, Pfade mit Knoten, Raster mit Einrasten, Maße in mm, Bild als Vorlage zum Nachzeichnen |
| Dateigröße, Farbtiefe, Farbmodell, Auflösung | Export-Dialog mit Pixelmaßen, dpi, Farbtiefe und echter Dateigröße; Farbwähler mit RGB, HSL und CMYK (Näherung) |
| Vergleich von Dateiformaten | Tabelle SVG / PNG / JPG / WebP: Dateigröße, Transparenz, verlustfrei, frei skalierbar, Einsatz |
| färben, gruppieren, skalieren, rendern | Füllung, Kontur, Verlauf; Gruppen (auch verschachtelt); Griffe zum Skalieren und Drehen; „Rendern“ als Pixelbild |
| Manipulation von Diagrammen | Diagramm aus Daten einfügen (lauter normale Objekte), dann verändern; „Diagramm prüfen“ vergleicht gezeichnete Größen mit den Werten |

Nicht in dieser Stufe: Text in Pfade umwandeln, boolesche Operationen, Vektoranimation (2.8.2), PDF-Export.

## Dateien in pb_public/IT/tools/ und wer sie schreibt
- `vektor-kern.js` (window.VektorKern, in Node auch module.exports): **Jonas**
- `vektor-editor.html`, `.css`, `.js`, dazu Einträge in `pb_public/katalog.js` und `pb_public/datenschutz.html`: **Miriam**
- `vektor-werk.js` (window.VektorWerk: Rendern, Formate, Farbmodelle, Pixel-Vergleich, Diagramme): **Tarek**

Fremde Dateien nicht ändern, sondern dem Zuständigen bzw. im Bericht sagen, was fehlt. `pixel-editor.html` nur lesen. `standalone/` und `bycs/` nicht neu bauen, das macht die Leitung am Schluss.
Alles muss per Doppelklick (file://) laufen: klassische `<script src>`, kein fetch, keine ES-Module, kein CDN, keine neuen Fremdbibliotheken.

## Datenmodell (reines JSON)
Maße in px, 96 px = 25,4 mm. Farben immer `#rrggbb`. y zeigt nach unten.
```
Doc   = {format:'vektor/1', name, b, h, hintergrund:null|Farbe, aktiv:Index, ebenen:[Ebene]}   // ebenen[0] ist unten
Ebene = {id, name, sichtbar, gesperrt, deckkraft, objekte:[Obj]}                                // objekte[0] ist unten
Obj gemeinsam: id, typ, name, sichtbar, gesperrt, deckkraft 0..1, m:[a,b,c,d,e,f],
  fuellung: null | Farbe | {art:'linear'|'radial', von, nach, winkel}, kontur: null|Farbe, konturbreite,
  strich:''|'gestrichelt'|'gepunktet', enden:'stumpf'|'rund', ecken:'spitz'|'rund', pfeilAnfang, pfeilEnde (nur linie, offener pfad)
rechteck {x,y,b,h,r}   ellipse {cx,cy,rx,ry}   linie {x1,y1,x2,y2}
vieleck  {cx,cy,radius,zacken,stern:bool,innen:0..1,winkel}
pfad     {teile:[{zu:bool, punkte:[{x,y,ein:[x,y]|null,aus:[x,y]|null,art:'eck'|'glatt'}]}]}   // ein/aus absolute Griffe
text     {x,y,text (mehrzeilig),groesse,schrift,fett,kursiv,anker:'links'|'mitte'|'rechts'}
bild     {x,y,b,h,daten:dataURL}   nur png/jpeg/webp/gif
gruppe   {kinder:[Obj], diagramm?:{…}}
```
`m` ist die Identität, solange die Änderung verlustfrei in die Geometrie eingerechnet werden kann (Verschieben immer, Skalieren ungedrehter Formen), damit das Fenster „Objekt“ verständliche Zahlen zeigt. Gedrehtes bleibt in `m`.

## VektorKern
Ohne DOM lauffähig, außer `svgLesen` und `textMessen`.
- `neuesDoc(b,h)`, `neuesObjekt(typ, werte)`, `neueEbene(name)`, `kopie(obj)` (neue ids, auch in Kindern), `docPruefen(json) -> Doc` (fremdes Projekt säubern, wirft Error mit deutschem Text)
- `finden(doc,id) -> {obj, eltern, liste, index, ebene}`, `alle(doc)`
- `matrix`: `mal(a,b)`, `invers(m)`, `punkt(m,x,y)`, `verschieben(dx,dy)`, `drehen(grad,cx,cy)`, `skalieren(sx,sy,cx,cy)`
- `transformieren(obj, m, {konturMit:false})`: ändert obj, rechnet wo möglich ein; Gruppen geben an die Kinder weiter
- `weltMatrix(doc,id)`, `kasten(obj|objs, {mitKontur}) -> {x,y,b,h}` (genau auch bei Kurven und Drehung), `drehwinkel(obj)`, `textMessen(obj)`
- `treffer(doc,x,y,toleranz) -> id|null` (oberstes sichtbares, ungesperrtes Objekt; bei Gruppen die äußerste; `{tief:true}` das Kind), `imRahmen(doc,rechteck) -> [id]` (ganz darin)
- `gruppieren(doc,ids) -> id`, `aufloesen(doc,id) -> ids`, `ordnen(doc,ids,'vorn'|'vor'|'zurueck'|'hinten')`, `ausrichten(doc,ids,'links'|'mitteX'|'rechts'|'oben'|'mitteY'|'unten', bezug:'auswahl'|'blatt')`, `verteilen(doc,ids,'x'|'y')`, `loeschen(doc,ids)`
- `inPfad(obj) -> Obj vom Typ pfad` (nicht text, bild, gruppe), `knotenEinfuegen(obj,teil,nach,t)`, `knotenLoeschen(obj,teil,i)`, `knotenArt(obj,teil,i,art)`, `naechsteStelle(obj,x,y) -> {teil,nach,t,x,y,abstand}`, `freihand(punkte, glaettung) -> pfad-Teile` (wenige Knoten)
- `svg(doc, {auswahl?:[ids], einrueckung:true, huelle:true}) -> string`: sauberes, lesbares SVG, Ebenen als `<g>`, sprechende Elemente (`rect`, `circle` bei rx=ry, `polygon`, `path`). `objektSvg(obj) -> string` für das Fenster „SVG-Code“. Die Bühne zeichnet mit demselben Code.
- `svgLesen(text) -> {doc, hinweise:[string]}`: DOMParser, **Positivliste** von Elementen und Attributen; Skripte, Ereignisattribute, foreignObject, externe Verweise und data:image/svg+xml fallen weg. Kann auch viewBox, transform, style-Attribut, einfache Klassen-CSS, use, alle Pfadbefehle (auch Bögen), Inkscape-Ebenen. Fremdes SVG kommt nie per innerHTML auf die Seite.
Texte und Namen immer maskieren. `svgLesen(svg(doc))` muss dieselbe Grafik ergeben.

## VektorWerk
- `farbe`: `hexZuRgb, rgbZuHex, rgbZuHsl, hslZuRgb, rgbZuCmyk, cmykZuRgb`
- `rendern(doc, {breite, format:'png'|'jpg'|'webp', guete, hintergrund, auswahl, dpi}) -> Promise<{blob, breite, hoehe, bytes}>`; dpi wird in PNG (pHYs) und JPG (JFIF) eingetragen. Obergrenze für Pixelzahl mit verständlicher Meldung. Muss auch unter file:// gehen (data-URL statt blob, Leinwand darf nicht „tainted“ werden).
- `formatVergleich(doc, {breite}) -> Promise<[{format, bytes, blob, farbtiefe, transparenz, verlustfrei, skalierbar, einsatz}]>`
- `exportDialog(el, doc, {name, herunterladen(blob,name)})`, `vergleichDialog(el, doc)`, `pixelVergleich(el, doc)`, `diagrammDialog(el, startwerte, fertig(gruppe))`, `pruefDialog(el, gruppe)`: bauen ihren Inhalt in das übergebene leere Element im Dialog und liefern `{aufraeumen()}`. Klassen aus der Oberfläche nutzen (`btn`, `btn haupt`, `feld`, `seg`, `reihe`, `klein`), eigenes CSS mit Vorsatz `vw-` als `<style>` einmalig einhängen; Farben nur über die vorhandenen CSS-Variablen (hell und dunkel).
- `diagramm({art:'saeulen'|'balken'|'linie'|'kreis', titel, einheit, werte:[{name,wert}], achse:{min,max,schritt}|null, x,y,b,h}) -> Obj gruppe`. Alle Teile normale Objekte mit sprechenden Namen („Säule Mai“), Teile mit Wert tragen `rolle:'wert', nr`. Die Daten stehen in `gruppe.diagramm`. Achsenbeginn ungleich 0 ist absichtlich erlaubt.
- `diagrammPruefen(gruppe) -> {ok, befunde:[{art, teil, text, soll, ist}]}`: misst die wirkliche Geometrie (auch nach Verschieben, Skalieren, Umgruppieren): Größenverhältnis gegen Werteverhältnis, abgeschnittene Achse, geänderte Beschriftung, verbreiterte Säulen (Flächeneindruck), Kreiswinkel, fehlende Teile. Sätze schülergerecht, z. B. „Säule Mai ist 3-mal so hoch wie Säule April, der Wert ist aber nur 1,2-mal so groß.“ Gleichmäßiges Skalieren der ganzen Gruppe ist keine Manipulation.
Der Kern erhält `diagramm`, `rolle` und `nr` beim Kopieren, Speichern und im SVG (data-Attribute).

## Oberfläche
- Aufbau, Maße, Farben, Menüverhalten, Fenster (einklappen, Höhe und Breite ziehen), Meldungen, Dialoge wie `pixel-editor.html`; `struktogramm.css` einbinden. Tool-id `vektoreditor`, Gruppe „Bilder und Farben“, Titel „Vektorgrafik-Editor“.
- Werkzeuge: Auswählen (V), Knoten bearbeiten (N), Rechteck (R), Ellipse (O), Linie/Pfeil (L), Vieleck/Stern (S), Pfad (P), Freihand (B), Text (T), Pipette (I), Hand (H, auch Leertaste), Lupe (Z). Umschalt: Quadrat, Kreis, 45°, gleichmäßig. Gleiche Tasten wie im Pixel-Editor, wo es das Werkzeug dort gibt.
- Auswahl: Klick, Umschalt+Klick, Rahmen, Doppelklick in die Gruppe; acht Griffe und Drehgriff; Pfeiltasten (Umschalt = 10); Alt+Ziehen kopiert.
- Rechts: Objekt (Geometrie, px oder mm), Füllung und Kontur, Farben (RGB/HSL/CMYK und Paletten), Ausrichten, Ebenen mit aufklappbaren Objekten (Ziehen, Auge, Schloss, Umbenennen), SVG-Code.
- Menüs: Datei (Neu, Öffnen SVG/Projekt, Bild einfügen, SVG speichern, Rendern als Pixelbild, Projekt speichern), Bearbeiten, Objekt (gruppieren Strg+G, auflösen Strg+Umschalt+G, ordnen, ausrichten, spiegeln, in Pfad umwandeln), Ebene, Diagramm (einfügen, Daten ändern, prüfen), Ansicht (Raster, Einrasten, Zoom, Umrissansicht, Pixel-Vergleich, Formate vergleichen, Tastenkürzel).
- Zeichenfläche: ein `<svg>` mit Knoten, die sich nur bei Änderung des Objekts erneuern. Griffe in eigener Schicht mit gleichbleibender Größe.
- Rückgängig: bis 100 Schritte, unveränderte Objekte teilen sich den Speicher; ein Ziehvorgang ist ein Schritt.
- Speicher im Browser: `vektor-doc`, `vektor-opt`, `vektor-farben`, `vektor-dock`. Projektdatei `.vektor.json`.

## Rechner schonen (wichtig, die Lehrkraft arbeitet gleichzeitig daran)
- Jeder Chromium-Aufruf NUR so: `flock /tmp/claude-1001/s/924103842984/scratchpad/schwer.lock nice -n 19 <befehl>`. So läuft über alle Agenten hinweg immer nur einer. Browser am Ende immer schließen, Zeitlimit je Lauf 3 Minuten, keine Endlosprozesse.
- Screenshots höchstens 1920x1080, nur wenige, danach löschen. Möglichst viel mit reinem Node prüfen.
- Browsertests: playwright-core@1.56.1 im eigenen Scratchpad-Ordner, executablePath /usr/bin/chromium, Seiten über `ctx.route("http://localhost:8765/**")` direkt aus pb_public ausliefern (kein Hintergrund-Server).
- Keine eigenen Unteragenten. Nur selbst gestartete Prozesse beenden.

## Sonst
- Zuerst CLAUDE.md und PRINZIPIEN.md lesen. Oberfläche, Kommentare und Namen deutsch wie im Repo, Kopfkommentar je Datei. Kurze, klare Texte ohne Werbeton.
- Nicht committen, nicht pushen. Unversionierte Dateien der Lehrkraft (access_aufgaben) nicht anfassen.
- Temporäres nur in /tmp/claude-1001/s/924103842984/scratchpad/<dein name>/
- Bericht am Ende: was fertig ist, was wie getestet wurde (mit Ergebnis), was nicht geht oder ungetestet ist, Abweichungen vom Vertrag.

## Entscheidungen der Lehrkraft (01.01.2027) – gehen allem oben vor
- Das Produkt darf nicht unübersichtlich werden. Nicht eindeutige Funktionen vorher erfragen.
- Fenster „SVG-Code“: ja, einklappbar, anfangs eingeklappt.
- Farbwähler: RGB (mit Hex) und CMYK (Näherung). Kein HSL.
- Diagramme: gar nicht. Kein Menü, kein Dialog, keine Prüfung; `diagramm`, `rolle`, `nr` entfallen auch im Kern.
- Formatvergleich: nicht ausgewählt, entfällt. Der Export-Dialog zeigt Pixelmaße, dpi, Farbtiefe und Dateigröße nur für das gewählte Format.
- Pixel-Vergleich: nicht im Editor, sondern **später als eigenes Tool**. Aus dem Editor heraus soll sich dann die fertige SVG dort öffnen lassen, Vektor und Pixelbild über- oder nebeneinander. Jetzt noch nichts davon bauen.
- Dateigrößen: 1 KB = 1024 Byte (wie im Windows-Explorer). Der Export-Dialog bietet kein „nur Auswahl“.

## Zweite Runde, Entscheidungen der Lehrkraft (01.01.2027)
- Blattgröße und Hintergrund nachträglich ändern: ja.
- Nach dem Zeichnen springt das Werkzeug auf „Auswählen“: bleibt Standard, in einem Menü „Optionen“ per Haken umstellbar. Solche Einstellungen stehen dort gesammelt.
- Kontur wächst beim Skalieren nicht mit. Die Dicke muss sich danach aber einfach einstellen lassen.
- Hilfslinien beim Ziehen: ja, vor allem „mittig“.
- Menüpunkt „Bild als Vorlage zum Nachzeichnen“: ja.
- Vorlage: bleibt beim Speichern als SVG und beim Rendern automatisch weg, im Projekt und im Entwurf bleibt sie erhalten.
- Hilfslinien beim Setzen von Pfadpunkten: per Schalter beim Werkzeug „Pfad“, Standard aus.

## Vierte Runde: Bedienung näher an Inkscape (Wunsch der Lehrkraft, 01.01.2027)
Geht den früheren Tastenangaben vor.
| Vorgang | Strg | Umschalt |
|---|---|---|
| Rechteck, Ellipse zeichnen | Quadrat, Kreis | vom Mittelpunkt aus |
| Linie, Pfadpunkt | Winkel in 15°-Schritten | ohne Einrasten |
| Vieleck, Stern zeichnen | Winkel in 15°-Schritten | ohne Einrasten |
| Verschieben | nur waagrecht oder senkrecht | ohne Einrasten |
| Skalieren | Seitenverhältnis bleibt | um die Mitte |
| Drehen | 15°-Schritte | um die gegenüberliegende Ecke |
| Knoten, Hebel ziehen | nur waagrecht/senkrecht, Hebel 15° | ohne Einrasten |
| Klick auf ein Objekt | wählt das Objekt in der Gruppe | zur Auswahl dazu / heraus |
Strg+Umschalt verbindet beides. Ein zweiter Klick auf ein gewähltes Objekt wechselt zwischen Größen- und Drehgriffen (Ecken drehen).
Tasten: Bild ↑/↓ eins nach vorn/hinten, Pos1/Ende ganz nach vorn/hinten, Tab nächstes Objekt, Eingabe beendet den Pfad, Rück entfernt den letzten Pfadpunkt, Strg+Umschalt+C in Pfad umwandeln. Farbfeld in der Palette: Klick Füllung, Umschalt+Klick Kontur.
Werkzeugbuchstaben wie Inkscape (Entscheidung der Lehrkraft): S Auswählen, N Knoten, R Rechteck, E Ellipse, * Vieleck/Stern, B Pfad, P Freihand, T Text, D Pipette, Z Lupe. L (Linie) und H (Hand) gibt es in Inkscape so nicht, sie bleiben.
Mausrad zoomt weiterhin direkt, wie im Pixel-Editor.
