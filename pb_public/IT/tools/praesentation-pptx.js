/*
 * PowerPoint-Export des Präsentationen-Editors.
 *
 *   PraesentationPptx.exportieren(satz, {bilder: {pfad: dataURL}}) -> Promise<{blob, hinweise: [string]}>
 *     satz      wie in praesentation-kern.js beschrieben
 *     hinweise  in Lehrersprache: was nicht oder anders übernommen wurde
 *
 * Braucht lib/pptxgen.bundle.js (PptxGenJS mit JSZip) und praesentation-kern.js, beide vorher einbinden.
 *
 * Ablauf: Markdown/HTML der Folie -> Baum -> Stile (kleiner CSS-Ausschnitt) -> Layout in Pixeln wie bei
 * reveal -> Formen. PptxGenJS baut Datei, Bilder, Formen und Tabellen; Absätze, Gruppierungen und
 * Animationen („Erscheinen“ beim Klick) schreibt dieser Code danach selbst in die Folien-XML.
 */
(function (global) {
"use strict";

// ---------------------------------------------------------------- Aussehen

// Hintergrund, Text, Überschrift, Link; Namen wie in reveal
const THEMEN = {
  solarized: ["fdf6e3", "657b83", "586e75", "268bd2"],
  black: ["191919", "ffffff", "ffffff", "42affa"], white: ["ffffff", "222222", "222222", "2a76dd"],
  league: ["2b2b2b", "eeeeee", "eeeeee", "13daec"], beige: ["f7f3de", "333333", "333333", "8b743d"],
  night: ["111111", "eeeeee", "eeeeee", "e7ad52"], serif: ["f0f1eb", "000000", "383d3d", "51483d"],
  simple: ["ffffff", "000000", "000000", "00008b"], sky: ["f7fbfc", "333333", "333333", "3b759e"],
  moon: ["002b36", "93a1a1", "eee8d5", "268bd2"], blood: ["222222", "eeeeee", "eeeeee", "aa2233"],
};
// Überall vorhanden: in Office selbst, unter Linux springen Liberation Sans und Mono mit gleichen Breiten ein
const TITELSCHRIFT = "Arial";
const TEXTSCHRIFT = "Arial";
const CODESCHRIFT = "Courier New";
const ZEILE = 1.15;              // Zeilenhöhe von Arial bei einfachem Abstand

// Überschriften kleiner und ohne Großschreibung, weil Arial viel breiter läuft als League Gothic in reveal
const GRUNDSTIL = `
h1{font-size:2.6em;margin:0 0 20px} h2{font-size:1.5em;margin:0 0 20px} h3{font-size:1.2em;margin:0 0 20px}
h4,h5,h6{font-size:1em;margin:0 0 20px}
p{margin:20px 0} strong,b,th,dt{font-weight:bold} em,i,q{font-style:italic} u{text-decoration:underline}
s,del{text-decoration:line-through} small{font-size:.6em}
ul,ol{margin:0 0 20px} blockquote{width:70%;margin:20px auto;padding:10px 20px;font-style:italic;background:#ffffff;}
pre{width:90%;margin:20px auto;text-align:left;font-size:.7em;background:#eee8d5;padding:16px 22px}
table{margin:20px auto} th,td{text-align:left;padding:.2em .5em;border-bottom:1px solid}
img{margin:20px 0} hr{margin:20px 0} x-gruppen{margin:30px 0}`;

// ---------------------------------------------------------------- Textbreite

// Zeichenbreiten in Tausendstel Geviert für U+0020–007E und U+00A0–00FF, gemessen an Liberation Sans
// (gleiche Breiten wie Arial). n: normal, b: fett
const MASSE = {
  n: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,552,400,549,333,333,333,576,537,333,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,549,611,556,556,556,556,500,556,500],
  b: [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,552,400,549,333,333,333,576,556,333,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,549,611,611,611,611,611,556,611,556] };
const EXTRA = { "–": 556, "—": 1000, "„": 500, "“": 500, "”": 500, "‚": 278, "‘": 278, "’": 278, "•": 350, "…": 1000, "€": 556, "→": 1000, "←": 1000, "↑": 500, "↓": 500, "≤": 549, "≥": 549, "≈": 549, "≠": 549, "−": 584, "ẞ": 715 };

function zeichenbreite(z, stil) {
  const c = z.codePointAt(0);
  if (c === 0xfe0f || c === 0x200d || c === 0xad) return 0;
  if (stil.schrift === "code") return c > 0x2fff ? 1200 : 600;
  const reihe = stil.fett ? "b" : "n";
  const mal = 1.015;
  const i = c >= 32 && c < 127 ? c - 32 : c >= 160 && c < 256 ? c - 65 : -1;
  if (i >= 0) return MASSE[reihe][i] * mal;
  if (EXTRA[z]) return EXTRA[z] * mal;
  return c > 0x2100 ? 1250 : 620;
}
function breite(text, stil) {
  let s = 0;
  for (const z of (stil.gross ? text.toUpperCase() : text)) s += zeichenbreite(z, stil);
  return s * stil.groesse / 1000;
}

// ---------------------------------------------------------------- Markdown -> HTML

const EMOJI = {
  bust_in_silhouette: "👤", busts_in_silhouette: "👥", family: "👪", speech_balloon: "💬", bulb: "💡", warning: "⚠️",
  white_check_mark: "✅", heavy_check_mark: "✔️", x: "❌", question: "❓", exclamation: "❗", star: "⭐", clock: "🕒",
  hourglass: "⌛", stopwatch: "⏱️", alarm_clock: "⏰", pencil: "📝", memo: "📝", pencil2: "✏️", book: "📖", books: "📚",
  computer: "💻", mag: "🔍", dart: "🎯", trophy: "🏆", tada: "🎉", smile: "😄", thinking: "🤔", point_right: "👉",
  arrow_right: "➡️", link: "🔗", email: "📧", headphones: "🎧", eyes: "👀", muscle: "💪", thumbsup: "👍", rocket: "🚀",
};
const emojis = t => t.replace(/:([a-z0-9_+-]+):/g, (g, n) => ((global.Praesentation || {}).EMOJI || {})[n] || EMOJI[n] || g);
const maskiere = t => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function zeileZuHtml(text) {
  const ablage = [];
  const weg = h => "\uE000" + (ablage.push(h) - 1) + "\uE001";
  const rein = u => maskiere(u).replace(/"/g, "&quot;");
  const innen = t => t
    .replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (g, a, c) => weg("<code>" + maskiere(c.replace(/^ (.*) $/, "$1")) + "</code>"))
    .replace(/\\([\\`*_{}[\]()#+\-.!|~<>])/g, (g, z) => weg(maskiere(z)))
    .replace(/<((?:https?:\/\/|mailto:)[^\s>]+)>/g, (g, u) => weg(`<a href="${rein(u)}">${maskiere(u)}</a>`))
    .replace(/<!--[\s\S]*?-->|<\/?[a-zA-Z][^<>]*>/g, g => weg(g))
    .replace(/!\[([^\]]*)\]\(\s*<?([^)\s>]*(?:\([^)]*\)[^)\s>]*)?)>?(?:\s+["'][^)]*["'])?\s*\)/g, (g, a, u) => weg(`<img src="${rein(u)}" alt="${rein(a)}">`))
    .replace(/\[([^\]]*)\]\(\s*<?([^)\s>]*(?:\([^)]*\)[^)\s>]*)?)>?(?:\s+["'][^)]*["'])?\s*\)/g, (g, a, u) => weg(`<a href="${rein(u)}">`) + a + weg("</a>"))
    .replace(/\bhttps?:\/\/[^\s<>\uE000]*[^\s<>\uE000.,;:!?)"'“]/g, u => weg(`<a href="${rein(u)}">${maskiere(u)}</a>`))
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*(?!\*)/g, "<strong>$1</strong>")
    .replace(/(^|[^\wäöüß])__(?=\S)([\s\S]*?\S)__(?![\wäöüß])/gi, "$1<strong>$2</strong>")
    .replace(/\*(?=[^\s*])([^*]*[^\s*])\*/g, "<em>$1</em>")
    .replace(/(^|[^\wäöüß])_(?=\S)([^_]*[^\s_])_(?![\wäöüß])/gi, "$1<em>$2</em>")
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, "<del>$1</del>")
    .replace(/(?: {2,}|\\)\n/g, "<br>\n");
  let h = innen(text);
  while (/\uE000\d+\uE001/.test(h)) h = h.replace(/\uE000(\d+)\uE001/g, (g, i) => ablage[+i]);
  return h;
}

const LISTE = /^( *)([-*+]|\d{1,9}[.)])(?: +(.*)|)$/;
const HTMLBLOCK = /^ {0,3}<\/?(address|article|aside|blockquote|center|col|colgroup|dd|details|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|iframe|legend|li|main|nav|ol|p|section|source|summary|table|tbody|td|tfoot|th|thead|tr|ul|video|audio|svg)(\s|\/?>|$)/i;
const ALLEIN = /^ {0,3}<\/?[a-zA-Z][^<>]*>\s*$/;
const TRENNZEILE = /^ {0,3}\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

function mdZuHtml(text) {
  const z = text.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n");
  const aus = [];
  let i = 0;
  const neuerBlock = l => /^ {0,3}(#{1,6}(\s|$)|```|~~~|>)/.test(l) || HTMLBLOCK.test(l) || /^ {0,3}<(!--|style|script|pre)/i.test(l) ||
    /^ {0,3}([-*_])( *\1){2,} *$/.test(l);
  const zellen = l => {
    const teile = l.trim().replace(/^\|/, "").replace(/([^\\])\|$/, "$1").replace(/\\\|/g, "\uE002").split("|");
    return teile.map(t => t.trim().replace(/\uE002/g, "|"));
  };
  while (i < z.length) {
    const l = z[i];
    let m;
    if (!l.trim()) { i++; continue; }
    if ((m = l.match(/^ {0,3}(`{3,}|~{3,})\s*(.*)$/))) {
      const ende = new RegExp("^ {0,3}" + m[1][0] + "{" + m[1].length + ",}\\s*$"), code = [];
      for (i++; i < z.length && !ende.test(z[i]); i++) code.push(z[i]);
      i++;
      aus.push("<pre><code>" + maskiere(code.join("\n")) + "</code></pre>");
      continue;
    }
    if ((m = l.match(/^ {0,3}<(!--|style|script|pre|textarea)/i))) {
      const ende = m[1] === "!--" ? /-->/ : new RegExp("</" + m[1] + ">", "i"), teil = [];
      do teil.push(z[i]); while (!ende.test(z[i++]) && i < z.length);
      aus.push(teil.join("\n"));
      continue;
    }
    if (HTMLBLOCK.test(l) || ALLEIN.test(l)) {
      const teil = [];
      while (i < z.length && z[i].trim()) teil.push(z[i++]);
      aus.push(teil.join("\n"));
      continue;
    }
    if (/^ {4}/.test(l)) {
      const code = [];
      while (i < z.length && (/^ {4}/.test(z[i]) || !z[i].trim())) code.push(z[i++].slice(4));
      aus.push("<pre><code>" + maskiere(code.join("\n").trimEnd()) + "</code></pre>");
      continue;
    }
    if ((m = l.match(/^ {0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+)?\s*$/))) {
      aus.push(`<h${m[1].length}>${zeileZuHtml(m[2] || "")}</h${m[1].length}>`);
      i++;
      continue;
    }
    if (/^ {0,3}([-*_])( *\1){2,} *$/.test(l)) { aus.push("<hr>"); i++; continue; }
    if (/^ {0,3}>/.test(l)) {
      const teil = [];
      while (i < z.length && z[i].trim() && (/^ {0,3}>/.test(z[i]) || !neuerBlock(z[i]))) teil.push(z[i++].replace(/^ {0,3}> ?/, ""));
      aus.push("<blockquote>" + mdZuHtml(teil.join("\n")) + "</blockquote>");
      continue;
    }
    if ((m = l.match(LISTE)) && m[1].length < 4) {
      const zahl = /\d/.test(m[2]), art = m[2].slice(-1);
      const punkte = [];
      let locker = false, leer = false;
      while (i < z.length) {
        const k = z[i].match(LISTE);
        if (!k || /\d/.test(k[2]) !== zahl || k[2].slice(-1) !== art || k[1].length > 3 || (neuerBlock(z[i]) && !k[3])) break;
        const einzug = k[1].length + k[2].length + 1, teil = [k[3] || ""];
        if (leer) locker = true;
        leer = false;
        for (i++; i < z.length; i++) {
          const zz = z[i];
          if (!zz.trim()) { leer = true; teil.push(""); continue; }
          const tief = zz.match(/^ */)[0].length;
          if (tief >= einzug) { if (leer) locker = locker || !LISTE.test(zz.slice(einzug)); teil.push(zz.slice(einzug)); leer = false; continue; }
          const nk = zz.match(LISTE);
          if (nk && tief >= 2 && tief > k[1].length) { teil.push(zz.slice(Math.min(tief, einzug))); leer = false; continue; }
          if (nk || leer || neuerBlock(zz)) break;
          teil.push(zz.trimStart());
        }
        punkte.push(teil.join("\n").trimEnd());
        if (i < z.length && !LISTE.test(z[i])) break;
      }
      const tag = zahl ? "ol" : "ul", start = zahl && parseInt(m[2], 10) !== 1 ? ` start="${parseInt(m[2], 10)}"` : "";
      aus.push(`<${tag}${start}>` + punkte.map(p => {
        let h = mdZuHtml(p);
        if (!locker) h = h.replace(/^<p>([\s\S]*?)<\/p>/, "$1");
        return "<li>" + h + "</li>";
      }).join("") + `</${tag}>`);
      continue;
    }
    if (l.includes("|") && i + 1 < z.length && z[i + 1].includes("-") && TRENNZEILE.test(z[i + 1]) && zellen(l).length === zellen(z[i + 1]).length) {
      const kopf = zellen(l), lage = zellen(z[i + 1]).map(t => /^:.*:$/.test(t) ? "center" : /:$/.test(t) ? "right" : /^:/.test(t) ? "left" : "");
      const zelle = (t, k, s) => `<${t}${lage[k] ? ` align="${lage[k]}"` : ""}>${zeileZuHtml(s || "")}</${t}>`;
      let h = "<table><thead><tr>" + kopf.map((s, k) => zelle("th", k, s)).join("") + "</tr></thead><tbody>";
      for (i += 2; i < z.length && z[i].trim() && !neuerBlock(z[i]); i++) {
        const r = zellen(z[i]);
        h += "<tr>" + kopf.map((s, k) => zelle("td", k, r[k])).join("") + "</tr>";
      }
      aus.push(h + "</tbody></table>");
      continue;
    }
    const absatz = [l];
    let setext = 0;
    for (i++; i < z.length && z[i].trim(); i++) {
      if (/^ {0,3}=+\s*$/.test(z[i])) { setext = 1; i++; break; }
      if (/^ {0,3}-+\s*$/.test(z[i])) { setext = 2; i++; break; }
      const k = z[i].match(LISTE);
      if (neuerBlock(z[i]) || (k && k[3] && (!/\d/.test(k[2]) || parseInt(k[2], 10) === 1))) break;
      absatz.push(z[i]);
    }
    const h = zeileZuHtml(absatz.map(s => s.trimStart()).join("\n").trimEnd());
    aus.push(setext ? `<h${setext}>${h}</h${setext}>` : `<p>${h}</p>`);
  }
  return aus.join("\n");
}

// ---------------------------------------------------------------- HTML -> Baum

const LEER = new Set(["br", "img", "hr", "input", "col", "source", "meta", "link", "wbr"]);
const INLINE = new Set(["span", "a", "strong", "b", "em", "i", "u", "s", "del", "ins", "code", "br", "sub", "sup", "small", "img", "q", "mark", "kbd", "abbr", "font", "label", "button", "input", "wbr", "cite", "var", "samp", "time", "#t"]);
const NICHT = new Set(["style", "script", "template", "head", "title"]);
const ZEICHEN = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", ndash: "–", mdash: "—", hellip: "…", euro: "€", rarr: "→", larr: "←", uarr: "↑", darr: "↓", rArr: "⇒", times: "×", middot: "·", bull: "•", deg: "°", sect: "§", copy: "©", divide: "÷", plusmn: "±", le: "≤", ge: "≥", ne: "≠", asymp: "≈", minus: "−", shy: "\u00ad", thinsp: "\u2009", ensp: "\u2002", emsp: "\u2003", bdquo: "„", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", sbquo: "‚", laquo: "«", raquo: "»", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", check: "✓", frac12: "½", frac14: "¼", sup2: "²", sup3: "³", infin: "∞" };
const zeichen = t => t.replace(/&(#x?[0-9a-f]+|\w+);/gi, (g, n) => {
  if (n[0] !== "#") return ZEICHEN[n] ?? g;
  const c = /^#x/i.test(n) ? parseInt(n.slice(2), 16) : parseInt(n.slice(1), 10);
  return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : g;
});

function attribute(t) {
  const a = {};
  for (const m of t.matchAll(/([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) a[m[1].toLowerCase()] = zeichen(m[2] ?? m[3] ?? m[4] ?? "");
  return a;
}

function baum(html) {
  const wurzel = { tag: "div", attr: {}, kinder: [] };
  const stapel = [wurzel];
  const oben = () => stapel[stapel.length - 1];
  const dazu = k => { k.eltern = oben(); oben().kinder.push(k); };
  const schliesse = (tags, grenze) => {
    for (let i = stapel.length - 1; i > 0 && !grenze.includes(stapel[i].tag); i--)
      if (tags.includes(stapel[i].tag)) { stapel.length = i; return; }
  };
  const teile = /<!--([\s\S]*?)-->|<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>|((?:[^<]|<(?![a-zA-Z/!]))+|<)/g;
  let m;
  while ((m = teile.exec(html))) {
    if (m[1] !== undefined) { dazu({ tag: "#k", text: m[1], attr: {}, kinder: [] }); continue; }
    if (m[5] !== undefined) { dazu({ tag: "#t", text: zeichen(m[5]), attr: {}, kinder: [] }); continue; }
    const tag = m[3].toLowerCase();
    if (m[2]) {
      for (let i = stapel.length - 1; i > 0; i--) if (stapel[i].tag === tag) { stapel.length = i; break; }
      continue;
    }
    if (tag === "li") schliesse(["li"], ["ul", "ol"]);
    if (tag === "tr") schliesse(["tr"], ["table"]);
    if (tag === "td" || tag === "th") schliesse(["td", "th"], ["tr"]);
    if (tag === "tbody" || tag === "tfoot") schliesse(["thead", "tbody"], ["table"]);
    if (!INLINE.has(tag)) schliesse(["p"], ["div", "td", "li", "blockquote"]);
    const k = { tag, attr: attribute(m[4]), kinder: [] };
    dazu(k);
    if (NICHT.has(tag)) {
      const ende = html.toLowerCase().indexOf("</" + tag, teile.lastIndex);
      k.text = html.slice(teile.lastIndex, ende < 0 ? html.length : ende);
      teile.lastIndex = ende < 0 ? html.length : ende;
    }
    if (!LEER.has(tag) && !/\/\s*$/.test(m[4])) stapel.push(k);
  }
  return wurzel;
}

const klassen = n => (n.attr.class || "").split(/\s+/).filter(Boolean);
function* alle(n) { yield n; for (const k of n.kinder) yield* alle(k); }

/** Kommentare auswerten: .element (Attribute für den vorigen Knoten), COUNTDOWN, GRUPPEN. */
function kommentare(wurzel) {
  for (const n of [...alle(wurzel)]) {
    if (n.tag !== "#k") continue;
    let m;
    if ((m = n.text.match(/^\s*\.element:?\s+([\s\S]*)$/))) {
      const vor = n.eltern.kinder.slice(0, n.eltern.kinder.indexOf(n)).filter(k => k.tag[0] !== "#" && k.tag !== "br").pop();
      let ziel = vor || n.eltern;
      // Gemeint ist der ganze Punkt oder Absatz, nicht nur das letzte fette Wort darin
      while (INLINE.has(ziel.tag) && ziel.eltern && ziel.tag !== "img") ziel = ziel.eltern;
      const a = attribute(m[1]);
      if (a.class && ziel.attr.class) a.class = ziel.attr.class + " " + a.class;
      if (a.style && ziel.attr.style) a.style = ziel.attr.style + ";" + a.style;
      Object.assign(ziel.attr, a);
    } else if ((m = n.text.match(/^\s*COUNTDOWN:\s*([\s\S]*?)\s*$/))) {
      let zeit = m[1];
      if (zeit[0] === "{") try { zeit = String(JSON.parse(zeit).zeit); } catch (e) { continue; }
      const t = zeit.trim().match(/^(\d+)(?::([0-5]\d)|[.,](\d{1,9}))?$/);
      if (!t) continue;
      const teiler = 10 ** (t[3] || "").length;               // 5,5 = 5:30, halbe Sekunden aufrunden wie im Kern
      const sek = t[1] * 60 + Number(t[2] || 0) + (t[3] ? Math.floor((t[3] * 120 + teiler) / (2 * teiler)) : 0);
      if (sek) Object.assign(n, { tag: "x-zeit", zeit: Math.floor(sek / 60) + ":" + String(sek % 60).padStart(2, "0") });
    } else if ((m = n.text.match(/^\s*GRUPPEN:\s*(\{[\s\S]*\})\s*$/))) {
      try {
        const d = JSON.parse(m[1]);
        const namen = d.namen && d.namen.length ? d.namen.map(String) : Array.from({ length: Math.min(+d.gruppen || 0, 40) }, (g, i) => "Gruppe " + (i + 1));
        if (namen.length) Object.assign(n, { tag: "x-gruppen", namen });
      } catch (e) { /* unlesbare Direktive bleibt Kommentar */ }
    }
  }
}

// ---------------------------------------------------------------- Stile

const FARBEN = { black: "000000", white: "ffffff", red: "ff0000", green: "008000", blue: "0000ff", yellow: "ffff00", orange: "ffa500", gray: "808080", grey: "808080", lightgray: "d3d3d3", lightgrey: "d3d3d3", darkgray: "a9a9a9", silver: "c0c0c0", purple: "800080", pink: "ffc0cb", brown: "a52a2a", navy: "000080", teal: "008080", lime: "00ff00", cyan: "00ffff", aqua: "00ffff", magenta: "ff00ff", maroon: "800000", olive: "808000", gold: "ffd700", darkred: "8b0000", darkgreen: "006400", darkblue: "00008b", lightblue: "add8e6", lightgreen: "90ee90", lightyellow: "ffffe0", crimson: "dc143c", tomato: "ff6347", steelblue: "4682b4", whitesmoke: "f5f5f5", beige: "f5f5dc", ivory: "fffff0", darkorange: "ff8c00", forestgreen: "228b22", royalblue: "4169e1", indigo: "4b0082" };
/** Farbe als rrggbb, "" für durchsichtig, null für unbekannt */
function farbe(t) {
  t = t.trim().toLowerCase();
  if (t === "transparent" || t === "none") return "";
  if (FARBEN[t]) return FARBEN[t];
  let m = t.match(/^#([0-9a-f]{3,8})$/);
  if (m) return m[1].length < 6 ? [...m[1].slice(0, 3)].map(c => c + c).join("") : m[1].slice(0, 6);
  m = t.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+)(%?))?\s*\)$/);
  if (!m) return null;
  if (m[4] !== undefined && (m[5] ? m[4] / 100 : +m[4]) < 0.12) return "";
  return [m[1], m[2], m[3]].map(v => Math.min(255, +v).toString(16).padStart(2, "0")).join("");
}

function regeln(css, reihe) {
  const liste = [];
  css = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@(media|supports|keyframes|font-face)[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
    for (const wahl of m[1].split(",")) {
      const glieder = wahl.trim().replace(/\s*>\s*/g, " ").split(/\s+/).filter(g => !/^(html|body|\.reveal|\.slides|section|\.reveal\.slides)$/.test(g));
      if (!glieder.length || glieder.some(g => /::|:(before|after|hover)|[+~[#]/.test(g))) continue;
      const g = glieder.map(x => {
        const tag = (x.match(/^[a-z][\w-]*/i) || [""])[0].toLowerCase();
        return { tag, kl: [...x.matchAll(/\.([\w-]+)/g)].map(k => k[1]), ps: [...x.matchAll(/:([\w-]+(?:\([^)]*\))?)/g)].map(k => k[1]) };
      });
      const gewicht = g.reduce((s, x) => s + (x.tag ? 1 : 0) + (x.kl.length + x.ps.length) * 100, 0);
      liste.push({ g, gewicht, nr: reihe + liste.length, werte: angaben(m[2]) });
    }
  return liste;
}
const angaben = t => [...t.matchAll(/([\w-]+)\s*:\s*((?:[^;"'(]|"[^"]*"|'[^']*'|\([^)]*\))+)/g)].map(m => ({
  name: m[1].toLowerCase(), wert: m[2].replace(/\s*!important\s*/i, "").trim(), wichtig: /!important/i.test(m[2]) }));

function passt(n, g) {
  if (g.tag && g.tag !== n.tag) return false;
  const k = klassen(n);
  if (!g.kl.every(x => k.includes(x))) return false;
  return g.ps.every(p => {
    const ge = (n.eltern ? n.eltern.kinder : [n]).filter(x => x.tag[0] !== "#"), i = ge.indexOf(n) + 1;
    if (p === "first-child") return i === 1;
    if (p === "last-child") return i === ge.length;
    const m = p.match(/^nth-child\((.*)\)$/);
    return !!m && (m[1] === "odd" ? i % 2 === 1 : m[1] === "even" ? i % 2 === 0 : +m[1] === i);
  });
}
function trifft(n, g) {
  if (!passt(n, g[g.length - 1])) return false;
  let i = g.length - 2;
  for (let e = n.eltern; i >= 0 && e; e = e.eltern) if (passt(e, g[i])) i--;
  return i < 0;
}

/** Länge in px; `bezug` für Prozent (ohne Bezug: {p: Anteil}) */
function laenge(t, em, bezug) {
  const m = String(t).trim().match(/^(-?[\d.]+)(px|em|rem|%|pt|vh|vw|cm|mm|ch|ex)?$/);
  if (!m) return null;
  const v = parseFloat(m[1]);
  switch (m[2]) {
    case "em": return v * em; case "rem": return v * 40; case "ch": case "ex": return v * em / 2;
    case "%": return bezug === undefined ? { p: v / 100 } : v / 100 * bezug;
    case "pt": return v * 4 / 3; case "vh": return v * 10.8; case "vw": return v * 19.2;
    case "cm": return v * 37.8; case "mm": return v * 3.78; default: return v;
  }
}
const vierfach = (t, em) => {
  const w = t.split(/\s+/).map(x => x === "auto" ? "auto" : (l => typeof l === "number" ? l : 0)(laenge(x, em, 1920)));
  return [w[0], w[1] ?? w[0], w[2] ?? w[0], w[3] ?? w[1] ?? w[0]];
};
const SEITEN = ["top", "right", "bottom", "left"];

function rand(t, em, textfarbe) {
  const r = { w: 3, f: textfarbe, art: "" };
  for (const x of t.match(/[a-z]+\([^)]*\)|\S+/gi) || []) {
    if (/^(solid|dashed|dotted|double|none|hidden)$/.test(x)) { r.art = x; continue; }
    const l = laenge(x, em);
    if (typeof l === "number") { r.w = l; continue; }
    const f = farbe(x);
    if (f !== null) r.f = f;
  }
  return !r.art || r.art === "none" || r.art === "hidden" || !r.w || r.f === "" ? null : r;
}

function stile(n, eltern, css) {
  const e = eltern;
  const st = { farbe: e.farbe, groesse: e.groesse, fett: e.fett, kursiv: e.kursiv, lage: e.lage, schrift: e.schrift, gross: e.gross,
    unter: e.unter, durch: e.durch, hoch: e.hoch, link: e.link, vorformat: e.vorformat, zh: e.zh,
    grund: "", rand: [null, null, null, null], radius: 0, polster: [0, 0, 0, 0], aussen: [0, 0, 0, 0],
    anzeige: INLINE.has(n.tag) ? "inline" : "block" };
  n.stil = st;
  if (n.tag === "#t") { Object.assign(st, { anzeige: "inline" }); return; }
  if (/^h[1-6]$/.test(n.tag)) Object.assign(st, { schrift: "titel", farbe: e.titelfarbe || st.farbe, fett: true, zh: 1.2 });
  if (n.tag === "code" || n.tag === "pre" || n.tag === "kbd") Object.assign(st, { schrift: "code", gross: false });
  if (n.tag === "pre") st.vorformat = true;
  if (n.tag === "a" && n.attr.href) { st.link = n.attr.href; st.farbe = e.linkfarbe; }
  if (n.tag === "sup") st.hoch = 1;
  if (n.tag === "sub") st.hoch = -1;
  if (n.attr.align && !n.stilText) st.lage = n.attr.align;
  st.titelfarbe = e.titelfarbe; st.linkfarbe = e.linkfarbe;

  const treffer = css.filter(r => trifft(n, r.g)).sort((a, b) => a.gewicht - b.gewicht || a.nr - b.nr);
  let werte = treffer.flatMap(r => r.werte);
  if (n.attr.align) werte.push({ name: "text-align", wert: n.attr.align });
  if (n.attr.width && n.tag !== "img") werte.push({ name: "width", wert: n.attr.width });
  werte.push(...angaben(n.attr.style || ""));
  werte = [...werte.filter(w => !w.wichtig), ...werte.filter(w => w.wichtig)];
  for (const { name, wert } of werte) if (name === "font-size") {
    const l = laenge(wert, e.groesse, e.groesse);
    if (l) st.groesse = l;
  }
  const em = st.groesse;
  for (const { name, wert } of werte) if (name === "color") { const f = farbe(wert); if (f !== null) st.farbe = f; }
  for (const { name, wert } of werte) {
    const l = () => laenge(wert, em);
    let m;
    if (name === "background" || name === "background-color") {
      const f = wert.match(/[a-z]+\([^)]*\)|\S+/gi).map(farbe).find(x => x !== null);
      if (f !== undefined) st.grund = f;
    } else if (name === "border") { const r = rand(wert, em, st.farbe); st.rand = [r, r, r, r]; }
    else if ((m = name.match(/^border-(top|right|bottom|left)$/))) { st.rand = [...st.rand]; st.rand[SEITEN.indexOf(m[1])] = rand(wert, em, st.farbe); }
    else if (name === "border-radius") st.radius = l() && l().p ? 20 : l() || 0;
    else if (name === "border-color") st.rand = st.rand.map(r => r && { ...r, f: farbe(wert) || r.f });
    else if (name === "padding") st.polster = vierfach(wert, em).map(x => x === "auto" ? 0 : x);
    else if (name === "margin") st.aussen = vierfach(wert, em);
    else if ((m = name.match(/^(padding|margin)-(top|right|bottom|left)$/))) {
      const ziel = m[1] === "padding" ? "polster" : "aussen";
      st[ziel] = [...st[ziel]];
      st[ziel][SEITEN.indexOf(m[2])] = wert === "auto" ? "auto" : laenge(wert, em, 1920) || 0;
    } else if (name === "font-weight") st.fett = /bold|[6-9]00/.test(wert);
    else if (name === "font-style") st.kursiv = /italic|oblique/.test(wert);
    else if (name === "font-family" && /mono|consol|courier/i.test(wert)) st.schrift = "code";
    else if (name === "text-align") st.lage = { start: "left", end: "right", justify: "left" }[wert] || wert;
    else if (name.startsWith("text-decoration")) { if (/underline/.test(wert)) st.unter = /double/.test(wert) ? "dbl" : "sng"; if (/through/.test(wert)) st.durch = true; if (/none/.test(wert)) st.unter = ""; }
    else if (name === "text-transform") st.gross = wert === "uppercase";
    else if (name === "display") st.anzeige = wert;
    else if (name === "visibility" && wert === "hidden") st.farbe = "";
    else if (name === "line-height") { const v = parseFloat(wert); if (/^[\d.]+$/.test(wert) && v >= 0.8) st.zh = v; }
    else if (name === "width") st.breite = l();
    else if (name === "max-width") st.maxbreite = l();
    else if (name === "min-width") st.minbreite = l();
    else if (name === "height") st.hoehe = l();
    else if (name === "min-height") st.minhoehe = l();
    else if (name === "max-height") st.maxhoehe = l();
    else if (name === "zoom") st.zoom = /%/.test(wert) ? parseFloat(wert) / 100 : parseFloat(wert) || 1;
    else if (name === "flex" || name === "flex-grow") { st.wachs = wert === "auto" ? 1 : parseFloat(wert) || 0; const b = wert.match(/(\d+)%$/); if (b) { st.breite = { p: b[1] / 100 }; st.wachs = 0; } }
    else if (name === "flex-basis") st.breite = l();
    else if (name === "flex-wrap") st.umbruch = wert === "wrap";
    else if (name === "flex-direction") st.richtung = wert;
    else if (name === "gap" || name === "grid-gap") { const g = wert.split(/\s+/).map(x => laenge(x, em, 1920) || 0); st.luecke = [g[0], g[1] ?? g[0]]; }
    else if (name === "column-gap") st.luecke = [st.luecke ? st.luecke[0] : 0, laenge(wert, em, 1920) || 0];
    else if (name === "row-gap") st.luecke = [laenge(wert, em, 1920) || 0, st.luecke ? st.luecke[1] : 0];
    else if (name === "grid-template-columns") st.spuren = spuren(wert, em);
    else if (name === "justify-content") st.verteilung = wert;
    else if (name === "align-items") st.quer = wert;
    else if (name === "stroke") st.strich = farbe(wert);
    else if (name === "stroke-width") st.strichbreite = l();
    else if (name === "vertical-align") st.senkrecht = wert;
    else if (name === "position") st.position = wert;
  }
  for (const k of n.kinder) stile(k, st, css);
}
function spuren(t, em) {
  t = t.replace(/repeat\(\s*(\d+)\s*,\s*([^)]+)\)/g, (g, n, w) => Array(+n).fill(w).join(" ")).replace(/minmax\([^,]+,\s*([^)]+)\)/g, "$1");
  return t.trim().split(/\s+/).map(x => /fr$/.test(x) ? { fr: parseFloat(x) || 1 } : { px: laenge(x, em) });
}

// ---------------------------------------------------------------- Einblendungen

const BLEIBT_SICHTBAR = /^(fade-out|semi-fade-out|grow|shrink|strike|highlight-.*)$/;

/** Nummeriert die Fragmente wie reveal (und Praesentation.einblendungen): zuerst nach data-fragment-index
    gebündelt, danach die ohne Index einzeln in Lesereihenfolge. */
function schritte(wurzel, hinweis) {
  const ohne = [], mit = new Map();
  for (const n of alle(wurzel)) {
    const k = klassen(n);
    if (!k.includes("fragment")) continue;
    if (k.some(x => BLEIBT_SICHTBAR.test(x))) { hinweis("Hervorheben oder Ausblenden beim Klick gibt es in der PowerPoint-Datei nicht. Der Text ist dort von Anfang an normal zu sehen."); continue; }
    n.fragment = { schritt: 0 };
    const i = parseInt(n.attr["data-fragment-index"], 10);
    if (isNaN(i)) ohne.push([n.fragment]);
    else if (mit.has(i)) mit.get(i).push(n.fragment);
    else mit.set(i, [n.fragment]);
  }
  [...[...mit.keys()].sort((a, b) => a - b).map(i => mit.get(i)), ...ohne].forEach((g, nr) => g.forEach(f => { f.schritt = nr + 1; }));
  const verteile = (n, s) => { n.schritt = Math.max(s, n.fragment ? n.fragment.schritt : 0); n.kinder.forEach(k => verteile(k, n.schritt)); };
  verteile(wurzel, 0);
}

// ---------------------------------------------------------------- Absätze

/** Inline-Knoten -> Läufe {text, stil, schritt, url} bzw. {br} */
function laeufe(knoten) {
  const aus = [];
  const geh = n => {
    if (n.tag === "#k" || NICHT.has(n.tag) || n.stil.anzeige === "none") return;
    if (n.tag === "#t") {
      if (n.stil.vorformat) n.text.replace(/^\n/, "").split("\n").forEach((t, i) => { if (i) aus.push({ br: true, stil: n.stil, schritt: n.schritt }); if (t) aus.push({ text: t.replace(/ /g, "\u00a0"), stil: n.stil, schritt: n.schritt }); });
      else aus.push({ text: n.text.replace(/[ \t\r\n\f]+/g, " "), stil: n.stil, schritt: n.schritt });
      return;
    }
    if (n.tag === "br") { aus.push({ br: true, stil: n.stil, schritt: n.schritt }); return; }
    if (klassen(n).includes("frac")) {
      const t = n.kinder.filter(k => k.tag !== "#t" || k.text.trim());
      t.forEach((k, i) => { if (i) aus.push({ text: "\u00a0/\u00a0", stil: n.stil, schritt: n.schritt }); geh(k); });
      return;
    }
    n.kinder.forEach(geh);
    // leere Abstandshalter wie <span style="display:inline-block;width:140px"></span>
    if (!n.kinder.length && n.stil.anzeige === "inline-block" && n.stil.breite > 0)
      aus.push({ text: "\u00a0".repeat(Math.round(n.stil.breite / (0.278 * n.stil.groesse))), stil: n.stil, schritt: n.schritt });
  };
  knoten.forEach(geh);
  const erg = [];
  for (const l of aus) {
    const vor = erg[erg.length - 1];
    if (!l.br && !l.stil.vorformat && (!vor || vor.br || / $/.test(vor.text))) l.text = l.text.replace(/^ /, "");
    if (l.br && vor && !vor.br) vor.text = vor.text.replace(/ $/, "");
    if (l.br || l.text) erg.push(l);
  }
  while (erg.length && (erg[erg.length - 1].br || !(erg[erg.length - 1].text = erg[erg.length - 1].text.replace(/ $/, "")))) erg.pop();
  return erg;
}

function absatz(l, n, st, K, mehr) {
  const text = l.filter(x => !x.br && x.text.trim());
  const a = { laeufe: l, lage: st.lage, zh: st.zh, groesse: Math.max(...l.filter(x => !x.br).map(x => x.stil.groesse), 0) || st.groesse, schritt: n.schritt || 0, vor: 0, ...mehr };
  if (!text.length) return [a];
  const eigene = text.filter(x => x.schritt > a.schritt);
  if (!eigene.length) return [a];
  if (eigene.length === text.length && text.every(x => x.schritt === text[0].schritt)) { a.schritt = text[0].schritt; return [a]; }
  // Steht das Eingeblendete am Absatzende, wird es ein eigener Absatz („Zweck:“ / Lösung).
  const ab = l.indexOf(eigene[0]);
  const rest = l.slice(ab).filter(x => !x.br && x.text.trim());
  if (rest.every(x => x.schritt === eigene[0].schritt)) {
    const vorn = l.slice(0, ab), hinten = l.slice(ab);
    while (vorn.length && (vorn[vorn.length - 1].br || !vorn[vorn.length - 1].text.trim())) vorn.pop();
    if (vorn.length) {
      vorn[vorn.length - 1] = { ...vorn[vorn.length - 1], text: vorn[vorn.length - 1].text.trimEnd() };
      return [{ ...a, laeufe: vorn }, { ...a, laeufe: hinten, schritt: eigene[0].schritt, vor: 0, liste: a.liste ? { ...a.liste, art: "fort" } : null }];
    }
  }
  a.schritt = eigene[0].schritt;
  K.hinweis("Einzelne Wörter können in PowerPoint nicht für sich eingeblendet werden. Dort erscheint der ganze Absatz beim Klick.");
  return [a];
}

/** Zeilenumbruch nachrechnen: {zeilen, breite} bei Schriftfaktor s */
function umbruch(a, w, s) {
  let zeilen = 1, x = 0, max = 0, wort = 0, leer = 0;
  const setze = () => {
    if (!wort) return;
    if (x > 0 && x + leer + wort > w) { max = Math.max(max, x); zeilen++; x = 0; leer = 0; }
    x += (x > 0 ? leer : 0) + wort;
    while (x > w && w > 0) { max = w; zeilen++; x -= w; }
    wort = 0; leer = 0;
  };
  for (const l of a.laeufe) {
    if (l.br) { setze(); max = Math.max(max, x); zeilen++; x = 0; leer = 0; continue; }
    for (const teil of l.text.split(/( )/)) {
      if (teil === " ") { setze(); leer = breite(" ", l.stil) * s; } else if (teil) wort += breite(teil, l.stil) * s;
    }
  }
  setze();
  return { zeilen, breite: Math.max(max, x) };
}
const einzug = a => a.liste ? a.liste.basis + a.liste.tiefe : 0;
function absatzHoehe(a, w, s) { return umbruch(a, w - einzug(a) * s, s).zeilen * a.groesse * s * Math.max(a.zh, ZEILE) * 1.02; }
const absaetzeHoehe = (abs, w, s) => abs.reduce((h, a, i) => h + absatzHoehe(a, w, s) + (i ? a.vor * s : 0), 0);
const absaetzeBreite = (abs, s) => Math.max(0, ...abs.map(a => umbruch(a, 1e6, s).breite + einzug(a) * s));

// ---------------------------------------------------------------- Layout: liefert {h, teile:[{art,x,y,w,h,schritt,…}]}

const istBlock = (n, inFlex) => n.tag[0] !== "#" && !NICHT.has(n.tag) && (inFlex || n.tag === "img" || !/^inline/.test(n.stil.anzeige) && !(INLINE.has(n.tag) && n.stil.anzeige === "inline")
  || [...alle(n)].some(k => k.tag === "img"));
const unsichtbar = n => n.tag === "#k" || NICHT.has(n.tag) || n.stil.anzeige === "none" || (n.tag === "#t" && !n.text.trim());
const schiebe = (teile, x, y) => { for (const t of teile) { t.x += x; t.y += y; } return teile; };

/** Teilt Kinder in Blöcke und Folgen von Inline-Knoten. */
function gruppiere(kinder) {
  const aus = [];
  let inline = null;
  for (const k of kinder) {
    if (k.tag === "#k" || NICHT.has(k.tag)) continue;
    if (istBlock(k)) { if (!unsichtbar(k)) aus.push(k); inline = null; continue; }
    if (!inline) { inline = []; aus.push(inline); }
    inline.push(k);
  }
  return aus.filter(g => !Array.isArray(g) || g.some(k => k.tag === "br" ? g.length > 1 : !unsichtbar(k)));
}

function listenAbsaetze(n, ebene, K, basis = 0) {
  const zahl = n.tag === "ol", tiefe = n.stil.groesse * (zahl ? 1.35 : 0.95);
  const aus = [];
  let nr = parseInt(n.attr.start, 10) || 1, setzen = nr !== 1;
  for (const li of n.kinder) {
    if (li.tag !== "li") { if (li.tag === "ul" || li.tag === "ol") aus.push(...listenAbsaetze(li, ebene + 1, K, basis + tiefe)); continue; }
    const teile = gruppiere(li.kinder);
    let erster = true, offen = null;
    const marke = () => ({ art: erster ? (zahl ? "zahl" : "punkt") : "fort", ebene, basis, tiefe, nr, start: setzen });
    for (const t of teile) {
      if (Array.isArray(t) || t.tag === "p" || /^h[1-6]$/.test(t.tag)) {
        const l = laeufe(Array.isArray(t) ? t : t.kinder);
        if (!l.length) continue;
        const quelle = Array.isArray(t) ? li : t;
        if (offen && !offen.getrennt && quelle.schritt === offen.schritt) { offen.laeufe.push({ br: true, stil: quelle.stil }, ...l); continue; }
        const neu = absatz(l, quelle, quelle.stil, K, { liste: marke(), lage: quelle.stil.lage === "center" ? "left" : quelle.stil.lage, vor: 8 });
        if (erster) setzen = false;
        erster = false;
        offen = neu.length === 1 ? neu[0] : null;
        aus.push(...neu);
      } else if (t.tag === "ul" || t.tag === "ol") { aus.push(...listenAbsaetze(t, ebene + 1, K, basis + tiefe)); offen = null; }
      else if (t.tag === "div" && !t.stil.grund && !t.stil.rand.some(Boolean) && !/flex|grid/.test(t.stil.anzeige)) {
        for (const a of alleAbsaetze(t, K)) { aus.push({ ...a, liste: a.liste || marke() }); erster = false; setzen = false; }
        offen = null;
      } else { aus.push({ block: t }); setzen = true; offen = null; }
    }
    nr++;
  }
  // Nach einer Unterbrechung auf derselben Ebene zählt PowerPoint sonst wieder ab 1
  let unterbrochen = false;
  for (const a of aus) {
    if (a.block) { unterbrochen = true; continue; }
    if (a.liste.ebene !== ebene) continue;
    if (a.liste.art === "fort") unterbrochen = true;
    else if (unterbrochen) { a.liste.start = true; unterbrochen = false; }
  }
  return aus;
}

/** Alles in n als Absätze, auch über Blöcke hinweg (Tabellenzellen, einfache Kästen) */
function alleAbsaetze(n, K) {
  const aus = [];
  for (const t of gruppiere(n.kinder)) {
    if (Array.isArray(t)) { const l = laeufe(t); if (l.length) aus.push(...absatz(l, n, n.stil, K)); }
    else if (t.tag === "ul" || t.tag === "ol") aus.push(...listenAbsaetze(t, 0, K).filter(a => !a.block));
    else if (t.tag === "img") { K.hinweis("Bilder innerhalb von Tabellenzellen fehlen. Bitte in PowerPoint einfügen."); }
    else if (t.tag === "svg") { if (!streckenzuege(t)) K.hinweis("Im HTML gezeichnete Grafiken (SVG) fehlen."); }
    else aus.push(...alleAbsaetze(t, K));
  }
  return aus;
}

function textTeil(abs, w, s, lageAussen) {
  let tw = w, x = 0;
  if (lageAussen !== "left" && abs.some(a => a.liste) && abs.some(a => !a.liste)) {
    // Absätze und Listen gemischt: ein Feld über die ganze Breite, jede Liste über den Einzug ausgerichtet
    abs = abs.map(a => ({ ...a, liste: a.liste && { ...a.liste } }));
    for (let i = 0; i < abs.length; i++) {
      let j = i;
      while (j < abs.length && abs[j].liste) j++;
      const teil = abs.slice(i, j);
      if (!teil.length) continue;
      const frei = Math.max(0, w - absaetzeBreite(teil, s) * 1.02 - 6) / s;
      teil.forEach(a => { a.liste.basis += lageAussen === "right" ? frei : frei / 2; });
      i = j;
    }
  } else if (abs.some(a => a.liste)) {
    // Liste wie in reveal: linksbündig, als Block ausgerichtet
    if (lageAussen !== "left") {
      tw = Math.min(w, absaetzeBreite(abs, s) * 1.02 + 6);
      x = lageAussen === "right" ? w - tw : (w - tw) / 2;
    }
  }
  const schritt = abs.every(a => a.schritt === abs[0].schritt) ? abs[0].schritt : 0;
  return { art: "text", x, y: 0, w: tw, h: absaetzeHoehe(abs, tw, s), abs, schritt };
}

function kasten(n, w, K, innen) {
  const st = n.stil, s = K.s;
  let bw = w, bx = 0;
  const rnd = i => st.rand[i] ? st.rand[i].w * s : 0;
  const mL = st.aussen[3], mR = st.aussen[1];
  const links = typeof mL === "number" ? Math.max(0, mL * s) : 0, rechts = typeof mR === "number" ? Math.max(0, mR * s) : 0;
  bw = w - links - rechts; bx = links;
  const feste = v => v && v.p !== undefined ? w * v.p : typeof v === "number" ? v * s : null;
  const fw = n.tag === "table" ? null : feste(st.breite), mw = feste(st.maxbreite);
  // max-width darf kein Wort zerteilen, im Browser ragt es dann nur etwas über
  let ziel = Math.min(bw, fw ?? bw, mw === null ? bw : Math.max(mw, wortbreite(n, K)));
  if (st.anzeige === "inline-block" || st.anzeige === "inline-flex") ziel = Math.min(ziel, natur(n, K));
  if (ziel < bw - 1) {
    bx = mL === "auto" && mR === "auto" || (st.anzeige === "inline-block" && st.lage === "center") ? (w - ziel) / 2 : mL === "auto" ? w - ziel : bx;
    bw = ziel;
  }
  const p = [0, 1, 2, 3].map(i => st.polster[i] * s + rnd(i));
  const zeit = !n.element && n.kinder.find(k => k.tag === "x-zeit");
  const uhrB = 256 * s, uhrH = 92 * s;
  let extra = 0;
  if (zeit && bw < 1000 * s) extra = uhrH;
  const r = innen(Math.max(20, bw - p[1] - p[3]));
  let h = r.h + p[0] + p[2] + extra;
  const mh = feste(st.minhoehe);
  if (mh && !(st.minhoehe.p) && h < mh) h = mh;
  if (typeof st.hoehe === "number" && st.hoehe * s > h) h = st.hoehe * s;
  schiebe(r.teile, p[3], p[0] + extra);
  const seiten = st.rand.filter(Boolean).length;
  let teile = r.teile;
  if (st.grund || seiten >= 3) {
    const form = { x: 0, y: 0, w: bw, h, grund: st.grund, rand: seiten >= 3 ? st.rand.find(Boolean) : null, radius: st.radius * s, schritt: n.schritt || 0 };
    const t = teile[0];
    if (!zeit && teile.length === 1 && t.art === "text" && !t.grund && !t.rand && !t.titel && !t.gruppe && (!form.schritt || t.schritt === form.schritt) && (t.schritt === form.schritt || t.schritt === 0)
        && t.w >= bw - p[1] - p[3] - 1) {
      teile = [{ ...t, ...form, polster: p, schritt: form.schritt || t.schritt, anker: h > r.h + p[0] + p[2] + 1 ? "mid" : "top" }];
      if (!form.schritt && t.schritt) { teile[0].schritt = 0; }
    } else {
      teile = [{ art: "kasten", name: klassen(n).includes("arbeitsauftrag") ? "Arbeitsauftrag" : "Kasten", ...form }, ...teile];
      const g = ++K.gruppen;
      teile.forEach(x => { x.gruppe = g; });
    }
    if (seiten < 3) st.rand.forEach((rr, i) => { if (rr) teile.push(linie(i, bw, h, rr, s, n.schritt)); });
  } else if (seiten) st.rand.forEach((rr, i) => { if (rr) teile.push(linie(i, bw, h, rr, s, n.schritt)); });
  if (zeit) teile.push({ ...uhr(zeit, uhrB, uhrH, s), x: bw - uhrB - 30 * s, y: 24 * s, gruppe: teile[0] && teile[0].gruppe });
  schiebe(teile, bx, 0);
  const offen = !st.grund && !seiten && !st.polster[0] && !st.polster[2] && !/flex|grid/.test(st.anzeige);
  return { h, teile, oben: offen ? r.oben : 0, unten: offen ? r.unten : 0 };
}
function linie(i, w, h, r, s, schritt) {
  const lang = { 0: [0, 0, w, 0], 1: [w, 0, 0, h], 2: [0, h, w, 0], 3: [0, 0, 0, h] }[i];
  return { art: "linie", x: lang[0], y: lang[1], w: lang[2], h: lang[3], rand: { ...r }, schritt: schritt || 0 };
}
function uhr(n, w, h, s) {
  const stil = { ...n.eltern.stil, farbe: "2b2a50", groesse: 54, fett: true, kursiv: false, schrift: "text", gross: false, unter: "", durch: false, hoch: 0, link: "" };
  return { art: "text", name: "Zeit", w, h, abs: [{ laeufe: [{ text: "⏱ " + n.zeit, stil }], lage: "center", zh: 1.2, groesse: 54, schritt: 0, vor: 0 }],
    grund: "fff8e1", rand: { w: 3, f: "2b2a50", art: "solid" }, radius: 14 * s, polster: [0, 0, 0, 0], anker: "mid", schritt: n.schritt || 0, x: 0, y: 0, fest: true };
}

function block(n, w, K) {
  const st = n.stil;
  switch (n.tag) {
    case "img": return bild(n, w, K);
    case "table": return kasten(n, w, K, iw => tabelle(n, iw, K));
    case "x-gruppen": return gruppen(n, w, K);
    case "x-zeit": return { h: 0, teile: [] };
    case "hr": return { h: 2, teile: [linie(0, w, 0, { w: 2, f: st.farbe, art: "solid" }, 1, n.schritt)] };
    case "svg": case "canvas": K.hinweis("Im HTML gezeichnete Grafiken (SVG) fehlen."); return { h: 0, teile: [] };
    case "iframe": case "video": case "audio": case "object": case "embed": {
      const q = n.attr.src || n.attr.data || (n.kinder.find(k => k.attr.src) || { attr: {} }).attr.src || "";
      K.hinweis("Videos, Töne und eingebettete Webseiten werden nicht übernommen. An ihrer Stelle steht die Adresse.");
      if (!q) return { h: 0, teile: [] };
      const stil = { ...st, link: /^https?:/.test(q) ? q : "", farbe: st.linkfarbe };
      const t = textTeil([{ laeufe: [{ text: q.startsWith("data:") ? "(eingebettete Datei)" : q, stil }], lage: st.lage, zh: 1.3, groesse: st.groesse, schritt: n.schritt || 0, vor: 0 }], w, K.s, st.lage);
      return { h: t.h, teile: [t] };
    }
  }
  if (/flex/.test(st.anzeige) && !/^column/.test(st.richtung || "")) return kasten(n, w, K, iw => st.umbruch && !n.kinder.some(k => k.stil && k.stil.wachs) ? schilder(n, iw, K) : spalten(n, iw, K));
  if (/grid/.test(st.anzeige) && st.spuren) return kasten(n, w, K, iw => spalten(n, iw, K));
  return kasten(n, w, K, iw => fluss(n, iw, K));
}

/** Untereinander: Absätze sammeln sich zu einem Textfeld, alles andere wird eigene Form. */
function fluss(n, w, K) {
  const s = K.s, teile = [];
  let y = 0, unten = null, abs = [], absOben = 0;
  let ersterAbstand = null;
  const merke = o => { if (ersterAbstand === null) ersterAbstand = o; };
  const fertig = () => {
    if (!abs.length) return;
    merke(absOben);
    const t = textTeil(abs, w, s, n.stil.lage);
    y += (unten === null ? 0 : Math.max(unten, absOben)) * s;
    t.y = y;
    if (abs.titel) t.titel = true;
    y += t.h;
    teile.push(t);
    unten = abs.unten || 0;
    abs = [];
  };
  const dazu = (neu, oben, un) => {
    if (!neu.length) return;
    if (!abs.length) absOben = oben; else neu[0].vor = Math.max(neu[0].vor, abs.unten || 0, oben);
    const titel = abs.titel;
    abs = [...abs, ...neu];
    abs.titel = titel; abs.unten = un;
  };
  const mass = v => typeof v === "number" ? Math.max(0, v) : 0;
  const richtungsLuecke = /flex|grid/.test(n.stil.anzeige) && n.stil.luecke ? n.stil.luecke[0] : 0;
  for (const g of gruppiere(n.kinder)) {
    if (Array.isArray(g)) { const l = laeufe(g); if (l.length) dazu(absatz(l, n, n.stil, K), 0, 0); continue; }
    const st = g.stil, schlicht = !st.grund && !st.rand.some(Boolean);
    const textBlock = /^(p|h[1-6]|dt|dd|figcaption|summary)$/.test(g.tag) && !g.kinder.some(k => istBlock(k));
    const oben = mass(st.aussen[0]) + (teile.length || abs.length ? richtungsLuecke : 0), un = mass(st.aussen[2]);
    const kopf = /^h[12]$/.test(g.tag) && schlicht;
    if (abs.titel && !kopf) fertig();
    if (textBlock && schlicht) {
      if (kopf && !K.titelVergeben && !abs.length && !g.schritt) { K.titelVergeben = true; dazu(absatz(laeufe(g.kinder), g, st, K), oben, un); abs.titel = true; }
      else { const l = laeufe(g.kinder); if (l.length) dazu(absatz(l, g, st, K), oben, un); }
      continue;
    }
    if (textBlock && g.kinder.length === 0) continue;
    if (g.tag === "ul" || g.tag === "ol") {
      if (g.stil.lage !== n.stil.lage && abs.length) fertig();
      let erst = true;
      for (const a of listenAbsaetze(g, 0, K)) {
        if (!a.block) { dazu([a], erst ? oben : 0, 0); abs.unten = un; if (!erst) a.vor = Math.min(a.vor, 8); erst = false; continue; }
        fertig();
        const r = block(a.block, w, K);
        y += 10 * s; teile.push(...schiebe(r.teile, 0, y)); y += r.h; unten = 10;
      }
      continue;
    }
    fertig();
    const nurBild = g.tag === "p" || INLINE.has(g.tag) ? [...alle(g)].filter(k => k.tag === "img") : [];
    let r;
    if (g.tag !== "img" && nurBild.length) r = kasten(g, w, K, iw => mitBildern(g, iw, K));
    else if (textBlock) r = kasten(g, w, K, iw => { const t = textTeil(absatz(laeufe(g.kinder), g, st, K), iw, s, st.lage); return { h: t.h, teile: [t] }; });
    else r = block(g, w, K);
    if (!r.h && !r.teile.length) continue;
    const o2 = Math.max(oben, r.oben || 0);   // Abstände von Kindern wirken wie im Browser nach außen
    merke(o2);
    y += (unten === null ? 0 : Math.max(unten, o2)) * s;
    teile.push(...schiebe(r.teile, 0, y));
    y += r.h;
    unten = Math.max(un, r.unten || 0);
  }
  fertig();
  return { h: y, teile, oben: ersterAbstand || 0, unten: unten || 0 };
}

/** Absatz mit Bildern: Text davor und danach als Textfeld, mehrere Bilder nebeneinander */
function mitBildern(n, w, K) {
  const folge = [];
  const geh = k => {
    if (k.tag === "img") folge.push(k);
    else if ([...alle(k)].some(x => x.tag === "img")) k.kinder.forEach(geh);
    else if (!unsichtbar(k)) { const l = folge[folge.length - 1]; if (Array.isArray(l)) l.push(k); else if (k.tag !== "br") folge.push([k]); }
  };
  n.kinder.forEach(geh);
  const teile = [];
  let y = 0;
  for (let i = 0; i < folge.length; i++) {
    if (Array.isArray(folge[i])) {
      const l = laeufe(folge[i]);
      if (!l.length) continue;
      const t = textTeil(absatz(l, n, n.stil, K), w, K.s, n.stil.lage);
      t.y = y; y += t.h + 10 * K.s; teile.push(t);
      continue;
    }
    const reihe = [];
    while (i < folge.length && !Array.isArray(folge[i])) reihe.push(folge[i++]);
    i--;
    const luecke = 20 * K.s, masse = reihe.map(b => bildmass(b, w, K));
    const summe = masse.reduce((a, m) => a + m.w, 0) + luecke * (reihe.length - 1), f = Math.min(1, w / summe);
    const h = Math.max(...masse.map(m => m.h * f));
    let x = n.stil.lage === "left" ? 0 : n.stil.lage === "right" ? w - summe * f : (w - summe * f) / 2;
    masse.forEach((m, k) => { teile.push(bildTeil(reihe[k], m, x, y + (h - m.h * f) / 2, f, K)); x += (m.w + luecke) * f; });
    y += h + 10 * K.s;
  }
  return { h: Math.max(0, y - 10 * K.s), teile };
}

function bildmass(n, w, K) {
  const st = n.stil, b = K.bild(n.attr.src || "");
  const nw = b ? b.w : 480, nh = b ? b.h : 270;
  const px = (v, ganz) => v && v.p !== undefined ? v.p * ganz : typeof v === "number" ? v : null;
  let bh = px(st.hoehe, K.H) ?? (n.attr.height ? parseFloat(n.attr.height) : null), bw = px(st.breite, w) ?? (n.attr.width ? (/%/.test(n.attr.width) ? parseFloat(n.attr.width) / 100 * w : parseFloat(n.attr.width)) : null);
  if (bh && !bw) bw = bh * nw / nh;
  else if (bw && !bh) bh = bw * nh / nw;
  else if (!bw) { bw = nw; bh = nh; }
  const z = (st.zoom || 1) * K.b;
  bw *= z; bh *= z;
  const f = Math.min(1, w * 0.98 / bw, K.H / bh, (px(st.maxbreite, w) ?? 1e9) / bw, (px(st.maxhoehe, K.H) ?? 1e9) / bh);
  return { w: bw * f, h: bh * f };
}
function bildTeil(n, m, x, y, f, K) {
  const b = K.bild(n.attr.src || "");
  if (b) return { art: "bild", x, y, w: m.w * f, h: m.h * f, daten: b.daten, alt: n.attr.alt || "", rand: n.stil.rand[0], schritt: n.schritt || 0 };
  const stil = { ...n.stil, groesse: 28, link: "", schrift: "text", fett: false };
  return { art: "text", name: "Fehlendes Bild", x, y, w: m.w * f, h: m.h * f, grund: "eee8d5", rand: { w: 2, f: "93a1a1", art: "dashed" }, radius: 0, polster: [8, 8, 8, 8], anker: "mid", fest: true, schritt: n.schritt || 0,
    abs: [{ laeufe: [{ text: "Bild fehlt: " + (n.attr.alt || String(n.attr.src || "").slice(0, 80)), stil }], lage: "center", zh: 1.2, groesse: 28, schritt: 0, vor: 0 }] };
}
function bild(n, w, K) {
  const m = bildmass(n, w, K), lage = n.eltern ? n.eltern.stil.lage : "center", st = n.stil;
  const mitte = st.aussen[1] === "auto" || lage === "center";
  return { h: m.h, teile: [bildTeil(n, m, mitte ? (w - m.w) / 2 : lage === "right" ? w - m.w : 0, 0, 1, K)] };
}

/** Natürliche Breite eines Knotens in px beim aktuellen Faktor */
function natur(n, K) {
  const st = n.stil, s = K.s;
  if (n.tag === "img") return bildmass(n, 1e5, K).w;
  const zusatz = st.polster[1] * s + st.polster[3] * s + (st.rand[1] ? st.rand[1].w * s : 0) + (st.rand[3] ? st.rand[3].w * s : 0);
  if (typeof st.breite === "number" && n.tag !== "table") return st.breite * s;
  const stumm = { ...K, hinweis() {} };
  let w = 0;
  if (n.tag === "table") w = spaltenbreiten(raster(n, stumm), 1e5, K).reduce((a, b) => a + b, 0);
  else if (n.tag === "x-gruppen") w = 1e5;
  else if (/flex|grid/.test(st.anzeige) && !/^column/.test(st.richtung || "")) {
    const k = n.kinder.filter(x => !unsichtbar(x)), je = st.spuren ? st.spuren.length : k.length, l = (st.luecke ? st.luecke[1] : 0) * s;
    for (let i = 0; i < k.length; i += je) w = Math.max(w, k.slice(i, i + je).reduce((a, x) => a + natur(x, K) + l, -l));
  } else for (const g of gruppiere(n.kinder.length ? n.kinder : [])) {
    if (Array.isArray(g)) { const l = laeufe(g); if (l.length) w = Math.max(w, absaetzeBreite([{ laeufe: l }], s)); }
    else if (g.tag === "ul" || g.tag === "ol") w = Math.max(w, absaetzeBreite(listenAbsaetze(g, 0, stumm).filter(a => !a.block), s));
    else w = Math.max(w, natur(g, K));
  }
  if (n.tag === "#t") w = breite(n.text.trim(), st) * s;
  return Math.max(w * 1.02 + zusatz + (w ? 4 : 0), typeof st.minbreite === "number" ? st.minbreite * s : 0);
}

/** Breite des längsten Worts samt Innenabständen, Bilder dürfen auf ein Fünftel schrumpfen */
function wortbreite(n, K) {
  let max = 0;
  for (const k of alle(n)) {
    if (k.tag === "img") max = Math.max(max, bildmass(k, 1e5, K).w / 5);
    if (k.tag !== "#t" || !k.text.trim()) continue;
    let zusatz = 6;
    for (let e = k.eltern; e && e !== n.eltern; e = e.eltern) zusatz += (e.stil.polster[1] + e.stil.polster[3]) * K.s + (e.stil.rand[1] ? e.stil.rand[1].w * 2 * K.s : 0);
    max = Math.max(max, ...k.text.trim().split(/\s+/).map(w => breite(w, k.stil) * K.s * 1.03 + zusatz));
  }
  return max;
}

const huelle = k => {
  if (k.tag !== "#t" && (k.stil.anzeige !== "inline")) return k;
  return { tag: "div", attr: {}, kinder: k.tag === "#t" ? [k] : k.kinder, eltern: k.eltern, schritt: k.schritt, stil: { ...k.stil, anzeige: "block" } };
};

function spalten(n, w, K) {
  const st = n.stil, s = K.s;
  const [zl, sl] = (st.luecke || [0, 0]).map(x => x * s);
  const kinder = n.kinder.filter(k => !unsichtbar(k) && k.tag !== "x-zeit").map(k => k.tag === "img" ? k : huelle(k));
  if (!kinder.length) return { h: 0, teile: [] };
  const je = st.spuren && /grid/.test(st.anzeige) ? st.spuren.length : kinder.length;
  const frei = w - sl * (je - 1);
  const teile = [];
  let breiten;
  if (/grid/.test(st.anzeige)) {
    const fest = st.spuren.map((sp, i) => sp.fr ? 0 : sp.px && sp.px.p ? sp.px.p * w : typeof sp.px === "number" ? sp.px * s : Math.max(...kinder.filter((k, j) => j % je === i).map(k => natur(k, K)), 0));
    const summe = fest.reduce((a, b) => a + b, 0), fr = st.spuren.reduce((a, sp) => a + (sp.fr || 0), 0), f = summe > frei ? frei / summe : 1;
    breiten = st.spuren.map((sp, i) => sp.fr ? Math.max(0, frei - summe) * sp.fr / fr : fest[i] * f);
  } else {
    const seite = k => (typeof k.stil.aussen[1] === "number" ? k.stil.aussen[1] : 0) + (typeof k.stil.aussen[3] === "number" ? k.stil.aussen[3] : 0);
    breiten = kinder.map(k => k.stil.breite && k.stil.breite.p ? k.stil.breite.p * w : k.stil.wachs ? 0 : natur(k, K) + seite(k) * s);
    let summe = breiten.reduce((a, b) => a + b, 0);
    const wachs = kinder.reduce((a, k) => a + (k.stil.wachs || 0), 0);
    if (wachs) {
      const mind = frei * 0.15 * kinder.filter(k => k.stil.wachs).length;
      if (summe > frei - mind) { breiten = breiten.map(b => b * (frei - mind) / summe); summe = frei - mind; }
      breiten = breiten.map((b, i) => kinder[i].stil.wachs ? (frei - summe) * kinder[i].stil.wachs / wachs : b);
    } else if (summe > frei) {
      // schmale Teile behalten ihre Breite, breite geben ab, aber nie weniger als ihr längstes Wort
      const fair = frei / kinder.length; let min = kinder.map((k, i) => breiten[i] <= fair ? breiten[i] : Math.min(breiten[i], wortbreite(k, K)));
      let smin = min.reduce((a, b) => a + b, 0);
      if (smin > frei) { min = kinder.map((k, i) => Math.min(breiten[i], wortbreite(k, K))); smin = min.reduce((a, b) => a + b, 0); }
      if (smin > frei) K.eng = true;
      breiten = smin >= frei ? min.map(b => b * frei / smin) : breiten.map((b, i) => min[i] + (b - min[i]) * (frei - smin) / (summe - smin));
    }
  }
  let y = 0;
  for (let i = 0; i < kinder.length; i += je) {
    const reihe = kinder.slice(i, i + je).map((k, j) => ({ k, r: block(k, breiten[j], K), b: breiten[j] }));
    const h = Math.max(...reihe.map(z => z.r.h));
    const summe = breiten.reduce((a, b) => a + b, 0) + sl * (je - 1);
    let luecke = sl, x = 0;
    if (/center/.test(st.verteilung || "")) x = (w - summe) / 2;
    else if (/end/.test(st.verteilung || "")) x = w - summe;
    else if (/between/.test(st.verteilung || "") && je > 1) luecke = sl + (w - summe) / (je - 1);
    else if (/around|evenly/.test(st.verteilung || "")) { luecke = sl + (w - summe) / (je + 1); x = (w - summe) / (je + 1); }
    for (const { k, r, b } of reihe) {
      const dehnen = !st.quer || /stretch|normal/.test(st.quer);
      const dy = /center/.test(st.quer || "") ? (h - r.h) / 2 : /end/.test(st.quer || "") ? h - r.h : 0;
      const t0 = r.teile[0];
      if (dehnen && t0 && (t0.grund || t0.rand) && Math.abs(t0.h - r.h) < 1) t0.h = h;
      teile.push(...schiebe(r.teile, x, y + dy));
      x += b + luecke;
    }
    y += h + zl;
  }
  return { h: y - zl, teile };
}

/** flex-wrap: Schilder in Zeilen (Wortspeicher) */
function schilder(n, w, K) {
  const st = n.stil, s = K.s, [zl, sl] = (st.luecke || [0, 0]).map(x => x * s), teile = [];
  const zeilen = [[]];
  let x = 0;
  for (const roh of n.kinder.filter(k => !unsichtbar(k))) {
    const k = roh.tag === "img" ? roh : huelle(roh), b = Math.min(w, natur(k, K));
    if (x > 0 && x + b > w + 0.5) { zeilen.push([]); x = 0; }
    const r = block({ ...k, stil: { ...k.stil, lage: k.stil.grund || k.stil.rand[0] ? "center" : k.stil.lage } }, b, K);
    zeilen[zeilen.length - 1].push({ b, r });
    x += b + sl;
  }
  let y = 0;
  for (const z of zeilen) {
    const breit = z.reduce((a, t) => a + t.b + sl, -sl), h = Math.max(0, ...z.map(t => t.r.h));
    let zx = /center|around|evenly/.test(st.verteilung || "") ? (w - breit) / 2 : /end/.test(st.verteilung || "") ? w - breit : 0;
    for (const t of z) { teile.push(...schiebe(t.r.teile, zx, y)); zx += t.b + sl; }
    y += h + zl;
  }
  return { h: Math.max(0, y - zl), teile };
}

function gruppen(n, w, K) {
  const s = K.s, anz = n.namen.length;
  const je = anz <= 4 ? anz : anz <= 6 ? 3 : anz <= 8 ? 4 : anz <= 10 ? 5 : 6, zeilen = Math.ceil(anz / je);
  const l = 24 * s, b = Math.min(460 * s, (w - l * (je - 1)) / je), teile = [];
  const basis = { ...n.stil, schrift: "text", gross: false, fett: false, kursiv: false, link: "", unter: "", durch: false, hoch: 0 };
  const absFuer = name => [{ laeufe: [{ text: name, stil: { ...basis, schrift: "titel", fett: true, farbe: "2b2a50", groesse: 34 } }], lage: "left", zh: 1.2, groesse: 34, schritt: 0, vor: 0 },
    { laeufe: [], leerstil: { ...basis, farbe: "504e45", groesse: 30 }, lage: "left", zh: 1.2, groesse: 30, schritt: 0, vor: 6 }];
  const listen = n.namen.map(absFuer), p = [16 * s, 22 * s, 16 * s, 22 * s];
  const kopf = Math.max(...listen.map(a => absatzHoehe(a[0], b - p[1] - p[3], s)));
  const h = kopf + p[0] + p[2] + (zeilen > 2 ? 90 : zeilen > 1 ? 150 : 210) * s;
  n.namen.forEach((name, i) => {
    const r = Math.floor(i / je), inReihe = Math.min(je, anz - r * je), x0 = (w - inReihe * b - (inReihe - 1) * l) / 2;
    teile.push({ art: "text", name: "Gruppe " + (i + 1), x: x0 + (i % je) * (b + l), y: r * (h + l), w: b, h, abs: listen[i], grund: "fff8e1", rand: { w: 2, f: "2b2a50", art: "solid" },
      radius: 12 * s, polster: p, anker: "top", fest: true, schritt: n.schritt || 0 });
  });
  K.hinweis("Die Gruppen stehen als leere Kästen in der Datei. Namen dort selbst eintragen, die Verteilung auf Knopfdruck gibt es in PowerPoint nicht.");
  return { h: zeilen * (h + l) - l, teile };
}

// ---------------------------------------------------------------- Tabellen

function raster(n, K) {
  const zeilen = [...alle(n)].filter(k => { if (k.tag !== "tr") return false; let e = k.eltern; while (e.tag !== "table") e = e.eltern; return e === n; });
  const belegt = [], zellen = [];
  let spaltenzahl = 0, ohneFuss = zeilen.length;
  zeilen.forEach((tr, z) => {
    belegt[z] = belegt[z] || [];
    let sp = 0;
    for (const td of tr.kinder) {
      if (td.tag !== "td" && td.tag !== "th") continue;
      while (belegt[z][sp]) sp++;
      const cs = Math.max(1, Math.min(50, +td.attr.colspan || 1)), rs = Math.max(1, Math.min(ohneFuss - z, +td.attr.rowspan || 1));
      for (let a = 0; a < rs; a++) for (let b = 0; b < cs; b++) (belegt[z + a] = belegt[z + a] || [])[sp + b] = true;
      const abs = alleAbsaetze(td, K);
      // Linien von Kästen in der Zelle (z. B. Summenstrich) übernimmt die Zelle
      const kern = td.kinder.filter(k => !unsichtbar(k)), innen = kern.length === 1 && kern[0].tag === "div" ? kern[0].stil.rand : [];
      zellen.push({ z, sp, cs, rs, td, abs, rand: td.stil.rand.map((r, i) => r || innen[i] || null), grund: td.stil.grund || tr.stil.grund || (tr.eltern.stil.grund || "") });
      sp += cs;
      spaltenzahl = Math.max(spaltenzahl, sp);
    }
  });
  return { zellen, zeilen: zeilen.length, spalten: spaltenzahl };
}
function spaltenbreiten(r, w, K) {
  const s = K.s, nat = Array(r.spalten).fill(0), min = Array(r.spalten).fill(0);
  const rahmen = c => (c.td.stil.polster[1] + c.td.stil.polster[3]) * s + 4;
  for (const c of [...r.zellen].sort((a, b) => a.cs - b.cs)) {
    const feste = typeof c.td.stil.breite === "number" ? c.td.stil.breite * s : 0;
    const b = Math.max(feste, absaetzeBreite(c.abs, s) * 1.03 + rahmen(c));
    const wort = Math.max(0, ...c.abs.flatMap(a => a.laeufe.filter(l => !l.br).flatMap(l => l.text.split(" ").map(x => breite(x, l.stil) * s)))) * 1.03 + rahmen(c);
    const hat = nat.slice(c.sp, c.sp + c.cs).reduce((x, y) => x + y, 0), hatM = min.slice(c.sp, c.sp + c.cs).reduce((x, y) => x + y, 0);
    for (let i = c.sp; i < c.sp + c.cs; i++) {
      if (b > hat) nat[i] += (b - hat) / c.cs;
      if (wort > hatM) min[i] += (wort - hatM) / c.cs;
    }
  }
  const summe = nat.reduce((a, b) => a + b, 0), smin = min.reduce((a, b) => a + b, 0);
  if (summe <= w) return nat.map(b => Math.max(b, 12 * s));
  if (smin >= w) return min.map(b => b * w / smin);
  return nat.map((b, i) => min[i] + (b - min[i]) * (w - smin) / (summe - smin));
}
function tabelle(n, w, K) {
  const s = K.s, st = n.stil, r = raster(n, K);
  if (!r.zellen.length) return { h: 0, teile: [] };
  let br = spaltenbreiten(r, w, K);
  const summe = br.reduce((a, b) => a + b, 0);
  const soll = st.breite && st.breite.p ? Math.min(w, st.breite.p * w) : typeof st.breite === "number" ? Math.min(w, st.breite * s) : 0;
  if (soll > summe) br = br.map(b => b * soll / summe);
  const tw = br.reduce((a, b) => a + b, 0), hoehen = Array(r.zeilen).fill(20 * s);
  for (const c of [...r.zellen].sort((a, b) => a.rs - b.rs)) {
    const p = c.td.stil.polster, cw = br.slice(c.sp, c.sp + c.cs).reduce((a, b) => a + b, 0) - (p[1] + p[3]) * s;
    const inhalt = c.abs.length ? absaetzeHoehe(c.abs, cw, s) : c.td.stil.groesse * s * 1.25;
    const h = inhalt + (p[0] + p[2]) * s + 2, hat = hoehen.slice(c.z, c.z + c.rs).reduce((a, b) => a + b, 0);
    if (h > hat) for (let i = c.z; i < c.z + c.rs; i++) hoehen[i] += (h - hat) / c.rs;
  }
  const h = hoehen.reduce((a, b) => a + b, 0), schritt = n.schritt || 0, x0 = tabellenlage(n, w, tw);
  // PowerPoint kann Tabellenzellen nicht einzeln einblenden: solche Einträge liegen als Textfeld auf der leeren Zelle.
  const darauf = [];
  for (const c of r.zellen) {
    if (!c.abs.some(a => a.schritt > schritt)) continue;
    const p = c.td.stil.polster, summe = (l, von, bis) => l.slice(von, bis).reduce((a, b) => a + b, 0);
    const cw = summe(br, c.sp, c.sp + c.cs), ch = summe(hoehen, c.z, c.z + c.rs);
    const t = textTeil(c.abs, cw - (p[1] + p[3]) * s, s, "left");
    darauf.push({ ...t, x: x0 + summe(br, 0, c.sp) + p[3] * s, y: summe(hoehen, 0, c.z) + (ch - t.h) / 2, name: "Tabelleneintrag" });
    c.abs = [];
  }
  const eintraege = darauf.length;
  // Striche über eine Zelle (Buchhalternase) als Linien
  for (const c of r.zellen) for (const svg of [...alle(c.td)].filter(k => k.tag === "svg")) {
    const cw = br.slice(c.sp, c.sp + c.cs).reduce((a, b) => a + b, 0), ch = hoehen.slice(c.z, c.z + c.rs).reduce((a, b) => a + b, 0);
    const cx = x0 + br.slice(0, c.sp).reduce((a, b) => a + b, 0), cy = hoehen.slice(0, c.z).reduce((a, b) => a + b, 0);
    for (const z of streckenzuege(svg) || []) for (let i = 1; i < z.punkte.length; i++) {
      const [a, b] = [z.punkte[i - 1], z.punkte[i]].map(q => [cx + q[0] * cw, cy + q[1] * ch]);
      darauf.push({ art: "linie", x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]), kippen: (b[0] - a[0]) * (b[1] - a[1]) < 0,
        rand: { w: (z.stil.strichbreite || 3) * s, f: z.stil.strich || z.stil.farbe, art: "solid" }, schritt: svg.schritt || 0 });
    }
  }
  if (eintraege) K.hinweis("Tabelleneinträge, die nacheinander erscheinen, liegen als einzelne Textfelder über der Tabelle. PowerPoint kann Tabellenzellen nicht einzeln einblenden.");
  return { h, teile: [{ art: "tabelle", x: x0, y: 0, w: tw, h, raster: r, breiten: br, hoehen, schritt }, ...darauf] };
}
/** Einfache Linien einer SVG-Grafik als Punkte von 0 bis 1, null bei allem anderen */
function streckenzuege(svg) {
  const vb = (svg.attr.viewbox || "").split(/[\s,]+/).map(Number), teile = svg.kinder.filter(k => k.tag[0] !== "#");
  if (vb.length !== 4 || !(vb[2] > 0 && vb[3] > 0) || !teile.length || teile.some(k => k.tag !== "polyline" && k.tag !== "line")) return null;
  return teile.map(k => {
    const z = (k.tag === "line" ? ["x1", "y1", "x2", "y2"].map(a => k.attr[a] || 0).join(" ") : k.attr.points || "").trim().split(/[\s,]+/).map(Number), punkte = [];
    for (let i = 0; i + 1 < z.length; i += 2) punkte.push([(z[i] - vb[0]) / vb[2], (z[i + 1] - vb[1]) / vb[3]]);
    return { punkte, stil: k.stil };
  });
}
function tabellenlage(n, w, tw) {
  const st = n.stil, lage = n.eltern ? n.eltern.stil.lage : "center", l = st.aussen[3], re = st.aussen[1];
  if (l === "auto" && re === "auto") return (w - tw) / 2;
  if (l === "auto") return w - tw;
  if (re === "auto") return 0;
  return lage === "center" ? (w - tw) / 2 : 0;
}

// ---------------------------------------------------------------- Bilder

function bildgroesse(b) {
  const u16 = i => b[i] << 8 | b[i + 1], u32 = i => (b[i] * 16777216) + (b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3]);
  if (b[0] === 0x89 && b[1] === 0x50) return { art: "png", w: u32(16), h: u32(20) };
  if (b[0] === 0x47 && b[1] === 0x49) return { art: "gif", w: b[6] | b[7] << 8, h: b[8] | b[9] << 8 };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2, dreh = 1;
    while (i < b.length - 9) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1], l = u16(i + 2);
      if (m === 0xe1 && b[i + 4] === 0x45 && b[i + 5] === 0x78) {
        const t = i + 10, le = b[t] === 0x49, r16 = p => le ? b[p] | b[p + 1] << 8 : u16(p), r32 = p => le ? b[p] | b[p + 1] << 8 | b[p + 2] << 16 : u32(p);
        const ifd = t + r32(t + 4), anz = r16(ifd);
        for (let k = 0; k < anz && k < 60; k++) if (r16(ifd + 2 + k * 12) === 0x112) dreh = r16(ifd + 10 + k * 12);
      }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { art: "jpeg", h: u16(i + 5), w: u16(i + 7), dreh };
      if (m === 0xff || (m >= 0xd0 && m <= 0xd9)) { i += m === 0xff ? 1 : 2; continue; }
      i += 2 + l;
    }
  }
  return null;
}
function bytes(url) {
  const m = url.match(/^data:([^,]*?)(;base64)?,([\s\S]*)$/);
  if (!m) return null;
  try {
    const roh = m[2] ? atob(m[3].replace(/\s/g, "")) : unescape(m[3]);
    return Uint8Array.from(roh, z => z.charCodeAt(0));
  } catch (e) { return null; }
}
/** Formate, die PowerPoint nicht sicher kann (SVG, WebP …), und gedrehte Handyfotos über eine Zeichenfläche als PNG/JPEG */
function umwandeln(url, foto) {
  return new Promise(fertig => {
    if (typeof document === "undefined") return fertig(null);
    const b = new Image();
    b.onerror = () => fertig(null);
    b.onload = () => {
      const w = b.naturalWidth || 800, h = b.naturalHeight || 600, svg = /^data:image\/svg/.test(url);
      const f = svg ? Math.min(4, Math.max(1, 1600 / w)) : Math.min(1, 2600 / Math.max(w, h));
      const c = document.createElement("canvas");
      c.width = Math.round(w * f); c.height = Math.round(h * f);
      c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
      try { fertig({ daten: foto ? c.toDataURL("image/jpeg", 0.9) : c.toDataURL("image/png"), w, h }); } catch (e) { fertig(null); }
    };
    b.src = url;
  });
}
async function ladeBild(url) {
  const b = bytes(url);
  if (!b) return null;
  const g = bildgroesse(b);
  if (g && g.w && g.h && !(g.dreh > 1)) {
    let roh = "";
    if (/;base64,/.test(url)) roh = url.slice(url.indexOf(",") + 1).replace(/\s/g, "");
    else { for (const x of b) roh += String.fromCharCode(x); roh = btoa(roh); }
    return { w: g.w, h: g.h, daten: `data:image/${g.art};base64,${roh}` };
  }
  const erg = await umwandeln(url, g && g.art === "jpeg");
  // SVG nur mit viewBox: der Browser zeigt es so breit wie die Folie, meldet als Größe aber 300 Pixel
  const kopf = !g && erg && new TextDecoder().decode(b).match(/<svg\b[^>]*>/i);
  if (kopf) {
    const a = attribute(kopf[0].slice(4)), vb = (a.viewbox || "").trim().split(/[\s,]+/).map(Number), fest = v => /^[\d.]+(px|pt|mm|cm|in)?$/.test((v || "").trim());
    if (!fest(a.width) && !fest(a.height) && vb[2] > 0 && vb[3] > 0) { erg.w = 1e4; erg.h = 1e4 * vb[3] / vb[2]; }
  }
  return erg;
}
const pfadform = p => { let q = String(p).replace(/^\.\//, ""); try { q = decodeURIComponent(q); } catch (e) { /* bleibt */ } return q.split(/[?#]/)[0]; };

// ---------------------------------------------------------------- Folien-XML

const xml = t => t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function farbeXml(f, thema) {
  const s = f === thema[1] ? "tx1" : f === thema[2] ? "tx2" : f === thema[3] ? "hlink" : "";
  return `<a:solidFill>${s ? `<a:schemeClr val="${s}"/>` : `<a:srgbClr val="${f.toUpperCase()}"/>`}</a:solidFill>`;
}
function laufEigenschaften(tag, st, F, mitLink) {
  const pt = Math.max(1, Math.round(st.groesse * F.s * F.pt * 2) / 2);
  let t = `<${tag} lang="de-DE" sz="${Math.round(pt * 100)}"`;
  t += st.fett ? ' b="1"' : ' b="0"';
  if (st.kursiv) t += ' i="1"';
  if (st.unter) t += ` u="${st.unter}"`;
  if (st.durch) t += ' strike="sngStrike"';
  if (st.gross) t += ' cap="all"';
  if (st.hoch) t += ` baseline="${st.hoch > 0 ? 30000 : -25000}"`;
  t += ' dirty="0">' + (st.farbe ? farbeXml(st.farbe, F.thema) : "<a:noFill/>");
  const sch = st.schrift === "titel" ? "+mj-lt" : st.schrift === "code" ? CODESCHRIFT : "+mn-lt";
  t += `<a:latin typeface="${sch}"/>`;
  if (mitLink && /^(https?:|mailto:)/i.test(st.link || "")) t += `<a:hlinkClick r:id="${F.link(st.link)}"/>`;
  return t + `</${tag}>`;
}
function absatzXml(a, erster, F) {
  const emu = px => Math.round(px * F.s * F.pt * 12700);
  const lage = { left: "l", center: "ctr", right: "r" }[a.lage] || "l";
  let p = "<a:pPr", punkt = "<a:buNone/>";
  if (a.liste) {
    const li = a.liste;
    p += ` marL="${emu(einzug(a))}" indent="${li.art === "fort" ? 0 : -emu(li.tiefe)}" algn="${lage}"${li.ebene ? ` lvl="${Math.min(8, li.ebene)}"` : ""}>`;
    if (li.art === "zahl") punkt = `<a:buFont typeface="+mn-lt"/><a:buAutoNum type="arabicPeriod"${li.start && li.nr > 1 ? ` startAt="${li.nr}"` : ""}/>`;
    else if (li.art === "punkt") punkt = `<a:buFont typeface="Arial"/><a:buChar char="${li.ebene === 1 ? "▪" : li.ebene > 1 ? "◦" : "•"}"/>`;
  } else p += ` marL="0" indent="0" algn="${lage}">`;
  p += `<a:lnSpc><a:spcPct val="${Math.round(Math.max(1, a.zh / ZEILE) * 100) * 1000}"/></a:lnSpc><a:spcBef><a:spcPts val="${erster ? 0 : Math.round(a.vor * F.s * F.pt * 100)}"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft>${punkt}</a:pPr>`;
  let letzter = a.leerstil;
  for (const l of a.laeufe) {
    letzter = l.stil;
    p += l.br ? `<a:br>${laufEigenschaften("a:rPr", l.stil, F)}</a:br>` : `<a:r>${laufEigenschaften("a:rPr", l.stil, F, true)}<a:t>${xml(l.text)}</a:t></a:r>`;
  }
  return "<a:p>" + p + (letzter ? laufEigenschaften("a:endParaRPr", letzter, F) : "") + "</a:p>";
}
const absaetzeXml = (abs, F) => abs.map((a, i) => absatzXml(a, !i, F)).join("");

/** Animation „Erscheinen“ beim Klick, Aufbau wie von PowerPoint selbst geschrieben */
function zeitXml(klicks) {
  if (!klicks.length) return "";
  let id = 3;
  const bauen = new Map();
  const ablauf = klicks.map(ziele => {
    let t = `<p:par><p:cTn id="${id++}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="${id++}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>`;
    ziele.forEach((z, i) => {
      const form = z.absatz === undefined ? `<p:spTgt spid="${z.id}"/>` : `<p:spTgt spid="${z.id}"><p:txEl><p:pRg st="${z.absatz}" end="${z.absatz}"/></p:txEl></p:spTgt>`;
      t += `<p:par><p:cTn id="${id++}" presetID="1" presetClass="entr" presetSubtype="0" fill="hold"${z.text ? ' grpId="0"' : ""} nodeType="${i ? "withEffect" : "clickEffect"}"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:set><p:cBhvr><p:cTn id="${id++}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn><p:tgtEl>${form}</p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set></p:childTnLst></p:cTn></p:par>`;
      if (z.text) bauen.set(z.id, z.absatz !== undefined ? ' build="p"' : z.flaeche ? ' animBg="1"' : "");
    });
    return t + "</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>";
  }).join("");
  const liste = [...bauen].map(([i, a]) => `<p:bldP spid="${i}" grpId="0"${a}/>`).join("");
  return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${ablauf}</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst>${liste ? `<p:bldLst>${liste}</p:bldLst>` : ""}</p:timing>`;
}

function nachbearbeiten(quelle, rels, teile, F0) {
  let nr = 0;
  const links = new Map(), abgelegt = [...rels.matchAll(/Id="rId(\d+)"/g)].map(m => +m[1]);
  let frei = Math.max(0, ...abgelegt) + 1;
  const F = { ...F0, link(u) { if (!links.has(u)) links.set(u, "rId" + frei++); return links.get(u); } };
  const anfang = quelle.indexOf("</p:grpSpPr>") + "</p:grpSpPr>".length, ende = quelle.indexOf("</p:spTree>");
  const formen = quelle.slice(anfang, ende).match(/<p:(sp|pic|graphicFrame|cxnSp)>[\s\S]*?<\/p:\1>/g) || [];
  formen.length = Math.min(formen.length, teile.length);   // PptxGenJS hängt leere Platzhalter an
  let id = 2;
  const klicks = new Map();
  const zeige = (schritt, ziel) => { if (!schritt) return; if (!klicks.has(schritt)) klicks.set(schritt, []); klicks.get(schritt).push(ziel); };
  const fertige = formen.map((f, i) => {
    const t = teile[i];
    t.id = id++;
    f = f.replace(/<p:cNvPr id="\d+" name="[^"]*"/, `<p:cNvPr id="${t.id}" name="${xml(t.name)}"`);
    // Platzhalter nehmen sonst die Lage aus dem Folienlayout
    if (t.titel) f = f.replace(/<a:off [^>]*\/><a:ext [^>]*\/>/, () => { const e = v => Math.round(v * F.pt * 12700); return `<a:off x="${e(t.x)}" y="${e(t.y)}"/><a:ext cx="${e(t.w)}" cy="${e(t.h)}"/>`; });
    if (t.art === "text") f = f.replace(/<a:p>[\s\S]*<\/a:p>/, () => absaetzeXml(t.abs, F));
    if (t.art === "tabelle") f = f.replace(/<a:p>(?:(?!<\/a:p>)[\s\S])*§(\d+)§[\s\S]*?<\/a:p>/g, (g, k) => {
      const c = t.raster.zellen[+k];
      return c.abs.length ? absaetzeXml(c.abs, F) : "<a:p>" + laufEigenschaften("a:endParaRPr", c.td.stil, F) + "</a:p>";
    });
    return f;
  });
  // Kästen mit Inhalt gruppieren, damit man sie in PowerPoint als Ganzes verschieben kann. Tabellen und
  // absatzweise Eingeblendetes dürfen nicht in Gruppen stehen.
  const aus = [];
  for (let i = 0; i < teile.length;) {
    const g = teile[i].gruppe;
    let j = i + 1;
    while (g && j < teile.length && teile[j].gruppe === g) j++;
    const satz = teile.slice(i, j);
    const geht = satz.length > 1 && satz.every(t => t.art !== "tabelle" && !t.titel && t.schritt === satz[0].schritt && (t.art !== "text" || t.abs.every(a => a.schritt === t.abs[0].schritt && (!a.schritt || a.schritt === t.schritt))));
    if (geht) {
      const ma = fertige.slice(i, j).map(f => f.match(/<a:off x="(-?\d+)" y="(-?\d+)"\/>\s*<a:ext cx="(\d+)" cy="(\d+)"/).slice(1).map(Number));
      const x = Math.min(...ma.map(m => m[0])), y = Math.min(...ma.map(m => m[1])), w = Math.max(...ma.map(m => m[0] + m[2])) - x, h = Math.max(...ma.map(m => m[1] + m[3])) - y;
      const gid = id++;
      aus.push(`<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${gid}" name="${xml(satz[0].name)} (Gruppe)"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/><a:chOff x="${x}" y="${y}"/><a:chExt cx="${w}" cy="${h}"/></a:xfrm></p:grpSpPr>${fertige.slice(i, j).join("")}</p:grpSp>`);
      zeige(satz[0].schritt, { id: gid });
      i = j;
      continue;
    }
    satz.forEach((t, k) => {
      aus.push(fertige[i + k]);
      const text = /^<p:sp>/.test(fertige[i + k]), flaeche = t.art !== "text" || !!(t.grund || t.rand);
      if (t.schritt) zeige(t.schritt, { id: t.id, text, flaeche });
      else if (t.art === "text") t.abs.forEach((a, p) => zeige(a.schritt, { id: t.id, text: true, absatz: p }));
    });
    i = j;
  }
  nr = [...klicks.keys()].sort((a, b) => a - b).map(k => klicks.get(k));
  let neu = quelle.slice(0, anfang) + aus.join("") + quelle.slice(ende);
  neu = neu.replace(/<\/p:sld>\s*$/, zeitXml(nr) + "</p:sld>");
  const neueRels = rels.replace("</Relationships>", [...links].map(([u, r]) => `<Relationship Id="${r}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xml(encodeURI(decodeURIsicher(u)))}" TargetMode="External"/>`).join("") + "</Relationships>");
  return [neu, neueRels];
}
const decodeURIsicher = u => { try { return decodeURI(u); } catch (e) { return u; } };

// ---------------------------------------------------------------- Export

/** Markdown jedes Elements einzeln, damit jedes sein eigenes Textfeld bekommt */
function quelltexte(folie) {
  const kern = global.Praesentation;
  return (folie.elemente || []).map(e => {
    if (!kern) return e.roh ?? e.text ?? "";
    return kern.geaendert(JSON.parse(JSON.stringify(e))).roh || "";   // e.roh selbst kann veraltet sein
  });
}

function folieZuBaum(folie) {
  const wurzel = { tag: "div", attr: {}, kinder: [] };
  // Ein Kasten kann über mehrere Elemente gehen (offenes <div>), deshalb nur trennen, wenn jedes für sich aufgeht
  const texte = quelltexte(folie).map(emojis);
  const offen = t => (t.match(/<div\b/gi) || []).length !== (t.match(/<\/div>/gi) || []).length;
  for (const t of texte.some(offen) ? [texte.join("\n\n")] : texte) {
    const k = baum(mdZuHtml(t));
    k.element = true; k.eltern = wurzel;
    wurzel.kinder.push(k);
  }
  kommentare(wurzel);
  return wurzel;
}

const STUFEN = [[1, 1], [1, .92], [1, .84], [1, .76], [1, .7], [.95, .7], [.9, .66], [.85, .62], [.8, .58], [.75, .54], [.7, .5], [.65, .47], [.6, .44], [.55, .41], [.5, .38], [.45, .35], [.4, .32], [.35, .3], [.3, .27]];

async function exportieren(satz, optionen) {
  const Pptx = global.PptxGenJS || (typeof PptxGenJS !== "undefined" ? PptxGenJS : null), Zip = global.JSZip || (typeof JSZip !== "undefined" ? JSZip : null);
  if (!Pptx || !Zip) throw new Error("lib/pptxgen.bundle.js fehlt.");
  const bilder = (optionen && optionen.bilder) || {}, kopf = satz.kopf || {};
  const gemeldet = new Map();
  const melde = (text, folie) => { if (!gemeldet.has(text)) gemeldet.set(text, new Set()); if (folie) gemeldet.get(text).add(folie); };

  const thema = THEMEN[String(kopf.thema || "solarized").toLowerCase()] || THEMEN.solarized;
  const B = +kopf.breite || 960, H = B * 9 / 16, ZOLL = 13.333 / B, PT = 960 / B;
  const rand0 = B * 0.03, innenB = B - 2 * rand0, innenH = H - 2 * B * 0.02;

  const pptx = new Pptx();
  pptx.defineLayout({ name: "BREIT", width: 13.333, height: 7.5 });
  pptx.layout = "BREIT";
  pptx.theme = { headFontFace: TITELSCHRIFT, bodyFontFace: TEXTSCHRIFT };
  pptx.title = kopf.titel || "Präsentation";
  pptx.author = kopf.autor || "";
  pptx.company = "";
  pptx.subject = "";
  pptx.defineSlideMaster({ title: "Folie", background: { color: thema[0].toUpperCase() },
    objects: [{ placeholder: { options: { name: "Titel", type: "title", x: rand0 * ZOLL, y: 0.4, w: innenB * ZOLL, h: 1, align: "center", valign: "top", margin: 0, fontFace: TITELSCHRIFT, fontSize: 30, bold: true, color: thema[2].toUpperCase() }, text: "" } }] });

  // Stile: Grundstil, Arbeitsauftrag aus dem Kern, dann alles aus der Datei
  const folien = (satz.folien || []).map(f => ({ f, wurzel: folieZuBaum(f) }));
  let css = "";
  for (const { wurzel } of folien) for (const n of alle(wurzel)) if (n.tag === "style") css += n.text + "\n";
  const stilText = t => (t || "").replace(/<\/?style[^>]*>/gi, "");
  const kernStil = global.Praesentation && global.Praesentation.stil;
  const alleRegeln = regeln(GRUNDSTIL + stilText(kernStil) + "\n" + stilText(satz.stilRoh) + "\n" + css, 0);

  // Bilder vorbereiten
  const nach = new Map(Object.entries(bilder).map(([p, u]) => [pfadform(p), u])), geladen = new Map();
  for (const { wurzel } of folien) for (const n of alle(wurzel)) {
    if (n.tag !== "img" || geladen.has(n.attr.src)) continue;
    const q = n.attr.src || "", url = q.startsWith("data:") ? q : bilder[q] || nach.get(pfadform(q));
    geladen.set(q, url ? await ladeBild(url) : null);
  }

  const plaene = [];
  folien.forEach(({ f, wurzel }, i) => {
    const nummer = i + 1, hinweis = t => melde(t, nummer);
    const attr = attribute((f.attribute || "").replace(/^\s*<!--\s*\.slide:?|-->\s*$/g, ""));
    for (const n of alle(wurzel)) if (n.tag === "img" && !geladen.get(n.attr.src || "")) hinweis(/^https?:/.test(n.attr.src || "") ? "Bilder aus dem Internet fehlen, dort steht ein Platzhalter. Bild herunterladen und einfügen." : /^data:/.test(n.attr.src || "") ? "Ein eingebettetes Bild ließ sich nicht umwandeln." : `Das Bild „${pfadform(n.attr.src || "").split("/").pop()}“ fehlt, dort steht ein Platzhalter.`);
    schritte(wurzel, hinweis);
    const grund = farbe(attr["data-background-color"] || attr["data-background"] || "") || null;
    const dunkel = grund && [0, 2, 4].reduce((s, k) => s + parseInt(grund.substr(k, 2), 16) * [.3, .59, .11][k / 2], 0) < 128;
    const basis = { farbe: dunkel ? "ffffff" : thema[1], titelfarbe: dunkel ? "ffffff" : thema[2], linkfarbe: thema[3], groesse: 40, fett: false, kursiv: false, lage: "center", schrift: "text", gross: false, unter: "", durch: false, hoch: 0, link: "", vorformat: false, zh: 1.3 };
    wurzel.attr.style = attr.style || "";
    stile(wurzel, basis, alleRegeln);

    let erg, K;
    for (const [s, b] of STUFEN) {
      K = { s, b, H: innenH, gruppen: 0, titelVergeben: false, hinweis, bild: q => geladen.get(q) };
      erg = fluss(wurzel, innenB, K);
      if (erg.h <= innenH && (!K.eng || s <= 0.75)) break;   // eng: Wörter passen nicht nebeneinander, Schrift kleiner
    }
    if (erg.h > innenH) hinweis("Auf der Folie steht mehr, als hineinpasst. Bitte in PowerPoint aufteilen.");
    else if (K.s < 0.6) hinweis("Der Text ist sehr klein geworden, damit alles auf die Folie passt.");
    schiebe(erg.teile, rand0, Math.max(H * 0.02, (H - erg.h) / 2));
    // Uhr außerhalb eines Kastens: oben rechts auf der Folie
    for (const e of wurzel.kinder) for (const z of e.kinder) if (z.tag === "x-zeit") erg.teile.push({ ...uhr(z, 256, 92, 1), x: B - 286, y: 24, uhrFrei: true });
    if ([...alle(wurzel)].some(n => n.tag === "x-zeit")) hinweis("Der Countdown steht nur als Zeitangabe da, er läuft in PowerPoint nicht.");
    plaene.push({ f, teile: erg.teile, s: K.s, grund, attr });
  });

  // Formen anlegen
  for (const p of plaene) {
    const folie = pptx.addSlide({ masterName: "Folie" });
    if (p.grund) folie.background = { color: p.grund.toUpperCase() };
    const hb = p.attr["data-background-image"];
    if (hb) {
      const url = bilder[hb] || nach.get(pfadform(hb)), b = url && await ladeBild(url);
      if (b) folie.background = { data: b.daten }; else melde("Hintergrundbilder fehlen.", plaene.indexOf(p) + 1);
    }
    if (p.attr["data-visibility"] === "hidden") folie.hidden = true;
    const notiz = (p.f.notizen || "").trim();
    if (notiz) folie.addNotes(notiz);
    let zaehler = 0;
    // Gruppen müssen im XML zusammenstehen
    p.teile = p.teile.filter(t => t.art !== "text" || t.abs.length);
    if (!p.teile.some(t => t.titel)) {
      // Folientitel für Gliederung und Vorlesen: erste Überschrift, falls sie nicht in einem Kasten steht
      const t = p.teile.find(x => x.art === "text" && !x.gruppe && !x.grund && !x.schritt && x.abs.every(a => a.laeufe[0] && a.laeufe[0].stil.schrift === "titel" && !a.schritt));
      if (t) t.titel = true;
    }
    for (const t of p.teile) {
      zaehler++;
      const lage = { x: t.x * ZOLL, y: t.y * ZOLL, w: Math.max(0, t.w) * ZOLL, h: Math.max(0, t.h) * ZOLL };
      const strich = r => ({ color: (r.f || thema[1]).toUpperCase(), width: Math.max(0.5, Math.round(r.w * (t.art === "linie" ? 1 : p.s) * PT * 4) / 4), dashType: { dashed: "dash", dotted: "sysDot" }[r.art] || "solid" });
      if (t.art === "bild") { t.name = "Bild " + zaehler; folie.addImage({ ...lage, data: t.daten, altText: t.alt, objectName: "F" }); continue; }
      if (t.art === "linie") { t.name = "Linie " + zaehler; folie.addShape("line", { ...lage, flipV: !!t.kippen, line: strich(t.rand), objectName: "F" }); continue; }
      if (t.art === "tabelle") {
        t.name = "Tabelle " + zaehler;
        const zeilen = Array.from({ length: t.raster.zeilen }, () => []);
        t.raster.zellen.forEach((c, k) => {
          const st = c.td.stil, pol = st.polster.map(x => Math.min(0.9, x * p.s * ZOLL));
          // Nachbarzellen teilen sich Linien (border-collapse)
          const o = { margin: pol, valign: { top: "top", bottom: "bottom" }[st.senkrecht] || "middle",
            border: c.rand.map((r, i) => (i === 2 && c.z + c.rs === t.raster.zeilen && r && r.w <= 1) || !r ? { type: "none" } : { type: r.art === "dashed" ? "dash" : "solid", pt: Math.max(0.75, r.w * p.s * PT), color: (r.f || thema[1]).toUpperCase() }) };
          if (c.grund) o.fill = { color: c.grund.toUpperCase() };
          if (c.cs > 1) o.colspan = c.cs;
          if (c.rs > 1) o.rowspan = c.rs;
          zeilen[c.z].push({ text: "§" + k + "§", options: o });
        });
        folie.addTable(zeilen, { x: lage.x, y: lage.y, w: lage.w, colW: t.breiten.map(b => b * ZOLL), rowH: t.hoehen.map(h => h * ZOLL), objectName: "F" });
        continue;
      }
      const o = { ...lage, objectName: "F", margin: 0, valign: t.anker === "mid" ? "middle" : "top" };
      if (t.radius) { o.shape = "roundRect"; o.rectRadius = Math.min(t.radius * ZOLL, lage.w / 2, lage.h / 2); }
      else if (t.grund || t.rand) o.shape = "rect";
      if (t.grund) o.fill = { color: t.grund.toUpperCase() };
      if (t.rand) o.line = strich(t.rand);
      if (t.art === "kasten") { t.name = t.name + " " + zaehler; folie.addShape(o.shape || "rect", o); continue; }
      if (t.polster) { const q = t.polster.map(x => x * PT); o.margin = [q[3], q[1], q[2], q[0]]; }
      if (t.titel) { o.placeholder = "Titel"; t.name = "Titel"; }
      else { t.name = (t.name || "Text") + " " + zaehler; if (!t.fest) o.fit = "resize"; }
      folie.addText("§T§", o);
    }
  }

  const roh = await pptx.write({ outputType: "arraybuffer" });
  const zip = await Zip.loadAsync(roh);
  for (let i = 0; i < plaene.length; i++) {
    const pfad = `ppt/slides/slide${i + 1}.xml`, relPfad = `ppt/slides/_rels/slide${i + 1}.xml.rels`;
    const [x, r] = nachbearbeiten(await zip.file(pfad).async("string"), await zip.file(relPfad).async("string"), plaene[i].teile, { s: plaene[i].s, pt: PT, thema });
    zip.file(pfad, x); zip.file(relPfad, r);
    // Notizen: jede Zeile ein Absatz (PptxGenJS schreibt alles in einen)
    const notiz = (plaene[i].f.notizen || "").trim(), notizPfad = `ppt/notesSlides/notesSlide${i + 1}.xml`;
    if (notiz && zip.file(notizPfad)) {
      const n = await zip.file(notizPfad).async("string");
      zip.file(notizPfad, n.replace(/(<p:ph type="body"[\s\S]*?<a:lstStyle\/>)[\s\S]*?(<\/p:txBody>)/, (g, a, b) =>
        a + notiz.split(/\r?\n/).map(z => `<a:p>${z ? `<a:r><a:rPr lang="de-DE" dirty="0"/><a:t>${xml(z)}</a:t></a:r>` : ""}</a:p>`).join("") + b));
    }
  }
  await farbschema(zip, thema);
  for (const n of Object.keys(zip.files)) if (zip.files[n].dir) delete zip.files[n];   // Ordnereinträge stören manche Cloud-Dienste
  const blob = await zip.generateAsync({ type: typeof Blob !== "undefined" && typeof document !== "undefined" ? "blob" : "nodebuffer", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
  const hinweise = [...gemeldet].map(([t, f]) => f.size ? `${f.size > 1 ? "Folien" : "Folie"} ${folgen([...f])}: ${t}` : t);
  return { blob, hinweise };
}
/** [1,2,3,7] -> "1–3, 7" */
function folgen(z) {
  const aus = [];
  for (const n of z.sort((a, b) => a - b)) { const l = aus[aus.length - 1]; if (l && l[1] === n - 1) l[1] = n; else aus.push([n, n]); }
  return aus.map(([a, b]) => a === b ? a : b === a + 1 ? `${a}, ${b}` : `${a}–${b}`).join(", ");
}

/** Farben der Vorlage ins Farbschema, damit neue Texte und Formen dazu passen */
async function farbschema(zip, thema) {
  const f = { dk1: thema[1], lt1: thema[0], dk2: thema[2], lt2: "eee8d5", accent1: "268bd2", accent2: "cb4b16", accent3: "b58900", accent4: "859900", accent5: "2aa198", accent6: "d33682", hlink: thema[3], folHlink: "6c71c4" };
  const schema = '<a:clrScheme name="Folien">' + Object.entries(f).map(([k, v]) => `<a:${k}><a:srgbClr val="${v.toUpperCase()}"/></a:${k}>`).join("") + "</a:clrScheme>";
  for (const p of Object.keys(zip.files).filter(n => /^ppt\/theme\/theme\d+\.xml$/.test(n))) {
    const t = await zip.file(p).async("string");
    zip.file(p, t.replace(/<a:clrScheme[\s\S]*?<\/a:clrScheme>/, schema));
  }
}

const api = { exportieren, _intern: { mdZuHtml, baum } };
global.PraesentationPptx = api;
if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
