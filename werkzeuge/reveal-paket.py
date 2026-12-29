#!/usr/bin/env python3
"""Baut pb_public/IT/tools/lib/reveal-paket.js aus den Dateien in pb_public/IT/tools/lib/reveal/.

Der Präsentationen-Editor bettet reveal.js in die Vorschau und in exportierte Dateien ein. Per Doppelklick (file://) kann
eine Seite keine anderen Dateien lesen, deshalb stehen hier alle Teile als Zeichenketten in einer JS-Datei.
Schriften werden als data-URI eingesetzt, die Google-Schrift im Thema durch die mitgelieferte Lato ersetzt.
Aufruf im Ordner vibe-learning: python3 werkzeuge/reveal-paket.py
Neue Fassung: Dateien aus mkslides/assets/reveal.js/dist holen, damit die Vorschau zu mkslides passt.
"""
import base64, json, pathlib, re, sys

LIB = pathlib.Path(__file__).resolve().parent.parent / "pb_public" / "IT" / "tools" / "lib"
Q = LIB / "reveal"
SPRACHEN = ["python", "sql", "xml", "css", "javascript", "json"]     # xml enthält HTML


def lies(name):
    return (Q / name).read_text(encoding="utf-8")


def main():
    thema, n = re.subn(r'@import\s+"https://fonts\.googleapis\.com[^"]*";', "", lies("solarized.css"))
    if n != 1 or re.search(r"https?://", thema):
        sys.exit("solarized.css: Google-Schrift nicht gefunden oder andere fremde Adresse")
    lato = "".join(
        "@font-face{font-family:Lato;font-style:%s;font-weight:%s;src:url(data:font/woff2;base64,%s) format('woff2')}\n"
        % (stil, dicke, base64.b64encode((Q / f"lato-latin-{dicke}-{stil}.woff2").read_bytes()).decode())
        for dicke in (400, 700) for stil in ("normal", "italic"))
    kern, n = re.subn(r"export\s*\{\s*([\w$]+) as default\s*\};?", r"globalThis.hljs=\1;", lies("highlight-core.js"))
    if n != 1:
        sys.exit("highlight-core.js: export nicht gefunden")
    highlight = "(function(){" + kern + "})();\n" + "\n".join(lies(f"highlight-{s}.js") for s in SPRACHEN)
    paket = {"version": re.search(r"reveal\.js (\d+\.\d+\.\d+)", lies("LIZENZEN.txt")).group(1),
             "reveal": lies("reveal.js"), "css": lies("reveal.css"), "markdown": lies("markdown.js"),
             "thema": lato + thema, "highlight": highlight, "codestil": lies("monokai.css")}
    js = ("/* reveal-paket.js – erzeugt von werkzeuge/reveal-paket.py aus lib/reveal/, nicht von Hand ändern.\n"
          " * REVEAL_PAKET = {version, reveal, css, markdown, thema, highlight, codestil}: Quelltexte als Zeichenketten.\n"
          " * Lizenzen: lib/reveal/LIZENZEN.txt */\n"
          "(function(){var w=typeof window!=='undefined'?window:globalThis;w.REVEAL_PAKET="
          + json.dumps(paket, ensure_ascii=False).replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
          + ";})();\n")
    (LIB / "reveal-paket.js").write_text(js, encoding="utf-8")
    print(f"reveal-paket.js: reveal.js {paket['version']}, {len(js.encode()) // 1024} KB")


if __name__ == "__main__":
    main()
