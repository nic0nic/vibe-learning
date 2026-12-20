#!/usr/bin/env python3
"""Baut pb_public/IT/tools/arbeitsblatt-skins.js aus pb_public/IT/tools/skins/<name>/skin.css.

Schriften und Symbole (url(...) in skin.css) werden als data-URI eingebettet, damit die Skins auch in der
Einzeldatei und im Skill html-arbeitsblatt (blatt.js) ohne weitere Dateien funktionieren.
Aufruf im Ordner vibe-learning: python3 werkzeuge/arbeitsblatt-skins.py
Nach jeder Änderung an einem Skin ausführen, danach einzeldateien.py, bycs-pakete.py und im Skill-Repo
werkzeuge/vibe-learning-holen.py.
"""
import base64, json, pathlib, re, sys

TOOLS = pathlib.Path(__file__).resolve().parent.parent / "pb_public" / "IT" / "tools"
REIHENFOLGE = ["lehrbuch", "klar", "freundlich", "technik", "klassik_ab"]   # so erscheinen sie in der Auswahl
MIME = {"woff2": "font/woff2", "woff": "font/woff", "ttf": "font/ttf", "otf": "font/otf", "svg": "image/svg+xml", "png": "image/png"}


def einbetten(css, ordner):
    def ersetze(m):
        url = m.group(2)
        if re.match(r"(data:|https?:|#)", url):
            return m.group(0)
        f = (ordner / url).resolve()
        endung = f.suffix[1:].lower()
        if not f.is_file() or endung not in MIME:
            sys.exit(f"{ordner.name}/skin.css: {url} fehlt oder geht nicht")
        return f"url(data:{MIME[endung]};base64,{base64.b64encode(f.read_bytes()).decode()})"
    return re.sub(r"url\((['\"]?)([^'\")]+)\1\)", ersetze, css)


def main():
    namen = [n for n in REIHENFOLGE if (TOOLS / "skins" / n / "skin.css").is_file()]
    namen += sorted(p.name for p in (TOOLS / "skins").iterdir() if p.is_dir() and p.name not in namen and (p / "skin.css").is_file())
    skins = {}
    for n in namen:
        d = TOOLS / "skins" / n
        css = (d / "skin.css").read_text(encoding="utf-8")
        titel = re.search(r"Skin\s+„([^“]+)“(?:\s*\(auch:\s*([^)]+)\))?", css)     # Skin „Klassik AB“ (auch: Klassik Arbeitsblatt)
        name = titel.group(1) if titel else n.capitalize()
        namen_alle = {re.sub(r"[\s-]+", "_", x.strip().lower()) for x in (name, titel and titel.group(2) or "") if x}
        skins[n] = {"name": name, "auch": sorted(namen_alle - {n}), "css": einbetten(css, d)}
    js = ("/* arbeitsblatt-skins.js – erzeugt von werkzeuge/arbeitsblatt-skins.py aus IT/tools/skins/, nicht von Hand ändern.\n"
          " * Arbeitsblatt.seite() hängt das CSS an, wenn im Vorspann „skin: <name>“ steht. Ohne Angabe: Standard. */\n"
          "(function(){var w=typeof window!=='undefined'?window:globalThis;w.ArbeitsblattSkins=" +
          json.dumps(skins, ensure_ascii=False).replace("</", "<\\/") + ";})();\n")
    (TOOLS / "arbeitsblatt-skins.js").write_text(js, encoding="utf-8")
    print(f"arbeitsblatt-skins.js: {', '.join(f'{k} ({v['name']})' for k, v in skins.items())}, {len(js) // 1024} KB")


if __name__ == "__main__":
    main()
