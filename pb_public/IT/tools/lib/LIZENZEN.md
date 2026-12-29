# Fremde Bibliotheken für PDF anordnen (`../pdf-anordnen.html`)

| Datei | Herkunft | Lizenz |
|---|---|---|
| `pdf.min.js`, `pdf.worker.min.js` | pdfjs-dist 3.11.174 (`legacy/build/`), Mozilla pdf.js | Apache-2.0 |
| `pdf-lib.min.js` | pdf-lib 1.17.1 (`dist/pdf-lib.min.js`, Zeile `sourceMappingURL` entfernt) | MIT |

pdf.js zeichnet die Vorschaubilder, pdf-lib setzt die neue PDF zusammen.
Version 3 von pdf.js, weil es dort noch eine Fassung ohne ES-Module gibt (läuft per Doppelklick).

# Fremde Bibliothek für den PowerPoint-Export (`../praesentation-pptx.js`)

| Datei | Herkunft | Lizenz |
|---|---|---|
| `pptxgen.bundle.js` | PptxGenJS 4.0.1 (`dist/pptxgen.bundle.js`, Zeile `sourceMappingURL` entfernt), © 2015–2022 Brent Ely. Enthält JSZip 3.10.1 (© Stuart Knightley u. a.) mit pako (© Vitaly Puzrin, Andrei Tuputcyn). | MIT |

## Präsentationen (`../praesentation.html`, Kern `../praesentation-kern.js`)

| Datei | Herkunft | Lizenz |
|---|---|---|
| `reveal/reveal.js`, `reveal.css`, `markdown.js`, `solarized.css` | reveal.js 6.0.2, unverändert aus mkslides 2.0.24 (`assets/reveal.js/dist/`); darin fitty, marked, marked-smartypants, smartypants, Schrift League Gothic | MIT, BSD-3-Clause (marked/smartypants), OFL 1.1 (Schrift) |
| `reveal/highlight-*.js`, `monokai.css` | highlight.js 11.12.0, aus mkslides 2.0.24, nur sechs Sprachen | BSD-3-Clause |
| `reveal/lato-latin-*.woff2` | Lato aus `@fontsource/lato` 5.3.1 | OFL 1.1 |
| `reveal-paket.js` | erzeugt aus `reveal/` mit `werkzeuge/reveal-paket.py` | wie oben |

Volltexte: `reveal/LIZENZEN.txt`.
