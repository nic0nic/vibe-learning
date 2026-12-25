/* arbeitsblatt.js – Markdown → Arbeitsblatt im Layout der Selbstlernhefte (A4, schwarz-weiß)
 *
 * Arbeitsblatt.lesen(md)            → doc = {meta: {fach, fuss, kopf}, bloecke: [{typ, titel, text, name, attr}]}
 * Arbeitsblatt.schreiben(doc)       → Markdown (Umkehrung von lesen, für den Block-Editor)
 * Arbeitsblatt.seite(doc, modus, o) → komplettes HTML-Dokument (A4-Seiten, Umbruch per Skript beim Laden)
 *                                     modus 's' Schüler (Lücken leer), 'l' Lehrkraft (Lösungen blau), 'lb' Lösungsblätter
 *                                     o.vorschau = true: Klick auf einen Block meldet {blatt:'wahl', i} an das Elternfenster,
 *                                     o.zoom = Verkleinerung am Bildschirm; nach dem Umbruch kommt {blatt:'fertig', seiten, zuGross}
 * Arbeitsblatt.TYPEN                → [{typ, name, md}] für die Blockleiste
 * Arbeitsblatt.leer(typ)            → neuer Block
 * Arbeitsblatt.VORLAGEN             → [{typ, name, md}] Aufgabentypen (```ankreuzen …) zum Einfügen
 *
 * Markdown:
 *   Vorspann     ---\nfach: BwR 9 · Finanzierung\nfuss: Fußzeile\nkopf: nein\n---   (alles optional)
 *                dazu format: a5 (statt A4), nummern: nein (Kapitel ohne Nummer), logo: bild.svg (rechts neben dem Titel),
 *                skin: lehrbuch|klar|freundlich|technik|klassik (aus arbeitsblatt-skins.js, ohne Angabe Standard); blatt.js nimmt
 *                auch einen Ordner mit skin.css. Skins ändern nur CSS (Linienfarbe über --linie usw., Abstände fest).
 *   # Titel      Kopfzeile Name/Klasse/Datum + Überschrift      ## Kapitel (nummeriert)      ### Zwischenüberschrift
 *   ---          Seitenumbruch          normaler Text → Info-Block (Linie links)
 *   > [!TYP|attr|attr] Titel            Warnungsblock, Inhalt in den folgenden >-Zeilen
 *       TYP: AUFTRAG, ALLTAG, BEISPIEL, UEBERBLICK (MERKE), AUFGABEN, MATERIAL, FORMEL, HINWEIS, CHECK, PLAN,
 *            LEGENDE, INFO, HTML (roh); GitHub: NOTE=Info, TIP=Beispiel, IMPORTANT=Überblick, WARNING=Auftrag,
 *            CAUTION=Hinweis; unbekannte Namen werden ein grauer Kasten mit diesem Namen
 *       attr: 2spaltig, zusammen (nie trennen), neue-seite, nr=3 (Lösungsblatt), klasse=…, stil=… (CSS)
 *             fertige Klassen: schmal (Tabellen nur so breit wie nötig), steckbrief (zweispaltige Tabelle als Steckbrief)
 *   ## Titel {neue-seite|stil=…}        Attribute für Überschriften
 *   [[Antwort]] [[Antwort|30mm]]        Lücke (Schüler leer, Lehrkraft blau)
 *   [[linien 3]] [[karo 4]]             Schreibplatz auf dem Blatt (eigene Zeile)
 *   [[seite 2]] [[seite .bil]]          Seitenzahl von Kapitel 2 bzw. des ersten Elements mit diesem CSS-Selektor
 *   \\frac{Zähler}{Nenner}              Bruch
 *   |||                                 eigene Zeile: Spaltenumbruch (zwei feste Spalten)
 *   ![Text|60%](bild.png)               Bild mit Breite
 *   Aufgaben: nummerierte Liste in [!AUFGABEN], Zeile „Lösung: …“ im Punkt erscheint nur in der Lehrkraftfassung
 *                (beginnt die Liste mit 3., wird ab 3 weitergezählt)
 *   Aufgabentypen als Codeblock mit Typname (auch eingerückt in Aufgaben und Kästen), Optionen hinter dem Namen:
 *     ```ankreuzen [x] richtig / [ ] falsch je Zeile (spalten=2, mischen)   ```richtigfalsch dasselbe als Tabelle (werte=ja/nein,
 *     verbessern: [ ] Aussage => Berichtigung)   ```verbessern Text mit {falsch|richtig} (anzahl, linien=3, mono)
 *     ```zuordnen links | rechts   ```sortieren Kategorie: Begriff, Begriff   ```reihenfolge Schritte in richtiger Folge
 *     ```lueckentext Text mit [[Lücken]] + Wortspeicher (extra="…", speicher=unten|nein)   ```markieren Text mit [[Stelle]], [[…|2]]
 *     ```kreuzwort Wort | Hinweis (loesungswort=…, breite=20, laenge)   ```suchsel ein Wort je Zeile (richtungen=…, groesse=12x10)
 *     ```silbenraetsel Sil-ben | Hinweis   ```karteikarten vorne | hinten (spalten, leer)   ```beschriften x y | Begriff (bild=…, breite=60%)
 *     Für alle: hinweis="…". Fehler erscheinen rot im Blatt. Andere Namen (```python …) bleiben Code.
 *   Symbole ✎ ✔ stehen in <span class="ico"> (Skins können sie ersetzen), SVG-Schrift der Rätsel per CSS überschreibbar.
 *   In eigenem HTML/SVG: class="a" = Lücke, class="lsg" = SVG-Text nur in der Lösung, class="nur-lsg" = Element nur in der Lösung
 *   Nach dem Umbruch stehen Seitenzahl und zu große Blöcke in <html data-seiten data-zugross>.
 *   Rohes HTML (Zeile beginnt mit <div, <table, <svg, <style …) bleibt erhalten.
 */
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

  const TYPEN = [
    {typ: 'titel', name: 'Titel', md: '#'},
    {typ: 'kap', name: 'Kapitel', md: '##'},
    {typ: 'h3', name: 'Zwischentitel', md: '###'},
    {typ: 'info', name: 'Info', md: 'INFO'},
    {typ: 'auftrag', name: 'Auftrag', md: 'AUFTRAG'},
    {typ: 'alltag', name: 'Alltagsbezug', md: 'ALLTAG'},
    {typ: 'beispiel', name: 'Beispiel', md: 'BEISPIEL'},
    {typ: 'ueberblick', name: 'Überblick', md: 'UEBERBLICK'},
    {typ: 'aufgaben', name: 'Aufgaben', md: 'AUFGABEN'},
    {typ: 'material', name: 'Material', md: 'MATERIAL'},
    {typ: 'formel', name: 'Formel', md: 'FORMEL'},
    {typ: 'hinweis', name: 'Hinweis', md: 'HINWEIS'},
    {typ: 'check', name: 'Lösung vergleichen', md: 'CHECK'},
    {typ: 'plan', name: 'Arbeitsplan', md: 'PLAN'},
    {typ: 'legende', name: 'Legende', md: 'LEGENDE'},
    {typ: 'html', name: 'Eigenes HTML', md: 'HTML'},
    {typ: 'seite', name: 'Seitenumbruch', md: '---'}
  ];
  const MD = Object.fromEntries(TYPEN.map(t => [t.typ, t.md]));
  const norm = s => String(s).trim().toUpperCase().replace(/Ä/g, 'AE').replace(/Ö/g, 'OE').replace(/Ü/g, 'UE').replace(/ß/g, 'SS').replace(/[^A-Z0-9]/g, '');
  const ALIAS = Object.assign(Object.fromEntries(TYPEN.filter(t => /^[A-Z]/.test(t.md)).map(t => [t.md, t.typ])), {
    NOTE: 'info', TIP: 'beispiel', IMPORTANT: 'ueberblick', WARNING: 'auftrag', CAUTION: 'hinweis',
    MERKE: 'ueberblick', MERKKASTEN: 'ueberblick', UBERBLICK: 'ueberblick', AUFGABE: 'aufgaben', ARBEITSAUFTRAG: 'aufgaben',
    SZENARIO: 'auftrag', KONTROLLE: 'check', ARBEITSPLAN: 'plan', ROH: 'html'
  });
  const OHNE_INHALT = ['seite', 'plan', 'legende', 'titel', 'kap', 'h3'];
  const MIT_TITEL = ['titel', 'kap', 'h3', 'auftrag', 'alltag', 'beispiel', 'ueberblick', 'aufgaben', 'material', 'box'];
  const MIT_NR = ['ueberblick', 'aufgaben', 'check'];

  const leer = typ => ({typ, titel: '', text: '', name: '', attr: {}});

  /* ---------- Attribute ---------- */
  function attrLesen(s) {
    const a = {};
    String(s || '').split('|').map(x => x.trim()).filter(Boolean).forEach(x => {
      const m = /^([\w-]+)\s*=\s*(.*)$/.exec(x);
      const k = (m ? m[1] : x).toLowerCase();
      if (['2spaltig', 'zweispaltig', 'spalten', 'cols'].includes(k)) a.spalten = true;
      else if (['zusammen', 'keep'].includes(k)) a.zusammen = true;
      else if (['neue-seite', 'neueseite', 'pb', 'umbruch'].includes(k)) a.seite = true;
      else if (m && k === 'nr') a.nr = m[2];
      else if (m && ['klasse', 'class'].includes(k)) a.klasse = m[2];
      else if (m && ['stil', 'style'].includes(k)) a.stil = m[2];
      else (a.rest = a.rest || []).push(x);
    });
    return a;
  }
  function attrText(a) {
    a = a || {};
    return [a.spalten && '2spaltig', a.zusammen && 'zusammen', a.seite && 'neue-seite', a.nr && 'nr=' + a.nr,
      a.klasse && 'klasse=' + a.klasse, a.stil && 'stil=' + a.stil].concat(a.rest || []).filter(Boolean).join('|');
  }
  const hatAttr = a => !!attrText(a);

  /* ---------- Markdown → Blöcke ---------- */
  const HTML_START = /^<(div|table|svg|section|figure|style|aside|details|article|header|footer|p|ul|ol|img|hr|!--)\b/i;

  function lesen(md) {
    const z = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    const meta = {};
    let i = 0;
    if (z[0] === '---') {
      const j = z.indexOf('---', 1);
      if (j > 1 && z.slice(1, j).every(l => /^[\w-]+\s*:/.test(l) || !l.trim())) {
        z.slice(1, j).forEach(l => { const m = /^([\w-]+)\s*:\s*(.*)$/.exec(l); if (m) meta[m[1].toLowerCase()] = m[2].trim(); });
        i = j + 1;
      }
    }
    const bloecke = [];
    let puffer = [];
    const leeren = () => {
      while (puffer.length && !puffer[0].trim()) puffer.shift();
      while (puffer.length && !puffer[puffer.length - 1].trim()) puffer.pop();
      if (puffer.length) bloecke.push(Object.assign(leer('info'), {text: puffer.join('\n')}));
      puffer = [];
    };
    for (; i < z.length; i++) {
      const l = z[i];
      let m;
      if (/^\s*(```|~~~)/.test(l)) {                       // Codeblock bleibt im Text
        puffer.push(l);
        while (++i < z.length) { puffer.push(z[i]); if (/^\s*(```|~~~)/.test(z[i])) break; }
      } else if ((m = /^(#{1,3})\s+(.*?)\s*(?:\{([^{}]*)\})?\s*$/.exec(l))) {
        leeren();
        bloecke.push(Object.assign(leer(['titel', 'kap', 'h3'][m[1].length - 1]), {titel: m[2], attr: attrLesen(m[3])}));
      } else if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(l)) {
        leeren();
        bloecke.push(leer('seite'));
      } else if ((m = /^\s{0,3}>\s?\[!([^\]|]+)((?:\|[^\]]*)?)\]\s*(.*)$/.exec(l))) {
        leeren();
        const inhalt = [];
        while (i + 1 < z.length && /^\s{0,3}>/.test(z[i + 1])) inhalt.push(z[++i].replace(/^\s{0,3}> ?/, ''));
        while (inhalt.length && !inhalt[0].trim()) inhalt.shift();
        while (inhalt.length && !inhalt[inhalt.length - 1].trim()) inhalt.pop();
        const typ = ALIAS[norm(m[1])] || 'box';
        bloecke.push({typ, titel: m[3].trim(), text: inhalt.join('\n'), name: m[1].trim(), attr: attrLesen(m[2].slice(1))});
      } else if (HTML_START.test(l) && !(puffer.length && puffer[puffer.length - 1].trim())) {
        leeren();
        const roh = [l];
        while (i + 1 < z.length && z[i + 1].trim()) roh.push(z[++i]);
        bloecke.push(Object.assign(leer('html'), {text: roh.join('\n')}));
      } else puffer.push(l);
    }
    leeren();
    return {meta, bloecke};
  }

  /* ---------- Blöcke → Markdown ---------- */
  function schreiben(doc) {
    const teile = [];
    const m = doc.meta || {};
    const mz = ['fach', 'fuss', 'kopf', 'format', 'nummern', 'logo', 'skin'].filter(k => m[k]).map(k => k + ': ' + m[k]);
    if (mz.length) teile.push('---\n' + mz.join('\n') + '\n---');
    doc.bloecke.forEach(b => {
      const a = attrText(b.attr);
      if (b.typ === 'seite' && !a) teile.push('---');
      else if (['titel', 'kap', 'h3'].includes(b.typ)) teile.push(MD[b.typ] + ' ' + (b.titel || '').trim() + (a ? ' {' + a + '}' : ''));
      else if (b.typ === 'info' && !a && b.text.trim() && !/^\s*>|^\s*#|^\s{0,3}([-*_])(\s*\1){2,}\s*$/m.test(b.text) && !HTML_START.test(b.text.trim())) teile.push(b.text.trim());
      else if (b.typ === 'html' && !a && HTML_START.test(b.text.trim()) && !/\n\s*\n/.test(b.text.trim())) teile.push(b.text.trim());
      else {
        let name = b.typ === 'box' ? (b.name || 'KASTEN') : MD[b.typ];
        if (b.name && ALIAS[norm(b.name)] === b.typ) name = b.name;   // eigene Schreibweise (Auftrag, NOTE …) behalten
        const kopf = '> [!' + name + (a ? '|' + a : '') + ']' + (b.titel ? ' ' + b.titel.trim() : '');
        const inhalt = (b.text || '').trim();
        teile.push(kopf + (inhalt ? '\n' + inhalt.split('\n').map(x => x ? '> ' + x : '>').join('\n') : ''));
      }
    });
    return teile.join('\n\n') + '\n';
  }

  /* ---------- Markdown-Text → HTML ---------- */
  function luecke(inhalt, halt) {
    const t = inhalt.split('|');
    const w = t.length > 1 ? t.pop().trim() : '';
    const text = t.join('|').trim();
    return `<span class="a${text.length > 28 ? ' lang' : ''}"${w ? ` style="min-width:${esc(w)}"` : ''}>${inline(text, true, halt)}</span>`;
  }

  function inline(s, ohneLuecken, halt) {
    halt = halt || [];                                     // gemeinsam mit den Lücken, damit `Code` in einer Lücke erhalten bleibt
    const merk = h => '\u0001' + (halt.push(h) - 1) + '\u0002';
    s = s.replace(/`([^`]+)`/g, (x, c) => merk('<code>' + esc(c) + '</code>'));
    if (!ohneLuecken) s = s.replace(/\[\[seite\s+([^\]]+)\]\]/gi, (x, c) => merk(`<span class="sref" data-sel="${esc(c.trim())}">?</span>`));
    if (!ohneLuecken) s = s.replace(/\[\[((?:(?!\]\]).)+)\]\]/g, (x, c) => merk(luecke(c, halt)));
    s = s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, (x, a, b) => merk('<span class="frac"><span>') + a + merk('</span><span>') + b + merk('</span></span>'));
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (x, alt, src) => {
      const t = alt.split('|');
      const w = t.length > 1 ? t.pop().trim() : '';
      return merk(`<img src="${esc(src)}" alt="${esc(t.join('|'))}"${w ? ` style="width:${esc(w)}"` : ''}>`);
    });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (x, t, u) => merk(`<a href="${esc(u)}">`) + t + merk('</a>'));
    s = s.replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (x, a, b) => '<b>' + (a || b) + '</b>');
    s = s.replace(/\*([^*\s][^*]*)\*/g, '<i>$1</i>').replace(/(^|[^\w])_([^_\s][^_]*)_(?!\w)/g, '$1<i>$2</i>');
    s = s.replace(/==([^=]+)==/g, '<mark>$1</mark>');
    s = s.replace(/( {2,}|\\)\n/g, '<br>\n');
    return s.replace(/\u0001(\d+)\u0002/g, (x, n) => halt[n]);
  }

  function zellen(l) {
    const out = [];
    let cur = '', tief = 0;
    l = l.trim().replace(/^\|/, '').replace(/\|$/, '');
    for (let k = 0; k < l.length; k++) {
      const c = l[k];
      if (c === '\\' && l[k + 1] === '|') { cur += '|'; k++; continue; }
      if (c === '[' && l[k + 1] === '[') tief++;
      if (c === ']' && l[k + 1] === ']' && tief) tief--;
      if (c === '|' && !tief) { out.push(cur.trim()); cur = ''; } else cur += c;
    }
    out.push(cur.trim());
    return out;
  }

  const LISTE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
  const PLATZ = /^\s*\[\[(linien|karo)\s+(\d+(?:[.,]\d+)?)\]\]\s*$/i;

  /* Schreibplatz: Die Linien zeichnet erst das Skript im Blatt (flaechen in umbrechen), wenn Breite und Inhalt feststehen.
     Sie sind ein SVG-Pfad in mm (kein CSS-Verlauf), damit sie im PDF an genau der richtigen Stelle stehen. */
  function platz(art, n, inhalt) {
    n = parseFloat(String(n).replace(',', '.'));
    if (art.toLowerCase() === 'linien') return `<div class="ab" data-n="${n}" style="height:${n * 7.5}mm;--h:${n * 7.5}mm"><div class="at">${inhalt || ''}</div></div>`;
    const H = Math.max(1, Math.round(n)) * 5;
    return `<div class="karo" data-n="${H / 5}" style="height:${H}mm;--h:${H}mm"><div class="at">${inhalt || ''}</div></div>`;
  }

  function block(md) {
    const z = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    const teil = z.findIndex(l => l.trim() === '|||');
    if (teil >= 0) return `<div class="zwei"><div>${block(z.slice(0, teil).join('\n'))}</div><div>${block(z.slice(teil + 1).join('\n'))}</div></div>`;
    let out = '', i = 0;
    while (i < z.length) {
      const l = z[i];
      let m;
      if (!l.trim()) { i++; continue; }
      if ((m = /^(\s*)(```|~~~)\s*(.*)$/.exec(l))) {
        const code = [], ein = new RegExp('^ {0,' + m[1].length + '}');
        while (++i < z.length && !/^\s*(```|~~~)/.test(z[i])) code.push(z[i].replace(ein, ''));
        i++;
        const typ = typName(m[3]);
        out += typ ? aufgabentyp(typ, m[3].trim(), code) : `<pre class="code">${esc(code.join('\n'))}</pre>`;
      } else if ((m = PLATZ.exec(l))) {
        out += platz(m[1], m[2]); i++;
      } else if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) {
        out += m[1].length <= 3 ? `<h3 class="h3">${inline(m[2])}</h3>` : `<h4>${inline(m[2])}</h4>`; i++;
      } else if (/^\s*\|/.test(l) && i + 1 < z.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(z[i + 1])) {
        const kopf = zellen(l);
        i += 2;
        let rows = '';
        while (i < z.length && /^\s*\|/.test(z[i])) rows += '<tr>' + zellen(z[i++]).map(c => `<td>${inline(c)}</td>`).join('') + '</tr>';
        const th = kopf.some(Boolean) ? '<tr>' + kopf.map(c => `<th>${inline(c)}</th>`).join('') + '</tr>' : '';
        out += `<table class="t">${th}${rows}</table>`;
      } else if (LISTE.test(l)) {
        const zeilen = [];
        while (i < z.length && (LISTE.test(z[i]) || /^\s+\S/.test(z[i]) || (!z[i].trim() && i + 1 < z.length && (LISTE.test(z[i + 1]) || /^\s+\S/.test(z[i + 1]))))) zeilen.push(z[i++]);
        out += liste(zeilen);
      } else if (/^\s*>/.test(l)) {
        const q = [];
        while (i < z.length && /^\s*>/.test(z[i])) q.push(z[i++].replace(/^\s*> ?/, ''));
        out += `<blockquote>${block(q.join('\n'))}</blockquote>`;
      } else if (HTML_START.test(l.trim())) {
        const roh = [];
        while (i < z.length && z[i].trim()) roh.push(z[i++]);
        out += roh.join('\n');
      } else {
        const p = [];
        while (i < z.length && z[i].trim() && !LISTE.test(z[i]) && !/^(#{1,6})\s|^\s*(```|~~~|>)/.test(z[i]) && !PLATZ.test(z[i]) &&
          !(/^\s*\|/.test(z[i]) && p.length === 0)) p.push(z[i++]);
        if (!p.length) { out += inline(z[i++]); continue; }
        const t = p.join('\n');
        const bild = /^\s*!\[[^\]]*\]\([^)]+\)\s*$/.test(t);
        out += bild ? `<div class="fig">${inline(t.trim())}</div>` : `<p>${inline(t)}</p>`;
      }
    }
    return out;
  }

  function liste(zeilen) {
    const ein = zeilen.filter(l => LISTE.test(l)).map(l => LISTE.exec(l)[1].length);
    const basis = Math.min(...ein);
    const items = [];
    let geordnet = false;
    zeilen.forEach(l => {
      const m = LISTE.exec(l);
      if (m && m[1].length === basis) {
        geordnet = geordnet || /\d/.test(m[2]);
        items.push([m[3]]);
      } else if (items.length) items[items.length - 1].push(l.replace(new RegExp('^\\s{0,' + (basis + 4) + '}'), ''));
    });
    const tag = geordnet ? 'ol' : 'ul';
    return `<${tag}>` + items.map(it => `<li>${ohneP(block(it.join('\n')))}</li>`).join('') + `</${tag}>`;
  }

  const ohneP = h => { const m = /^<p>([\s\S]*?)<\/p>([\s\S]*)$/.exec(h); return m && !/<p>/.test(m[1]) ? m[1] + m[2] : h; };

  /* ---------- Aufgabentypen: ```ankreuzen … ``` (Papierfassung der Typen aus lib/aufgaben.js) ----------
     block() erkennt den Namen in der Infozeile; Optionen stehen dahinter (spalten=2 werte=ja/nein hinweis="…").
     Schülerfassung: Kreuze, Lösungsbuchstaben und Markierungen fehlen ganz im HTML; .at-Texte werden wie Lücken
     durch x ersetzt. Gemischt wird mit festem Startwert aus dem Blockinhalt, Schüler- und Lösungsblatt passen also. */
  const BLAU = '#1565c0';
  let lauf = {modus: 'l', a5: false};                      // setzt rendern() vor dem Umwandeln
  const mitLsg = () => lauf.modus !== 's';

  class TypFehler extends Error { constructor(t, zeile) { super(t); this.zeile = zeile; } }
  const fehler = (t, zeile) => { throw new TypFehler(t, zeile); };

  function zufall(s) {                                     // mulberry32 mit FNV-Hash des Blockinhalts als Startwert
    let a = 2166136261;
    for (let k = 0; k < s.length; k++) a = Math.imul(a ^ s.charCodeAt(k), 16777619);
    return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function gemischt(arr, rnd) { const a = arr.slice(); for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; }
  // gemischt, aber nie in der Ausgangsreihenfolge (sonst stünde die Lösung schon da)
  function vertauscht(arr, rnd) {
    if (arr.length < 2) return arr.slice();
    for (let v = 0; v < 40; v++) { const m = gemischt(arr, rnd); if (m.some((x, k) => x !== arr[k])) return m; }
    return arr.slice(1).concat(arr[0]);
  }

  function optionenLesen(s, erlaubt) {
    const o = {}, re = /([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S*)))?/g;
    let m;
    while ((m = re.exec(s || ''))) {
      const k = norm(m[1]).toLowerCase();
      if (!erlaubt.includes(k)) fehler(`Unbekannte Option „${m[1]}“. Möglich: ${erlaubt.join(', ')}.`);
      const v = [m[2], m[3], m[4]].find(x => x != null);
      o[k] = v == null || v === '' ? true : v.trim();
    }
    return o;
  }
  const istNein = v => typeof v === 'string' && /^(nein|aus|false|0)$/i.test(v);
  function ganz(v, name, min, max, std) {
    if (v == null) return std;
    const n = Number(String(v).replace(',', '.'));
    if (v === true || !Number.isInteger(n) || n < min || n > max) fehler(`${name}= braucht eine ganze Zahl von ${min} bis ${max}.`);
    return n;
  }
  const liste_ = v => typeof v === 'string' ? v.split(v.includes(';') ? ';' : ',').map(x => x.trim()).filter(Boolean) : [];
  // trennt an „|“ (nicht \| und nicht in [[…]])
  function teilen(l) {
    const out = [];
    let cur = '', tief = 0;
    for (let k = 0; k < l.length; k++) {
      const c = l[k];
      if (c === '\\' && l[k + 1] === '|') { cur += '|'; k++; continue; }
      if (c === '[' && l[k + 1] === '[') tief++;
      if (c === ']' && l[k + 1] === ']' && tief) tief--;
      if (c === '|' && !tief) { out.push(cur.trim()); cur = ''; } else cur += c;
    }
    out.push(cur.trim());
    return out;
  }
  const zeilenMit = z => z.map((t, k) => ({t: t.trim(), k})).filter(x => x.t);
  const klar = s => String(s).replace(/\*\*|__|`|\\/g, '').trim();          // für Wortspeicher und Längen
  const lueckenBreite = w => Math.min(75, Math.max(18, Math.round(klar(w).length * 2.6 + 8))) + 'mm';

  // Ankreuzkästchen (SVG in mm, Kreuz nur in der Lösung) und Kästchen für einen Buchstaben bzw. eine Zahl
  const kreuz = an => `<svg class="kx" viewBox="0 0 4 4" aria-hidden="true"><rect x=".25" y=".25" width="3.5" height="3.5" fill="#fff" stroke="#000" stroke-width=".3"/>` +
    (an && mitLsg() ? `<path class="nur-lsg" d="M.95 .95L3.05 3.05M3.05 .95L.95 3.05" fill="none" stroke="${BLAU}" stroke-width=".5" stroke-linecap="round"/>` : '') + '</svg>';
  const feld = t => `<span class="kb">${mitLsg() ? `<span class="at">${esc(t)}</span>` : ''}</span>`;
  const speicher = (woerter, kl) => `<div class="ws${kl ? ' ' + kl : ''}">${woerter.map(w => `<span>${w}</span>`).join('')}</div>`;
  const WAHR = /^[xX✓✔rRwWjJ]$/, FALSCH = /^[-fFnN✗]?$/;
  function ankreuzZeile(t, k) {
    const m = /^(?:[-*+]\s+)?\[\s*([^\]\s]?)\s*\]\s*(.*)$/.exec(t);
    if (!m || !(WAHR.test(m[1]) || FALSCH.test(m[1]))) fehler('Jede Zeile beginnt mit [x] (richtig) oder [ ] (falsch).', k);
    if (!m[2].trim()) fehler('Nach dem Kästchen fehlt der Text.', k);
    return {an: WAHR.test(m[1]), t: m[2].trim()};
  }

  const AT = {
    ankreuzen: {
      opt: ['spalten', 'mischen'],
      bau(o, z, rnd) {
        let items = zeilenMit(z).map(x => ankreuzZeile(x.t, x.k));
        if (!items.length) fehler('Keine Antwort. Schreibweise: [x] richtige Antwort, [ ] falsche Antwort (je Zeile).');
        if (!items.some(x => x.an)) fehler('Keine Antwort ist mit [x] als richtig markiert.');
        if (o.mischen && !istNein(o.mischen)) items = vertauscht(items, rnd);
        const sp = ganz(o.spalten, 'spalten', 1, 4, 1);
        o.autoHinweis = items.filter(x => x.an).length > 1 ? 'Es können mehrere Antworten richtig sein.' : 'Kreuze die richtige Antwort an.';
        return `<div class="ankr" style="--sp:${sp}">${items.map(x => `<div>${kreuz(x.an)}${inline(x.t)}</div>`).join('')}</div>`;
      }
    },
    richtigfalsch: {
      opt: ['werte', 'verbessern', 'mischen'],
      bau(o, z, rnd) {
        const w = typeof o.werte === 'string' ? o.werte.split(/\s*[/|,]\s*/) : ['richtig', 'falsch'];
        if (w.length !== 2 || !w[0] || !w[1]) fehler('werte= braucht zwei Wörter, z. B. werte=ja/nein.');
        const verb = o.verbessern && !istNein(o.verbessern);
        let items = zeilenMit(z).map(x => {
          const [aus, ber] = x.t.split(/\s*=>\s*/, 2);
          const it = Object.assign(ankreuzZeile(aus, x.k), {ber: (ber || '').trim(), k: x.k});
          if (it.an && it.ber) fehler('Eine richtige Aussage braucht keine Berichtigung (=> …).', x.k);
          if (verb && !it.an && !it.ber) fehler('Mit „verbessern“ braucht jede falsche Aussage eine Berichtigung: [ ] Aussage => Berichtigung', x.k);
          return it;
        });
        if (!items.length) fehler('Keine Aussage. Schreibweise: [x] richtige Aussage, [ ] falsche Aussage (je Zeile).');
        if (o.mischen && !istNein(o.mischen)) items = vertauscht(items, rnd);
        let h = `<table class="t rf"><tr>${verb ? '<th class="rf-nr">Nr.</th>' : ''}<th>Aussage</th><th class="rf-w">${inline(w[0])}</th><th class="rf-w">${inline(w[1])}</th></tr>` +
          items.map((x, k) => `<tr>${verb ? `<td class="rf-nr">${k + 1}</td>` : ''}<td>${inline(x.t)}</td><td class="rf-k">${kreuz(x.an)}</td><td class="rf-k">${kreuz(!x.an)}</td></tr>`).join('') + '</table>';
        if (verb) {
          const n = o.verbessern === true ? Math.max(2, Math.ceil(items.length / 2)) : ganz(o.verbessern, 'verbessern', 1, 30);
          const lsg = mitLsg() ? items.map((x, k) => x.ber ? `${k + 1}: ${inline(x.ber)}` : '').filter(Boolean).join('<br>') : '';
          h += `<div class="rf-b">Berichtige die falschen Aussagen (Nummer davor schreiben):</div>` + platz('linien', n, lsg);
        }
        return h;
      }
    },
    verbessern: {
      opt: ['mono', 'linien', 'anzahl'],
      bau(o, z) {
        const st = [];
        const text = z.join('\n').replace(/\{([^{}|\n]*)\|([^{}\n]*)\}/g, (x, f, r) => '\u0005' + (st.push([f.trim(), r.trim()]) - 1) + '\u0006');
        if (!st.length) fehler('Kein Fehler markiert. Schreibweise: {falsch|richtig}, zum Streichen {zu viel|}, Fehlendes {|ergänzen}.');
        if (st.some(([f, r]) => !f && !r)) fehler('{|} ist leer: links steht der Fehler, rechts die Verbesserung.');
        const mono = !!o.mono, txt = s => mono ? esc(s) : inline(s, true);
        const stelle = ([f, r]) => {
          if (!mitLsg()) return txt(f);
          const k = r ? `<span class="vb-k at">${txt(r)}</span>` : '';
          if (!f) return `<span class="vb vb-ein"><svg class="nur-lsg vb-m" viewBox="0 0 2.4 2" aria-hidden="true"><path d="M.2 1.9L1.2 .2L2.2 1.9" fill="none" stroke="${BLAU}" stroke-width=".35"/></svg>${k}</span>`;
          return `<span class="vb">${txt(f)}${k}</span>`;
        };
        const ein = s => s.replace(/\u0005(\d+)\u0006/g, (x, n) => stelle(st[+n]));
        let h = mono ? `<div class="vb-text mono">${ein(esc(text.replace(/^\n+|\n+$/g, '')))}</div>`
          : `<div class="vb-text">${text.split(/\n\s*\n/).filter(p => p.trim()).map(p => `<p>${ein(inline(p.trim().replace(/\s*\n\s*/g, ' '), true))}</p>`).join('')}</div>`;
        if (o.anzahl && !istNein(o.anzahl)) h = `<div class="typhw">Im Text ${st.length === 1 ? 'ist 1 Fehler' : `sind ${st.length} Fehler`} versteckt.</div>` + h;
        if (o.linien) {
          const n = ganz(o.linien, 'linien', 1, 30);
          h += platz('linien', n, mitLsg() ? st.map(([f, r]) => `${f ? txt(f) : '…'} → ${r ? txt(r) : '(streichen)'}`).join('; ') : '');
        }
        return h;
      }
    },
    zuordnen: {
      opt: ['mischen'],
      bau(o, z, rnd) {
        const links = [], rechts = [];
        zeilenMit(z).forEach(x => {
          const t = teilen(x.t);
          if (t.length !== 2) fehler('Schreibweise: links | rechts (Ablenker nur rechts: | Text).', x.k);
          if (!t[1]) fehler('Rechts fehlt der passende Text.', x.k);
          const r = rechts.push(t[1]) - 1;
          if (t[0]) links.push({t: t[0], r});
        });
        if (!links.length) fehler('Keine Paare. Schreibweise: Begriff | Erklärung (je Zeile).');
        if (rechts.length > 26) fehler('Höchstens 26 Einträge rechts (Buchstaben A bis Z).');
        const ord = vertauscht(rechts.map((x, k) => k), rnd), buch = {};
        ord.forEach((r, k) => { buch[r] = String.fromCharCode(65 + k); });
        const linksOrd = o.mischen && !istNein(o.mischen) ? vertauscht(links, rnd) : links;
        let h = '';
        for (let k = 0; k < Math.max(linksOrd.length, ord.length); k++) {
          const l = linksOrd[k], r = ord[k];
          h += l ? `<div class="zo-l"><b>${k + 1}</b><span>${inline(l.t)}</span>${feld(buch[l.r])}</div>` : '<div></div>';
          h += r != null ? `<div class="zo-r"><b>${buch[r]}</b><span>${inline(rechts[r])}</span></div>` : '<div></div>';
        }
        return `<div class="zo">${h}</div>`;
      }
    },
    sortieren: {
      opt: ['speicher', 'zeilen'],
      bau(o, z, rnd) {
        const kat = zeilenMit(z).map(x => {
          const m = /^([^:]+):(.*)$/.exec(x.t);
          if (!m) fehler('Schreibweise: Kategorie: Begriff, Begriff, … (Trennzeichen ; wenn ein Begriff ein Komma enthält).', x.k);
          return {n: m[1].trim(), w: liste_(m[2])};
        });
        if (kat.length < 2) fehler('Mindestens zwei Kategorien, je eine Zeile „Kategorie: Begriff, Begriff“.');
        if (kat.length > 6) fehler('Höchstens 6 Kategorien (Spalten).');
        const max = Math.max(...kat.map(x => x.w.length));
        if (!max) fehler('Keine Begriffe nach den Kategorien.');
        const n = ganz(o.zeilen, 'zeilen', max, 30, max);
        let h = istNein(o.speicher) ? '' : speicher(gemischt([].concat(...kat.map(x => x.w)), rnd).map(w => inline(w, true)));
        h += `<table class="t so"><tr>${kat.map(x => `<th>${inline(x.n)}</th>`).join('')}</tr>`;
        for (let k = 0; k < n; k++) h += '<tr>' + kat.map(x => `<td>${x.w[k] ? `<span class="at">${inline(x.w[k], true)}</span>` : ''}</td>`).join('') + '</tr>';
        return h + '</table>';
      }
    },
    reihenfolge: {
      opt: ['spalten'],
      bau(o, z, rnd) {
        const s = zeilenMit(z).map(x => x.t.replace(/^\d+[.)]\s+/, ''));
        if (s.length < 2) fehler('Mindestens zwei Schritte, je Zeile einer, in der richtigen Reihenfolge.');
        const ord = vertauscht(s.map((x, k) => k), rnd), sp = ganz(o.spalten, 'spalten', 1, 3, 1);
        return `<div class="rh" style="--sp:${sp}">${ord.map(k => `<div>${feld(k + 1)}<span>${inline(s[k])}</span></div>`).join('')}</div>`;
      }
    },
    lueckentext: {
      opt: ['extra', 'speicher'],
      bau(o, z, rnd) {
        const woerter = [];
        const text = z.join('\n').replace(/\[\[((?:(?!\]\]).)+)\]\]/g, (x, c) => {
          if (/^(linien|karo|seite)\s/i.test(c.trim())) return x;
          const t = c.split('|'), w = t.length > 1 ? t.pop().trim() : '', wort = t.join('|').trim();
          woerter.push(wort);
          return `[[${wort}|${w || lueckenBreite(wort)}]]`;
        });
        if (!woerter.length) fehler('Keine Lücke. Lösungswörter stehen in [[…]].');
        const wo = istNein(o.speicher) ? '' : o.speicher === 'unten' ? 'unten' : 'oben';
        if (o.speicher && o.speicher !== true && !wo && !['oben', 'unten'].includes(o.speicher)) fehler('speicher= oben, unten oder nein.');
        const ws = wo ? speicher(gemischt(woerter.concat(liste_(o.extra)), rnd).map(w => inline(w, true))) : '';
        return (wo === 'oben' ? ws : '') + `<div class="lt-text">${block(text)}</div>` + (wo === 'unten' ? ws : '');
      }
    },
    markieren: {
      opt: ['mono'],
      bau(o, z) {
        const st = [];
        const text = z.join('\n').replace(/\[\[((?:(?!\]\]).)+)\]\]/g, (x, c) => {
          const m = /^(.*?)\s*\|\s*([123])\s*$/.exec(c);
          return '\u0005' + (st.push(m ? [m[1], m[2]] : [c, '1']) - 1) + '\u0006';
        });
        if (!st.length) fehler('Nichts zum Markieren. Gesuchte Stellen stehen in [[…]], zweite Art [[…|2]], dritte [[…|3]].');
        const mono = !!o.mono, txt = s => mono ? esc(s) : inline(s, true);
        const ein = s => s.replace(/\u0005(\d+)\u0006/g, (x, n) => mitLsg() ? `<span class="mrk mrk${st[n][1]}">${txt(st[n][0])}</span>` : txt(st[n][0]));
        return mono ? `<div class="mrk-text mono">${ein(esc(text.replace(/^\n+|\n+$/g, '')))}</div>`
          : `<div class="mrk-text">${text.split(/\n\s*\n/).filter(p => p.trim()).map(p => `<p>${ein(inline(p.trim().replace(/\s*\n\s*/g, ' '), true))}</p>`).join('')}</div>`;
      }
    },
    kreuzwort: {
      opt: ['loesungswort', 'breite', 'laenge'],
      bau(o, z, rnd) {
        const woerter = zeilenMit(z).map(x => {
          const t = teilen(x.t);
          if (t.length !== 2 || !t[0] || !t[1]) fehler('Schreibweise: Wort | Hinweis (je Zeile).', x.k);
          const w = buchstaben(t[0]);
          if (w.length < 2) fehler(`„${t[0]}“ ist zu kurz (mindestens zwei Buchstaben).`, x.k);
          return {w, t: t[1], roh: t[0], k: x.k};
        });
        if (woerter.length < 2) fehler('Mindestens zwei Wörter, je Zeile „Wort | Hinweis“.');
        woerter.forEach((x, j) => { const d = woerter.findIndex(y => y.w.join('') === x.w.join('')); if (d < j) fehler(`„${x.roh}“ kommt doppelt vor.`, x.k); });
        const C = lauf.a5 ? 6 : 7, maxB = ganz(o.breite, 'breite', 5, 40, lauf.a5 ? 20 : 24);
        const L = kwLegen(woerter, maxB, 40, rnd);
        if (L.fehlt.length) fehler(`${L.fehlt.map(x => '„' + x.roh + '“').join(', ')} ${L.fehlt.length === 1 ? 'lässt' : 'lassen'} sich nicht einbauen. ` +
          `Jedes Wort braucht einen gemeinsamen Buchstaben mit einem anderen Wort; sonst ein Wort ergänzen, das es kreuzt${o.breite ? '' : ', oder breite= erhöhen'}.`);
        const lw = typeof o.loesungswort === 'string' ? buchstaben(o.loesungswort) : [];
        if (o.loesungswort && !lw.length) fehler('loesungswort= braucht ein Wort.');
        const markiert = {};
        lw.forEach((b, n) => {
          const frei = Object.keys(L.zellen).filter(k => L.zellen[k].b === b && !markiert[k]);
          if (!frei.length) fehler(`Der Buchstabe ${b} des Lösungsworts kommt im Rätsel nicht ${lw.slice(0, n).includes(b) ? 'oft genug ' : ''}vor.`);
          // möglichst aus einem Wort, das noch keinen Lösungsbuchstaben hat, sonst irgendeins
          const benutzt = new Set(Object.keys(markiert).flatMap(k => [L.zellen[k].q, L.zellen[k].s]).filter(j => j != null));
          const gut = frei.filter(k => ![L.zellen[k].q, L.zellen[k].s].some(j => j != null && benutzt.has(j)));
          const aus = gut.length ? gut : frei;
          markiert[aus[Math.floor(rnd() * aus.length)]] = n + 1;
        });
        const P = .3, W = L.spalten * C, H = L.zeilen * C;
        let fl = '', tx = '';
        Object.keys(L.zellen).forEach(k => {
          const [r, c] = k.split(',').map(Number), x = c * C, y = r * C, e = L.zellen[k];
          if (markiert[k]) fl += `<rect x="${x}" y="${y}" width="${C}" height="${C}" fill="#e2e2e2"/>`;
          if (e.nr) tx += `<text x="${x + .45}" y="${y + 2.05}" font-size="2.1">${e.nr}</text>`;
          if (markiert[k]) tx += `<text x="${x + C - .45}" y="${y + C - .5}" font-size="1.9" text-anchor="end">${markiert[k]}</text>`;
          if (mitLsg()) tx += `<text class="lsg" x="${x + C / 2}" y="${y + C / 2 + 1.55}" font-size="4.4" text-anchor="middle">${e.b}</text>`;
        });
        const svg = (w, h, innen) => `<svg viewBox="${-P} ${-P} ${w + 2 * P} ${h + 2 * P}" style="width:${w + 2 * P}mm" font-family="Arial,Helvetica,sans-serif" aria-hidden="true">${innen}</svg>`;
        const gitter = svg(W, H, fl + gitterPfad(Object.keys(L.zellen).map(k => k.split(',').map(Number)), C) + tx);
        const liste = quer => L.eintraege.filter(e => e.quer === quer).map(e => `<div class="kw-e"><b>${e.nr}</b><span>${inline(e.t)}${o.laenge && !istNein(o.laenge) ? ` <small>(${e.w.length})</small>` : ''}</span></div>`).join('');
        const hw = [[true, 'waagrecht'], [false, 'senkrecht']].map(([q, t]) => liste(q) ? `<div><div class="kw-ht">${t}</div>${liste(q)}</div>` : '').join('');
        let lwz = '';
        if (lw.length) {
          let lt = '';
          lw.forEach((b, n) => {
            const x = n * C;
            lt += `<text x="${x + C - .45}" y="${C - .5}" font-size="1.9" text-anchor="end">${n + 1}</text>` + (mitLsg() ? `<text class="lsg" x="${x + C / 2}" y="${C / 2 + 1.55}" font-size="4.4" text-anchor="middle">${b}</text>` : '');
          });
          lwz = `<div class="kw-lw"><b>Lösungswort:</b>${svg(lw.length * C, C, `<rect width="${lw.length * C}" height="${C}" fill="#e2e2e2"/>${gitterPfad(lw.map((b, n) => [0, n]), C)}${lt}`)}</div>`;
        }
        return `<div class="kw">${gitter}<div class="kw-h">${hw}</div></div>${lwz}`;
      }
    },
    suchsel: {
      opt: ['richtungen', 'groesse', 'liste'],
      bau(o, z, rnd) {
        const woerter = zeilenMit(z).map(x => {
          const w = buchstaben(x.t);
          if (w.length < 2) fehler(`„${x.t}“ ist zu kurz (mindestens zwei Buchstaben).`, x.k);
          return {w, t: x.t};
        });
        if (!woerter.length) fehler('Keine Wörter. Je Zeile ein Wort, das im Gitter versteckt wird.');
        const R = {waagrecht: [[0, 1]], senkrecht: [[1, 0]], diagonal: [[1, 1], [-1, 1]]};
        const gew = typeof o.richtungen === 'string' ? o.richtungen.split(/[\s,;/]+/).map(x => norm(x).toLowerCase()).filter(Boolean) : ['waagrecht', 'senkrecht'];
        let dirs = [];
        gew.forEach(g => {
          if (g === 'alle') dirs.push(...R.waagrecht, ...R.senkrecht, ...R.diagonal, ...[].concat(R.waagrecht, R.senkrecht, R.diagonal).map(([a, b]) => [-a, -b]));
          else if (R[g]) dirs.push(...R[g]);
          else if (g !== 'rueckwaerts') fehler(`Richtung „${g}“ gibt es nicht. Möglich: waagrecht, senkrecht, diagonal, rueckwaerts, alle.`);
        });
        if (!dirs.length) fehler('richtungen= braucht mindestens waagrecht, senkrecht oder diagonal.');
        if (gew.includes('rueckwaerts')) dirs = dirs.concat(dirs.map(([a, b]) => [-a, -b]));
        const maxB = lauf.a5 ? 20 : 26;
        let B, H, fest = false;
        if (o.groesse) {
          const m = /^(\d+)(?:\s*[x×*]\s*(\d+))?$/.exec(String(o.groesse));
          if (!m) fehler('groesse= z. B. 12 oder 14x10 (Spalten x Zeilen).');
          B = +m[1]; H = +(m[2] || m[1]); fest = true;
          if (B < 4 || H < 4 || B > maxB || H > 30) fehler(`groesse= höchstens ${maxB} Spalten und 30 Zeilen, mindestens 4.`);
        } else {
          const lang = Math.max(...woerter.map(x => x.w.length)), summe = woerter.reduce((s, x) => s + x.w.length, 0);
          B = H = Math.max(lang, 8, Math.ceil(Math.sqrt(summe * 1.9)));
          if (B > maxB) { H = Math.ceil(summe * 1.9 / maxB); B = maxB; }
        }
        if (woerter.some(x => x.w.length > Math.max(B, H))) fehler(`Ein Wort ist länger als das Gitter (${B} × ${H}).`);
        let G = null, lage = null;
        for (let v = 0; v < 12 && !G; v++) {
          for (let n = 0; n < 25 && !G; n++) {
            const g = {}, la = [];
            const ok = woerter.slice().sort((a, b) => b.w.length - a.w.length).every(x => {
              const moegl = [];
              dirs.forEach(([dr, dc]) => {
                for (let r = 0; r < H; r++) for (let c = 0; c < B; c++) {
                  const r1 = r + dr * (x.w.length - 1), c1 = c + dc * (x.w.length - 1);
                  if (r1 < 0 || r1 >= H || c1 < 0 || c1 >= B) continue;
                  let gleich = 0, passt = true;
                  for (let k = 0; k < x.w.length && passt; k++) { const b = g[(r + dr * k) + ',' + (c + dc * k)]; if (b) { if (b === x.w[k]) gleich++; else passt = false; } }
                  if (passt && gleich < x.w.length) moegl.push([r, c, dr, dc, gleich]);
                }
              });
              if (!moegl.length) return false;
              const ri = [...new Set(moegl.map(q => q[2] + ',' + q[3]))], wahl = ri[Math.floor(rnd() * ri.length)];
              const auswahl = moegl.filter(q => q[2] + ',' + q[3] === wahl), p = auswahl[Math.floor(rnd() * auswahl.length)];
              for (let k = 0; k < x.w.length; k++) g[(p[0] + p[2] * k) + ',' + (p[1] + p[3] * k)] = x.w[k];
              la.push({w: x, r: p[0], c: p[1], dr: p[2], dc: p[3]});
              return true;
            });
            if (ok) { G = g; lage = la; }
          }
          if (!G) { if (fest) break; if (B < maxB) B++; else H++; if (H > 30) break; }
        }
        if (!G) fehler(`Die Wörter passen nicht ins Gitter ${fest ? `(${B} × ${H}); groesse= erhöhen oder weniger Wörter` : '; weniger oder kürzere Wörter nehmen'}.`);
        const umlaut = woerter.some(x => x.w.some(b => /[ÄÖÜ]/.test(b)));
        const ABC = 'EEEEENNNNIIIISSSRRRAAATTTDDHHUULLCCGGMMOOBBWFKZPVJYXQ' + (umlaut ? 'ÄÖÜ' : '');
        const C = lauf.a5 ? 6 : 6.5, P = .3;
        let tx = '', ovale = '';
        for (let r = 0; r < H; r++) for (let c = 0; c < B; c++) {
          const b = G[r + ',' + c] || ABC[Math.floor(rnd() * ABC.length)];
          tx += `<text x="${c * C + C / 2}" y="${r * C + C / 2 + 1.45}" font-size="4.1" text-anchor="middle">${b}</text>`;
        }
        if (mitLsg()) lage.forEach(l => {
          const n = l.w.w.length - 1, x1 = l.c * C + C / 2, y1 = l.r * C + C / 2, x2 = (l.c + l.dc * n) * C + C / 2, y2 = (l.r + l.dr * n) * C + C / 2;
          const len = Math.hypot(x2 - x1, y2 - y1) + C * .8, w = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI, h = C * .74;
          ovale += `<rect class="nur-lsg" x="${-len / 2}" y="${-h / 2}" width="${len}" height="${h}" rx="${h / 2}" transform="translate(${(x1 + x2) / 2} ${(y1 + y2) / 2}) rotate(${Math.round(w)})" fill="none" stroke="${BLAU}" stroke-width=".45"/>`;
        });
        const W = B * C, Hm = H * C;
        const svg = `<svg viewBox="${-P} ${-P} ${W + 2 * P} ${Hm + 2 * P}" style="width:${W + 2 * P}mm" font-family="Arial,Helvetica,sans-serif" aria-hidden="true"><rect width="${W}" height="${Hm}" fill="none" stroke="#000" stroke-width=".4"/>${ovale}${tx}</svg>`;
        const wl = istNein(o.liste) ? '' : `<div class="ss-l">${woerter.map(x => x.t).sort((a, b) => a.localeCompare(b, 'de')).map(t => `<span>${inline(t, true)}</span>`).join('')}</div>`;
        return `<div class="ss">${svg}</div>${wl}`;
      }
    },
    karteikarten: {
      opt: ['spalten', 'leer'],
      teile: true,
      bau(o, z) {
        const k = zeilenMit(z).map(x => {
          const t = teilen(x.t);
          if (t.length !== 2 || !t[0] || !t[1]) fehler('Schreibweise: Vorderseite | Rückseite (je Zeile eine Karte).', x.k);
          return t;
        });
        if (!k.length) fehler('Keine Karte. Schreibweise: Vorderseite | Rückseite.');
        const sp = ganz(o.spalten, 'spalten', 1, 3, 2), leer = o.leer && !istNein(o.leer), out = [];
        for (let j = 0; j < k.length; j += sp)
          out.push(`<div class="kk-r" style="--sp:${sp}">` + k.slice(j, j + sp).map(([v, r]) =>
            `<div class="kk"><div class="kk-v">${inline(v)}</div><div class="kk-h">${leer ? `<span class="at">${inline(r, true)}</span>` : inline(r)}</div></div>`).join('') + '</div>');
        return out;
      }
    },
    beschriften: {
      opt: ['bild', 'breite', 'speicher', 'neben'],
      bau(o, z, rnd) {
        if (typeof o.bild !== 'string') fehler('bild= fehlt, z. B. ```beschriften bild=bilder/pc.svg');
        const p = zeilenMit(z).map(x => {
          const m = /^(\d+(?:[.,]\d+)?)\s*%?\s*[\s,;]\s*(\d+(?:[.,]\d+)?)\s*%?\s*\|\s*(.+)$/.exec(x.t);
          if (!m) fehler('Schreibweise: x y | Begriff (x und y in Prozent der Bildbreite bzw. -höhe, z. B. 30 45 | Monitor).', x.k);
          const [px, py] = [m[1], m[2]].map(v => +v.replace(',', '.'));
          if (px > 100 || py > 100) fehler('x und y sind Prozentwerte von 0 bis 100.', x.k);
          return {x: px, y: py, t: m[3].trim()};
        });
        if (!p.length) fehler('Keine Punkte. Schreibweise: x y | Begriff.');
        const br = typeof o.breite === 'string' ? o.breite : '60%';
        if (!/^\d+(?:[.,]\d+)?\s*(%|mm|cm)$/.test(br)) fehler('breite= in %, mm oder cm, z. B. breite=60%.');
        const neben = o.neben && !istNein(o.neben);
        const bild = `<div class="bsch-bild" style="width:${esc(br.replace(',', '.'))}"><img src="${esc(o.bild)}" alt="" style="width:100%;display:block">` +
          p.map((q, k) => `<span class="bsch-p" style="left:${q.x}%;top:${q.y}%">${k + 1}</span>`).join('') + '</div>';
        const ws = o.speicher && !istNein(o.speicher) ? speicher(gemischt(p.map(q => inline(q.t, true)), rnd)) : '';
        const ls = `<div class="bsch-l">${p.map((q, k) => `<div><b>${k + 1}</b>${luecke(q.t + '|20mm')}</div>`).join('')}</div>`;
        return ws + `<div class="bsch${neben ? ' neben' : ''}">${bild}${ls}</div>`;
      }
    },
    silbenraetsel: {
      opt: [],
      bau(o, z, rnd) {
        const w = zeilenMit(z).map(x => {
          const t = teilen(x.t);
          if (t.length !== 2 || !t[0] || !t[1]) fehler('Schreibweise: Sil-ben-wort | Hinweis (Silben mit - trennen).', x.k);
          const silben = t[0].replace(/\\-/g, '\u0007').split('-').map(s => s.replace(/\u0007/g, '-').trim());
          if (silben.some(s => !s)) fehler('Leere Silbe: zwei Bindestriche hintereinander oder am Rand.', x.k);
          if (silben.length < 2) fehler(`„${t[0]}“: Silben mit - trennen, z. B. Bi-lanz.`, x.k);
          return {silben, wort: silben.join(''), t: t[1]};
        });
        if (!w.length) fehler('Keine Wörter. Schreibweise: Bi-lanz | Gegenüberstellung von Vermögen und Kapital.');
        const alle = gemischt([].concat(...w.map(x => x.silben)), rnd).map(s => esc(s.toUpperCase()));
        return speicher(alle, 'silben') + `<div class="sr">${w.map((x, k) => `<b>${k + 1}</b><span>${inline(x.t)}</span>${luecke(x.wort + '|' + lueckenBreite(x.wort))}`).join('')}</div>`;
      }
    }
  };
  const AT_ALIAS = {
    ankreuzen: 'ankreuzen', mc: 'ankreuzen', multiplechoice: 'ankreuzen', auswahl: 'ankreuzen',
    richtigfalsch: 'richtigfalsch', wahrfalsch: 'richtigfalsch', janein: 'richtigfalsch', wahrheit: 'richtigfalsch',
    verbessern: 'verbessern', fehlertext: 'verbessern', fehlersuche: 'verbessern',
    zuordnen: 'zuordnen', zuordnung: 'zuordnen', sortieren: 'sortieren', einordnen: 'sortieren',
    reihenfolge: 'reihenfolge', lueckentext: 'lueckentext', luecken: 'lueckentext',
    kreuzwort: 'kreuzwort', kreuzwortraetsel: 'kreuzwort', suchsel: 'suchsel', wortsuche: 'suchsel', suchraetsel: 'suchsel',
    markieren: 'markieren', unterstreichen: 'markieren', karteikarten: 'karteikarten', lernkarten: 'karteikarten',
    beschriften: 'beschriften', silbenraetsel: 'silbenraetsel'
  };
  const typName = kopf => AT_ALIAS[norm((/^\S*/.exec(kopf) || [''])[0]).toLowerCase()] || null;

  function aufgabentyp(typ, kopf, zeilen) {
    const T = AT[typ], name = (/^\S*/.exec(kopf) || [''])[0];
    try {
      const o = optionenLesen(kopf.slice(name.length), T.opt.concat('hinweis'));
      const h = T.bau(o, zeilen, zufall(typ + '\n' + kopf + '\n' + zeilen.join('\n')));
      const hw = o.hinweis === true ? o.autoHinweis : o.hinweis;
      if (o.hinweis === true && !hw) fehler('hinweis= braucht einen Text, z. B. hinweis="Zwei Antworten sind richtig."');
      const vor = hw ? `<div class="typhw">${inline(hw)}</div>` : '';
      return Array.isArray(h) ? vor + h.map(x => x.replace(/^<div class="/, `<div class="atyp-t atyp-${typ} `)).join('') : `<div class="atyp atyp-${typ}">${vor}${h}</div>`;
    } catch (e) {
      if (!(e instanceof TypFehler)) throw e;
      const erste = (zeilen.find(l => l.trim()) || '').trim();
      return `<div class="typfehler" data-typ="${esc(name)}" data-zeile="${e.zeile != null ? e.zeile + 1 : ''}" data-erste="${esc(erste)}" data-meldung="${esc(e.message)}"><b>Fehler in \`\`\`${esc(name)}</b>` +
        `${e.zeile != null ? ` (Zeile ${e.zeile + 1} im Block: „${esc(zeilen[e.zeile].trim())}“)` : ''}: ${esc(e.message)}</div>`;
    }
  }

  // Rand aller Zellen als ein Pfad: jede Kante einmal, zusammenhängende Kanten als eine Linie (sauber im PDF)
  function gitterPfad(zellen, C) {
    const h = new Set(), v = new Set();
    let d = '';
    zellen.forEach(([r, c]) => { h.add(r + ',' + c); h.add((r + 1) + ',' + c); v.add(r + ',' + c); v.add(r + ',' + (c + 1)); });
    [[h, true], [v, false]].forEach(([menge, waag]) => {
      const g = {};
      menge.forEach(k => { const [r, c] = k.split(',').map(Number); (g[waag ? r : c] = g[waag ? r : c] || []).push(waag ? c : r); });
      Object.keys(g).forEach(lk => {
        const l = +lk, xs = g[lk].sort((x, y) => x - y);
        for (let j = 0; j < xs.length;) {
          let e = j;
          while (e + 1 < xs.length && xs[e + 1] === xs[e] + 1) e++;
          d += waag ? `M${xs[j] * C} ${l * C}H${(xs[e] + 1) * C}` : `M${l * C} ${xs[j] * C}V${(xs[e] + 1) * C}`;
          j = e + 1;
        }
      });
    });
    return `<path d="${d}" fill="none" stroke="#000" stroke-width=".3" stroke-linecap="square"/>`;
  }

  /* Buchstaben fürs Gitter: A–Z, Ä, Ö, Ü; ß → SS, Akzente weg, Leerzeichen, Ziffern und Striche entfallen */
  function buchstaben(w) {
    const out = [];
    for (const c of String(w).replace(/ẞ/g, 'SS').toUpperCase()) {
      if (/[A-ZÄÖÜ]/.test(c)) out.push(c);
      else { const b = c.normalize('NFD')[0]; if (/[A-Z]/.test(b)) out.push(b); }
    }
    return out;
  }

  /* Kreuzworträtsel: mehrere Versuche mit verschiedener Reihenfolge, der beste gewinnt
     (alle Wörter > viele Kreuzungen > kleine, eher breite Fläche). Gitter höchstens maxB Spalten und maxH Zeilen. */
  function kwLegen(woerter, maxB, maxH, rnd) {
    const versuch = (reihe, querStart) => {
      const G = new Map(), R = new Map(), nach = new Map(), liegt = [];
      let b = null, kreuzSumme = 0;
      const k = (r, c) => r + ',' + c;
      const passt = (w, r, c, quer) => {
        const dr = quer ? 0 : 1, dc = quer ? 1 : 0;
        if (G.has(k(r - dr, c - dc)) || G.has(k(r + dr * w.length, c + dc * w.length))) return -1;
        let kr = 0;
        for (let n = 0; n < w.length; n++) {
          const rr = r + dr * n, cc = c + dc * n, g = G.get(k(rr, cc));
          if (g) { if (g !== w[n] || R.get(k(rr, cc)).includes(quer ? 'q' : 's')) return -1; kr++; }
          else if (G.has(k(rr + dc, cc + dr)) || G.has(k(rr - dc, cc - dr))) return -1;
        }
        return kr === w.length ? -1 : kr;
      };
      const lege = (x, r, c, quer, kr) => {
        for (let n = 0; n < x.w.length; n++) {
          const key = k(r + (quer ? 0 : n), c + (quer ? n : 0));
          if (!G.has(key)) { G.set(key, x.w[n]); (nach.get(x.w[n]) || nach.set(x.w[n], []).get(x.w[n])).push([r + (quer ? 0 : n), c + (quer ? n : 0)]); }
          R.set(key, (R.get(key) || '') + (quer ? 'q' : 's'));
        }
        const r1 = r + (quer ? 0 : x.w.length - 1), c1 = c + (quer ? x.w.length - 1 : 0);
        b = b ? {r0: Math.min(b.r0, r), r1: Math.max(b.r1, r1), c0: Math.min(b.c0, c), c1: Math.max(b.c1, c1)} : {r0: r, r1, c0: c, c1};
        liegt.push({x, r, c, quer});
        kreuzSumme += kr;
      };
      let rest = reihe.slice();
      const erst = rest.shift(), n0 = erst.w.length;
      if (n0 > maxB && n0 > maxH) return null;
      lege(erst, 0, 0, n0 > maxH || (querStart && n0 <= maxB), 0);
      for (let weiter = true; weiter && rest.length;) {
        weiter = false;
        for (const x of rest.slice()) {
          let best = null;
          for (let n = 0; n < x.w.length; n++) for (const [r, c] of nach.get(x.w[n]) || []) for (const quer of [true, false]) {
            const pr = quer ? r : r - n, pc = quer ? c - n : c;
            const kr = passt(x.w, pr, pc, quer);
            if (kr < 1) continue;
            const r1 = pr + (quer ? 0 : x.w.length - 1), c1 = pc + (quer ? x.w.length - 1 : 0);
            const h = Math.max(b.r1, r1) - Math.min(b.r0, pr) + 1, br = Math.max(b.c1, c1) - Math.min(b.c0, pc) + 1;
            if (br > maxB || h > maxH) continue;
            const wert = kr * 400 - h * br - 3 * Math.abs(br - 1.4 * h) + rnd();
            if (!best || wert > best.wert) best = {wert, pr, pc, quer, kr};
          }
          if (best) { lege(x, best.pr, best.pc, best.quer, best.kr); rest = rest.filter(y => y !== x); weiter = true; }
        }
      }
      const h = b.r1 - b.r0 + 1, br = b.c1 - b.c0 + 1;
      return {liegt, b, fehlt: rest, wert: liegt.length * 1e7 + liegt.reduce((s, l) => s + l.x.w.length, 0) * 1e5 + kreuzSumme * 300 - h * br - 3 * Math.abs(br - 1.4 * h)};
    };
    let best = null;
    const lang = woerter.slice().sort((x, y) => y.w.length - x.w.length || woerter.indexOf(x) - woerter.indexOf(y));
    for (let v = 0; v < 48; v++) {
      const reihe = v === 0 ? lang : v < 16 ? [lang[v % lang.length]].concat(gemischt(lang.filter((x, j) => j !== v % lang.length), rnd)) : gemischt(lang, rnd);
      const e = versuch(reihe, v % 2 === 0);
      if (e && (!best || e.wert > best.wert)) best = e;
    }
    if (!best) return {fehlt: woerter.filter(x => x.w.length > Math.max(maxB, maxH)), zellen: {}, eintraege: []};
    const b = best.b, zellen = {};
    const eintraege = best.liegt.map(l => ({w: l.x.w, t: l.x.t, r: l.r - b.r0, c: l.c - b.c0, quer: l.quer})).sort((x, y) => x.r - y.r || x.c - y.c || (y.quer - x.quer));
    let nr = 0;
    eintraege.forEach((e, j) => {
      const vor = eintraege.slice(0, j).find(v => v.r === e.r && v.c === e.c);
      e.nr = vor ? vor.nr : ++nr;
      for (let n = 0; n < e.w.length; n++) {
        const key = (e.r + (e.quer ? 0 : n)) + ',' + (e.c + (e.quer ? n : 0)), zz = zellen[key] || (zellen[key] = {b: e.w[n]});
        zz[e.quer ? 'q' : 's'] = j; if (!n) zz.nr = e.nr;
      }
    });
    return {zeilen: b.r1 - b.r0 + 1, spalten: b.c1 - b.c0 + 1, zellen, eintraege, fehlt: best.fehlt.map(x => x)};
  }

  /* Vorlagen für die Webseite und die Dokumentation */
  const VORLAGEN = [
    {typ: 'ankreuzen', name: 'Ankreuzen', md: '```ankreuzen\n[x] richtige Antwort\n[ ] falsche Antwort\n[ ] falsche Antwort\n```'},
    {typ: 'richtigfalsch', name: 'Richtig/falsch', md: '```richtigfalsch verbessern\n[x] Eine richtige Aussage.\n[ ] Eine falsche Aussage. => So wäre sie richtig.\n```'},
    {typ: 'verbessern', name: 'Fehlertext verbessern', md: '```verbessern anzahl\nDie Bilanz hat {drei|zwei} Seiten. Links steht das {Kapital|Vermögen}.\n```'},
    {typ: 'zuordnen', name: 'Zuordnen', md: '```zuordnen\nBegriff 1 | Erklärung 1\nBegriff 2 | Erklärung 2\nBegriff 3 | Erklärung 3\n| Ablenker (nur rechts)\n```'},
    {typ: 'sortieren', name: 'Sortieren (Tabelle)', md: '```sortieren\nKategorie A: Begriff, Begriff\nKategorie B: Begriff, Begriff\n```'},
    {typ: 'reihenfolge', name: 'Reihenfolge', md: '```reihenfolge\nerster Schritt\nzweiter Schritt\ndritter Schritt\n```'},
    {typ: 'lueckentext', name: 'Lückentext mit Wortspeicher', md: '```lueckentext extra="Ablenker, Ablenker"\nEin Satz mit [[Lösungswort]] und noch einer [[Lücke]].\n```'},
    {typ: 'markieren', name: 'Markieren', md: '```markieren\nUnterstreiche im Text die [[gesuchten Stellen]], eine zweite Art mit [[Doppellinie|2]].\n```'},
    {typ: 'kreuzwort', name: 'Kreuzworträtsel', md: '```kreuzwort loesungswort=BANK\nBilanz | Gegenüberstellung von Vermögen und Kapital\nAktiva | linke Seite der Bilanz\nPassiva | rechte Seite der Bilanz\nKasse | Bargeld im Unternehmen\n```'},
    {typ: 'suchsel', name: 'Suchsel', md: '```suchsel richtungen=waagrecht,senkrecht,diagonal\nBilanz\nAktiva\nPassiva\nKasse\n```'},
    {typ: 'silbenraetsel', name: 'Silbenrätsel', md: '```silbenraetsel\nBi-lanz | Gegenüberstellung von Vermögen und Kapital\nKas-se | Bargeld im Unternehmen\n```'},
    {typ: 'karteikarten', name: 'Lernkarten (Faltkarten)', md: '```karteikarten\nVorderseite | Rückseite\nBegriff | Erklärung\n```'},
    {typ: 'beschriften', name: 'Bild beschriften', md: '```beschriften bild=bilder/bild.svg breite=60%\n30 40 | Begriff an diesem Punkt\n70 20 | zweiter Begriff\n```'}
  ];

  /* ---------- Aufgaben ---------- */
  function aufgaben(b, ctx, nrPrefix) {
    const z = b.text.split('\n');
    const vor = [], items = [];
    let cur = null, start = 1;
    z.forEach(l => {
      const m = /^(\d+)[.)]\s+(.*)$/.exec(l);
      if (m && !items.length) start = +m[1] || 1;
      if (m) items.push(cur = [m[2]]);
      else if (cur) cur.push(l.replace(/^\t/, '    '));
      else vor.push(l);
    });
    // Einrückung unter der Nummer: gemeinsame Einrückung (höchstens 4) weg, damit Code in ```-Blöcken seine Einrückung behält
    items.forEach(it => {
      const ein = Math.min(4, ...it.slice(1).filter(l => l.trim()).map(l => /^ */.exec(l)[0].length));
      for (let j = 1; j < it.length; j++) it[j] = it[j].replace(new RegExp('^ {0,' + ein + '}'), '');
    });
    let out = '';
    if (vor.join('').trim()) out += `<div class="avor" data-b="${ctx.i}">${block(vor.join('\n'))}</div>`;
    items.forEach((it, k) => {
      const nr = (nrPrefix ? nrPrefix + '.' : '') + (start + k);
      let li = it.findIndex(l => /^\s*L(ö|oe)sung\s*:/i.test(l));
      const auf = li >= 0 ? it.slice(0, li) : it.slice();
      const lsg = li >= 0 ? [it[li].replace(/^\s*L(ö|oe)sung\s*:\s*/i, '')].concat(it.slice(li + 1)).join('\n').trim() : '';
      let raum = null;
      for (let j = auf.length - 1; j >= 0; j--) {
        const m = PLATZ.exec(auf[j]) || /\[\[(linien|karo)\s+(\d+(?:[.,]\d+)?)\]\]/i.exec(auf[j]);
        if (m) { raum = m; auf[j] = auf[j].replace(m[0].trim(), ''); break; }
      }
      const lsgHtml = lsg && ctx.modus !== 's' ? ohneP(block(lsg)) : '';
      let extra = '';
      if (raum) extra = platz(raum[1], raum[2], lsgHtml);
      else if (lsgHtml) extra = `<div class="lt"><div class="at">${lsgHtml}</div></div>`;
      out += `<div class="task" data-b="${ctx.i}"><b class="tn">${nr}</b> ${ohneP(block(auf.join('\n')))}${extra}</div>`;
    });
    return out;
  }

  /* ---------- Blöcke → HTML ---------- */
  const LEGENDE = `<div class="legende">
<div><span class="mini mi">INFO</span> Lies den Text genau und markiere Fachbegriffe.</div>
<div><span class="mini ma">ALLTAGSBEZUG</span> Vergleich mit dem echten Leben – hilft beim Verstehen.</div>
<div><span class="mini mu">ÜBERBLICK</span> Ergänze die Lücken. Das ist dein Merkkasten zum Lernen.</div>
<div><span class="mini mk"><span class="ico">✎</span> AUFGABEN</span> Bearbeite sie selbstständig auf deinem Blockblatt.</div>
<div><span class="mini mc"><span class="ico">✔</span> L1</span> Hole dir das Lösungsblatt, vergleiche und korrigiere.</div></div>`;
  const HINWEIS = '<span class="ico">✎</span> Bearbeite alle Aufgaben auf einem <b>eigenen Blockblatt</b> (Aufgabennummer davor schreiben). <b>Ausnahme:</b> Lücken, Tabellen und Kästchen, die auf dem Blatt vorgegeben sind, füllst du direkt hier aus.';

  const istA5 = doc => /^\s*a5\s*$/i.test((doc.meta || {}).format || '');
  const mitLuecken = h => /class="(a|a lang|ab|karo|lsg)"/.test(h);

  function rendern(doc, modus) {
    const ctx = {modus, kap: 0, lsg: {}, kapTitel: {}};
    lauf = {modus, a5: istA5(doc)};
    const meta = doc.meta || {}, a5 = istA5(doc), ohneNr = (meta.nummern || '').toLowerCase() === 'nein';
    const kaps = [];
    let k = 0;
    doc.bloecke.forEach(b => { if (b.typ === 'kap') kaps.push([++k, b.titel]); });
    const titel = (doc.bloecke.find(b => b.typ === 'titel') || {}).titel || '';
    const teile = doc.bloecke.map((b, i) => {
      ctx.i = i;
      const a = b.attr || {};
      const inhalt = h => a.spalten && b.typ !== 'info' ? `<div class="cols">${h}</div>` : h;
      const nr = a.nr || ctx.kap || 1;
      const kl = base => [base, a.spalten && b.typ === 'info' && 'cols', a.zusammen && 'keep', a.seite && 'pb', a.klasse].filter(Boolean).join(' ');
      const st = a.stil ? ` style="${esc(a.stil)}"` : '';
      const box = (base, h) => `<div class="${kl(base)}" data-b="${i}"${st}>${h}</div>`;
      let h;
      switch (b.typ) {
        case 'titel':
          h = box('blattkopf', ((doc.meta || {}).kopf || '').toLowerCase() === 'nein' ? '' :
            a5 ? '<div class="kopf"><span>Name: ____________________</span><span>Klasse: _____</span><span>Datum: _________</span></div>' :
            '<div class="kopf"><span>Name: ______________________________</span><span>Klasse: ______</span><span>Datum: ______________</span></div>') +
            `<div class="titel" data-b="${i}"><div>${doc.meta && doc.meta.fach ? `<div class="tsub">${inline(doc.meta.fach)}</div>` : ''}<h1>${inline(b.titel || '')}</h1></div>${meta.logo ? `<img class="logo" src="${esc(meta.logo)}" alt="">` : ''}</div>`;
          if (h.startsWith('<div class="blattkopf" data-b="' + i + '"></div>')) h = h.replace(/^<div class="blattkopf"[^>]*><\/div>/, '');
          break;
        case 'kap':
          ctx.kap++;
          ctx.kapTitel[ctx.kap] = b.titel;
          h = `<h2 class="${kl('kap')}" data-b="${i}"${st}><span class="kn"${ohneNr ? ' hidden' : ''}>${ctx.kap}</span>${inline(b.titel || '')}</h2>`;
          break;
        case 'h3': h = `<h3 class="${kl('h3')}" data-b="${i}"${st}>${inline(b.titel || '')}</h3>`; break;
        case 'info': h = box('info', block(b.text)); break;
        case 'auftrag': h = box('szenario', `<div class="szt">${inline(b.titel || 'Dein Auftrag')}</div>${inhalt(block(b.text))}`); break;
        case 'alltag': case 'beispiel': case 'box': {
          const label = b.typ === 'alltag' ? 'ALLTAGSBEZUG' : b.typ === 'beispiel' ? 'BEISPIEL' : esc((b.name || 'Kasten').toUpperCase());
          h = box(b.typ === 'alltag' ? 'alltag' : b.typ === 'beispiel' ? 'alltag bsp' : 'alltag box', `<div class="allt"><span class="etk">${label}</span>${b.titel ? ' · ' + inline(b.titel) : ''}</div>${inhalt(block(b.text))}`);
          break;
        }
        case 'ueberblick': {
          const ih = inhalt(block(b.text));
          h = box('ueb', `<div class="uebt">${/^MERK/.test(norm(b.name || '')) ? 'MERKE' : 'ÜBERBLICK'}${b.titel ? ' · ' + inline(b.titel) : ''}${mitLuecken(ih) ? ' <span>– ergänze die Lücken</span>' : ''}</div>${ih}`);
          (ctx.lsg[nr] = ctx.lsg[nr] || []).push(h);
          break;
        }
        case 'aufgaben':
          h = box('aufgaben', `<div class="ak" data-b="${i}"><span class="ico">✎</span> ${b.titel ? inline(b.titel) : 'Aufgaben'}</div>` + inhalt(aufgaben(b, ctx, a.nr || (ctx.kap && kaps.length > 1 && !ohneNr ? ctx.kap : ''))));
          (ctx.lsg[nr] = ctx.lsg[nr] || []).push(h);
          break;
        case 'material': h = box('mat', `<div class="matt">Material${b.titel ? ': ' + inline(b.titel) : ''}</div>${inhalt(block(b.text))}`); break;
        case 'formel': h = `<div class="${kl('formelz')}" data-b="${i}"${st}><div class="formel">${ohneP(block(b.text))}</div></div>`; break;
        case 'hinweis': h = box('block', b.text.trim() ? ohneP(block(b.text)) : HINWEIS); break;
        case 'check':
          h = box('check', `<span class="cl"><span class="ico">✔</span> L${esc(nr)}</span> Vergleiche jetzt deine Lösungen mit dem <b>Lösungsblatt L${esc(nr)}</b>. Korrigiere mit einer anderen Farbe. ${ohneP(block(b.text))}`);
          break;
        case 'plan':
          h = box('planz', '<table class="plan"><tr><th>Nr.</th><th>Thema</th><th>Seite</th><th>Lösungsblatt</th><th>erledigt</th></tr>' +
            kaps.map(([n, t]) => `<tr><td>${n}</td><td>${inline(t || '')}</td><td>?</td><td>L${n}</td><td class="cb">☐</td></tr>`).join('') + '</table>');
          break;
        case 'legende': h = box('legendez', LEGENDE); break;
        case 'html': h = box('roh', b.text); break;
        case 'seite': h = `<div class="pb umbruch" data-b="${i}"></div>`; break;
        default: h = '';
      }
      return h;
    });
    return {html: teile.join('\n'), lsg: ctx.lsg, kapTitel: ctx.kapTitel, titel};
  }

  /* ---------- läuft im Blatt: Tabellenzeilen mit Schreiblinien + Seitenumbruch (aus paginate.py) ---------- */
  function umbrechen(fuss) {
    let mm = 96 / 25.4;                                    // px je mm, wird auf der ersten Seite gemessen (Zoom in der Vorschau)
    const r2 = x => Math.round(x * 100) / 100;
    /* Schreiblinien als SVG in mm: Linien (7,5 mm, Linie 1,5 mm über dem Zeilenende), Kästchen (5 mm, ganze Kästchen
       mit Rand ringsum), Schreibzeilen in Tabellenzellen (6 mm, die letzte Linie ist der Zellrand). In der Lösung
       wächst die Fläche um ganze Zeilen, auf Lösungsblättern gibt es keine Linien. */
    const LIN = {P: 7.5, O: 1.5, farbe: '#7a7a7a', dicke: 0.26}, KARO = {P: 5, farbe: '#9a9a9a', dicke: 0.18}, ZL = {P: 6};
    // Skins dürfen Farbe und Stärke ändern (CSS-Variablen am body, Stärke in mm), nie die Abstände.
    // Lücken (.a) sind CSS-Rahmen mit denselben Variablen. Chromium rundet Rahmen auf ganze px (0,26 mm = 1 px),
    // deshalb --linie-dicke nur auf Vielfache von .26 setzen, sonst sehen Lücke und ganze Zeile verschieden aus.
    const cv = (k, d) => (getComputedStyle(document.body).getPropertyValue(k) || '').trim() || d;
    LIN.farbe = cv('--linie', LIN.farbe); LIN.dicke = +cv('--linie-dicke', LIN.dicke) || LIN.dicke;
    KARO.farbe = cv('--karo', KARO.farbe); KARO.dicke = +cv('--karo-dicke', KARO.dicke) || KARO.dicke;
    ZL.farbe = cv('--zeile', LIN.farbe); ZL.dicke = +cv('--zeile-dicke', LIN.dicke) || LIN.dicke;
    const zeichne = (el, W, H, d, art) => {
      const alt = el.querySelector(':scope > svg.lin'); if (alt) alt.remove();
      el.insertAdjacentHTML('afterbegin', `<svg class="lin" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r2(W)} ${r2(H)}" style="width:${r2(W)}mm;height:${r2(H)}mm" aria-hidden="true"><path d="${d}" fill="none" stroke="${art.farbe}" stroke-width="${art.dicke}"/></svg>`);
    };
    const breite = el => el.getBoundingClientRect().width / mm;
    const loesung = !document.body.classList.contains('s');
    const flaechen = root => {
      if (root.closest('.lsheet')) return;
      const els = [...(root.matches('.ab,.karo') ? [root] : []), ...root.querySelectorAll('.ab,.karo')];
      els.forEach(e => {
        if (e.dataset.fertig) return;
        e.dataset.fertig = 1;
        const karo = e.classList.contains('karo'), A = karo ? KARO : LIN;
        let n = Math.max(1, karo ? Math.round(+e.dataset.n || 1) : +e.dataset.n || 1);
        const at = e.querySelector(':scope > .at');
        if (loesung && at && at.textContent.trim()) n = Math.max(n, Math.ceil(at.getBoundingClientRect().height / mm / A.P - 0.05));
        const H = n * A.P;
        // Kästchen: Randlinien um o nach innen, sonst schneidet der Seitenclip (.pc, auf ganze Pixel gerundet) sie halb oder ganz ab
        const o = karo ? 0.3 : 0;
        e.style.setProperty('height', (H + 2 * o) + 'mm', 'important');
        e.style.setProperty('min-height', '0', 'important');
        let W = breite(e), d = '';
        if (karo) {
          W = Math.max(1, Math.floor((W - 2 * o) / A.P + 0.02)) * A.P;
          e.style.setProperty('width', (W + 2 * o) + 'mm', 'important');
          for (let y = 0; y <= H + 0.01; y += A.P) d += `M${o} ${r2(y + o)}H${r2(W + o)}`;
          for (let x = 0; x <= W + 0.01; x += A.P) d += `M${r2(x + o)} ${o}V${r2(H + o)}`;
        } else for (let y = A.P - A.O; y <= H + 0.01; y += A.P) d += `M0 ${r2(y)}H${r2(W)}`;
        zeichne(e, W + 2 * o, H + 2 * o, d, A);
      });
      // Schreibzeilen in Tabellen: Zeilenhöhe = ganze 6-mm-Zeilen, gemessen am höchsten Inhalt der Tabellenzeile
      root.querySelectorAll('tr').forEach(tr => {
        const z = [...tr.querySelectorAll(':scope > td > .zl')]; if (!z.length || tr.dataset.fertig) return;
        tr.dataset.fertig = 1;
        z.forEach(e => { e.style.minHeight = '0'; });
        const innen = td => { const cs = getComputedStyle(td); return td.getBoundingClientRect().height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - parseFloat(cs.borderTopWidth) / 2 - parseFloat(cs.borderBottomWidth) / 2; };
        const h = Math.max(12 * mm, ...z.map(e => e.getBoundingClientRect().height), ...[...tr.children].map(td => td.querySelector(':scope > .zl') ? 0 : innen(td)));
        const n = Math.max(2, Math.ceil(h / mm / ZL.P - 0.05)), H = n * ZL.P;
        z.forEach(e => {
          e.style.minHeight = H + 'mm';
          const W = breite(e);
          let d = '';
          for (let k = 1; k < n; k++) d += `M0 ${r2(k * ZL.P)}H${r2(W)}`;
          zeichne(e, W, H, d, ZL);
        });
      });
    };
    // Schülerfassung: Lösungstexte durch gleich breite Platzhalter ersetzen, damit sie nicht aus dem PDF kopiert werden können
    if (document.body.classList.contains('s')) {
      document.querySelectorAll('.nur-lsg').forEach(e => e.remove());
      document.querySelectorAll('svg .lsg').forEach(e => { e.textContent = ''; });
      document.querySelectorAll('.a, .at').forEach(e => {
        const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
        while (w.nextNode()) w.currentNode.data = w.currentNode.data.replace(/\S/g, 'x');
      });
    }
    document.querySelectorAll('tr').forEach(tr => {
      const tds = [...tr.children].filter(td => td.tagName === 'TD');
      if (!tr.querySelector('.a.lang') && !tds.some(td => td.querySelectorAll('.a').length >= 2)) return;
      tds.forEach(td => { if (!td.querySelector('.a')) return; const d = document.createElement('div'); d.className = 'zl'; while (td.firstChild) d.appendChild(td.firstChild); td.appendChild(d); });
    });
    // Kurze Lücke mitten im Text einer Zelle: Unterstrich behalten (sonst ist die Zelle selbst das Feld)
    document.querySelectorAll('td, th').forEach(td => {
      if (td.querySelector('.zl') || !td.querySelector('.a')) return;
      const c = td.cloneNode(true); c.querySelectorAll('.a').forEach(a => a.remove());
      if (c.textContent.trim()) td.querySelectorAll('.a').forEach(a => a.classList.add('inzeile'));
    });
    const body = document.body, pages = [], zuGross = [];
    let pc = null;
    const neu = (sec) => {
      const p = document.createElement('div');
      p.className = 'page ' + (sec.dataset.klasse || '');
      if (sec.dataset.nr) p.insertAdjacentHTML('beforeend', '<div class="lnr">' + sec.dataset.nr + '</div>');
      pc = document.createElement('div'); pc.className = 'pc'; p.appendChild(pc);
      if (sec.dataset.kopf) pc.insertAdjacentHTML('beforeend', sec.dataset.kopf);
      body.appendChild(p); pages.push(p);
      if (pages.length === 1) { const r = document.createElement('div'); r.style.cssText = 'position:absolute;width:100mm;height:1px'; pc.appendChild(r); mm = r.getBoundingClientRect().width / 100 || mm; r.remove(); }
      return pc;
    };
    const over = () => pc.scrollHeight > pc.clientHeight + 1;
    const kopfteil = c => c.classList.contains('lkopf') || c.classList.contains('lhinw');
    const leerSeite = () => [...pc.children].every(kopfteil);
    const nurKopf = () => [...pc.children].slice(0, -1).every(kopfteil);   // der zuletzt angehängte Block ist allein auf der Seite
    [...document.querySelectorAll('#quelle > section')].forEach(sec => {
      const blocks = [];
      [...sec.children].forEach(c => {
        if (c.classList.contains('aufgaben') && !c.classList.contains('keep') && !c.getAttribute('style')) {
          const extra = [...c.classList].filter(k => k !== 'aufgaben' && k !== 'pb');     // klasse=… gilt für jede Aufgabe, neue-seite für die erste
          [...c.children].forEach((x, i) => { x.classList.add(...extra, ...(i === 0 && c.classList.contains('pb') ? ['pb'] : [])); blocks.push(x); });
        }
        else blocks.push(c);
      });
      sec.remove();
      neu(sec);
      // Zeilenhöhe der Schreiblinien in Tabellen erst messen, wenn der Block auf einer Seite steht
      for (let k = 0; k < blocks.length; k++) {
        const b = blocks[k];
        if (b.classList.contains('pb') && !leerSeite()) neu(sec);
        pc.appendChild(b);
        flaechen(b);
        if ((b.classList.contains('kap') || b.classList.contains('ak') || b.classList.contains('h3')) && k + 1 < blocks.length) {
          const nx = blocks[k + 1]; pc.appendChild(nx); flaechen(nx);
          const bad = over(); nx.remove();
          if (bad && !nurKopf()) {
            // Kapitel- und Zwischenüberschrift direkt davor wandern mit, sonst stünden sie allein unten auf der Seite
            const zug = [b], erst = () => [...pc.children].find(c => !kopfteil(c));
            for (let v = b.previousElementSibling; v && (v.classList.contains('kap') || v.classList.contains('h3')) && v !== erst(); v = v.previousElementSibling) zug.unshift(v);
            zug.forEach(x => x.remove()); neu(sec); zug.forEach(x => pc.appendChild(x));
          }
          continue;
        }
        if (!over()) continue;
        if (b.classList.contains('info') && !b.classList.contains('keep') && b.children.length > 1) {
          // Infotext Absatz für Absatz auf die nächsten Seiten verteilen (auch über mehrere Seiten, z. B. viele Lernkarten)
          let teil = b;
          for (;;) {
            const rest = teil.cloneNode(false);
            while (over() && teil.children.length > 0) rest.insertBefore(teil.lastElementChild, rest.firstChild);
            const leer = teil.children.length === 0;
            if (leer) teil.remove();
            if (leer && leerSeite()) { pc.appendChild(rest); teil = rest; break; }   // schon das erste Stück passt auf keine Seite
            neu(sec); pc.appendChild(rest); teil = rest;
            if (!over() || teil.children.length < 2) break;
          }
          if (over()) zuGross.push(+teil.dataset.b);
          continue;
        }
        if (!nurKopf()) { b.remove(); neu(sec); pc.appendChild(b); }
        if (over()) zuGross.push(+b.dataset.b);
      }
    });
    const n = pages.length;
    if (fuss !== null) pages.forEach((p, i) => { const f = document.createElement('div'); f.className = 'foot'; f.innerHTML = '<span></span><span>Seite ' + (i + 1) + ' von ' + n + '</span>'; f.firstChild.textContent = fuss; p.appendChild(f); });
    const seite = {};
    pages.forEach((p, i) => p.querySelectorAll('.kap .kn').forEach(e => { if (!seite[e.textContent.trim()]) seite[e.textContent.trim()] = i + 1; }));
    document.querySelectorAll('.plan tr').forEach(tr => { const td = tr.children; if (td.length > 3 && seite[td[0].textContent.trim()]) td[2].textContent = seite[td[0].textContent.trim()]; });
    document.querySelectorAll('.sref').forEach(r => {
      const s = r.dataset.sel, nr = /^\d+$/.test(s) ? seite[s] : 1 + pages.findIndex(p => { try { return p.querySelector(s); } catch (e) { return false; } });
      r.textContent = nr || '?';
    });
    const erg = {seiten: n, zuGross: [...new Set(zuGross)].filter(x => x === x)};
    document.documentElement.dataset.seiten = n;
    document.documentElement.dataset.zugross = erg.zuGross.join(',');
    return erg;
  }

  function vorschau() {
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-b]');
      e.preventDefault();
      if (el) parent.postMessage({blatt: 'wahl', i: +el.dataset.b}, '*');
    });
    window.addEventListener('message', e => {
      const d = e.data || {};
      if (d.blatt !== 'zeige') return;
      document.querySelectorAll('.gewaehlt').forEach(x => x.classList.remove('gewaehlt'));
      const els = [...document.querySelectorAll('[data-b="' + d.i + '"]')];
      els.forEach(x => x.classList.add('gewaehlt'));
      if (els[0] && d.scroll) els[0].scrollIntoView({block: 'nearest', behavior: 'smooth'});
    });
  }

  function seite(doc, modus, o) {
    o = o || {};
    const r = rendern(doc, modus === 'lb' ? 'l' : modus);
    const fuss = (doc.meta && doc.meta.fuss) || r.titel || '';
    let quelle;
    if (modus === 'lb') {
      const nrn = Object.keys(r.lsg).sort((a, b) => a - b);
      quelle = nrn.map(n => {
        const kopf = `<div class="lkopf">Lösungsblatt ${esc(n)} · ${inline(r.kapTitel[n] || r.titel || '')}</div><div class="lhinw">Nicht hineinschreiben – bitte zurücklegen!</div>`;
        return `<section data-klasse="lsheet" data-nr="L${esc(n)}" data-kopf="${esc(kopf)}">${r.lsg[n].join('\n')}</section>`;
      }).join('') || '<section><p class="leerhinweis">Keine Überblicke oder Aufgaben – hier gibt es nichts für ein Lösungsblatt.</p></section>';
    } else quelle = `<section>${r.html}</section>`;
    const titel = (r.titel || 'Arbeitsblatt').replace(/<[^>]*>/g, '') + (modus === 'l' ? ' – Lehrkraft' : modus === 'lb' ? ' – Lösungsblätter' : '');
    const skript = `(${umbrechen})(${JSON.stringify(modus === 'lb' ? null : fuss)})`;
    const melden = o.vorschau ? `parent.postMessage(Object.assign({blatt:'fertig'},r),'*');(${vorschau})();` : '';
    const zoom = o.zoom && o.zoom !== 1 ? `@media screen{body{zoom:${o.zoom}}}` : '';
    return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titel)}</title>` +
      `<style>${CSS}${TYP_CSS}${istA5(doc) ? A5_CSS + TYP_A5_CSS : ''}${skinCss(doc)}${o.vorschau ? VORSCHAU_CSS : ''}${zoom}</style></head><body class="${modus === 's' ? 's' : 'l'}${istA5(doc) ? ' a5' : ''}"><div id="quelle">${quelle}</div>` +
      `<script>window.addEventListener('load',function(){var r=${skript};${melden}});<\/script></body></html>`;
  }

  /* Layout aus dem Skill „selbstlernheft-html“ (assets/style.css + paginate.py), dazu Ergänzungen fürs Arbeitsblatt */
  const CSS = `@page{size:A4;margin:0}
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;background:#888;font-family:Arial,Helvetica,"Liberation Sans",sans-serif;font-size:10.5pt;line-height:1.38;color:#000}
.page{width:210mm;height:297mm;padding:11mm 14mm 15mm;background:#fff;margin:8mm auto;position:relative;overflow:hidden;break-after:page;page-break-after:always}
@media print{body{background:#fff}.page{margin:0}}
.foot{position:absolute;left:14mm;right:14mm;bottom:7mm;border-top:.6pt solid #000;padding-top:1mm;font-size:8pt;display:flex;justify-content:space-between}
p{margin:0 0 2mm}ul{margin:0 0 2mm;padding-left:5mm}li{margin-bottom:.6mm}
small{font-size:8.5pt}
.klein{font-size:9pt}
/* Kopf und Titel */
.kopf{display:flex;justify-content:space-between;background:#e6e6e6;padding:2mm 3mm;font-size:9.5pt;margin-bottom:5mm}
.titel{display:flex;justify-content:space-between;align-items:center;border-bottom:3pt solid #000;padding-bottom:2mm;margin-bottom:4mm}
.titel h1{font-size:25pt;margin:0;letter-spacing:-.3pt}.tsub{font-size:10pt;text-transform:uppercase;letter-spacing:1pt}
.h3{font-size:12pt;margin:4mm 0 1.5mm;border-bottom:1pt solid #000}
.szenario{border:2pt solid #000;border-radius:3mm;padding:3mm 4mm 1mm;position:relative;margin:2mm 0 2mm;background:repeating-linear-gradient(135deg,#fff 0 6px,#f3f3f3 6px 7px)}
.szt{position:absolute;top:-3.2mm;left:4mm;background:#000;color:#fff;font-weight:bold;font-size:9pt;padding:.3mm 2.5mm;border-radius:1mm}
table{border-collapse:collapse}
.steck{width:100%}.steck td{border:.6pt solid #000;padding:1.2mm 2mm}.steck td:first-child{width:45mm;font-weight:bold;background:#eee}
.plan{width:100%;font-size:10pt}.plan th,.plan td{border:.6pt solid #000;padding:1mm 2mm}.plan th{background:#000;color:#fff}.plan td:nth-child(1),.plan td:nth-child(3),.plan td:nth-child(4),.plan td:nth-child(5){text-align:center;width:16mm}.cb{font-size:13pt}
.legende div{margin:1.3mm 0}.mini{display:inline-block;width:30mm;font-size:8pt;font-weight:bold;text-align:center;padding:.5mm 0;margin-right:3mm}
.mi{border-left:3pt solid #000}.ma{background:#e6e6e6;border-left:3pt solid #000}.mu{border:1.5pt solid #000;border-radius:2mm}.mk{border-bottom:1.5pt solid #000}.mc{border:1.5pt dashed #000}
/* Kapitel */
.kap{font-size:17pt;margin:0 0 3mm;display:flex;align-items:center;gap:3mm;border-bottom:2.5pt solid #000;padding-bottom:1.5mm}
.kn{display:inline-flex;align-items:center;justify-content:center;width:10mm;height:10mm;border-radius:50%;background:#000;color:#fff;font-size:15pt}
.info{border-left:2.5pt solid #000;padding-left:3mm;margin:0 0 2.5mm}
.alltag{background:#ececec;border-radius:2mm;padding:2mm 3mm 0.5mm;margin:0 0 3mm;border-left:5pt solid #000}
.allt{font-size:8.5pt;font-weight:bold;letter-spacing:.5pt;margin-bottom:1mm}
.fig{margin:1mm auto 3mm;text-align:center}.fig80{width:82%}
.formel{border:1.5pt solid #000;display:inline-block;padding:2mm 5mm;margin:1mm 0 2mm;font-weight:bold;font-size:11.5pt}
.frac{display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;margin:0 1mm}.frac span:first-child{border-bottom:1pt solid #000;padding:0 1mm}
.autos{display:flex;gap:6mm;margin-bottom:3mm}.auto{flex:1;border:1pt solid #000;border-radius:2mm;padding:2mm 3mm}.auto p{font-size:10pt;margin:1mm 0 0}
.balken{display:flex;justify-content:center;gap:15mm}.balken div{width:58mm}
.drei{display:flex;gap:4mm;margin-bottom:3mm}.drei div{flex:1}
/* Überblick */
.ueb{border:2pt solid #000;border-radius:3mm;padding:4.5mm 4mm 1.5mm;margin:4mm 0 4mm;position:relative}
.uebt{position:absolute;top:-3mm;left:4mm;background:#fff;padding:0 2mm;font-weight:bold;font-size:10pt}.uebt span{font-weight:normal;font-style:italic;font-size:9pt}
.ueb p{margin:0 0 2.6mm;line-height:1.9}
/* Material */
.mat{border:1pt solid #000;padding:2mm 3mm;margin-bottom:3mm;background:#fafafa}.matt{font-weight:bold;font-size:10pt;margin-bottom:1.5mm}
.bil{width:100%;font-size:9pt}.bil th,.bil td{border:.5pt solid #777;padding:.5mm 1.5mm}.bil th{background:#ddd}.bil td:nth-child(2),.bil td:nth-child(4){text-align:right;width:24mm}
.sum td{font-weight:bold;border-top:1.5pt solid #000}
.t{width:100%;margin:1mm 0 1mm}.t th,.t td{border:.6pt solid #000;padding:1mm 2mm;vertical-align:top}.t th{background:#e2e2e2;text-align:left}
.ut td{padding:2mm;line-height:1.9}.ut3 td{font-size:9.5pt;height:9mm}.ut3 td:first-child{width:20mm}
.vn td{font-size:9.3pt}
.schema{width:110mm}.schema td:nth-child(2),.schema td:nth-child(3){text-align:right}
.rech{width:120mm}.rech td:nth-child(2){text-align:right}
.plaene{display:flex;flex-direction:column;gap:1.5mm}.pl{font-size:8.8pt;margin:0}.pl td,.pl th{padding:.3mm 1.5mm}.pl td:not(:first-child){text-align:right}.pl th{text-align:center}
.opt td{font-size:9.5pt}
/* Aufgaben */
.ak{font-weight:bold;font-size:12pt;border-bottom:1.5pt solid #000;margin:2mm 0 2mm;padding-bottom:.5mm}
.task{margin-bottom:3mm;break-inside:avoid}.tn{display:inline-block;min-width:8mm}
.check{border:1.6pt dashed #000;border-radius:2mm;padding:2mm 3mm;margin-top:3mm;font-size:10pt}
.cl{display:inline-block;background:#000;color:#fff;font-weight:bold;padding:.3mm 2mm;margin-right:2mm;border-radius:1mm}
.notiz{margin-top:4mm}
.mail{border:1.5pt solid #000;border-radius:2mm;padding:2mm 3mm;margin-top:2mm}.mailk{font-size:9.5pt;border-bottom:1pt solid #000;padding-bottom:1mm;margin-bottom:1mm}
.ende{text-align:center;font-weight:bold;font-size:13pt;margin-top:6mm}
/* Baum */
.baum{text-align:center}.bw{border:1.5pt solid #000;padding:1.5mm;font-weight:bold;margin:0 auto 2mm;background:#fff}.bw0{width:70mm;background:#000;color:#fff}
.br2{display:grid;grid-template-columns:2fr 1fr;gap:4mm}.br3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:4mm;margin-bottom:1.5mm}
.bb{border:1pt solid #000;padding:2mm;font-size:9.5pt;line-height:1.9}.bb small{display:block;font-style:italic;line-height:1.3;margin:.5mm 0 1mm}
/* Antworten */
.a{display:inline-block;min-width:12mm;color:#1565c0;font-family:"Courier New",Consolas,monospace;font-weight:bold;font-size:9.6pt;line-height:1.35;border-bottom:calc(var(--linie-dicke,.26)*1mm) solid var(--linie,#7a7a7a);padding:0 1mm}
.ab{position:relative;margin-top:0;line-height:7.5mm}
.karo{position:relative;margin-top:1.5mm;line-height:5mm;padding:.3mm 0 0 1.3mm}
.at{color:#1565c0;font-family:"Courier New",Consolas,monospace;font-weight:bold;font-size:9.6pt}
.s .a,.s .at{color:transparent}
.s .a{min-width:14mm}
/* Lösungsblätter */
.lsheet{padding-top:14mm}
.lnr{position:absolute;top:7mm;right:12mm;font-size:30pt;font-weight:bold;border:3pt solid #000;padding:0 3mm;border-radius:2mm}
.lkopf{font-size:15pt;font-weight:bold;border-bottom:2.5pt solid #000;margin-bottom:1mm;padding-right:30mm}
.lhinw{font-size:9pt;font-style:italic;margin-bottom:4mm}
.lsheet .ab,.lsheet .karo{height:auto!important;width:auto!important;background:none;line-height:1.45;padding:0;margin:0}.lsheet .ab>.at{top:0}
.lsheet .task{margin-bottom:3mm}
.lsheet .ueb p{line-height:1.6}
.titel h1{font-size:22pt}.kopf{margin-bottom:3mm}.legende div{margin:.6mm 0;font-size:9.5pt}.steck td{padding:.8mm 2mm}.plan td{padding:.6mm 2mm}
.auto svg{max-height:28mm}.balken div{width:44mm}
.lsheet{font-size:9.8pt}.lsheet .t td,.lsheet .t th{padding:.6mm 1.5mm}.lsheet .ueb p{margin-bottom:1.6mm}.lsheet .bb{line-height:1.5}
.bil td{padding:.2mm 1.5mm;line-height:1.25}
.pl{font-size:8.3pt}.pl td,.pl th{padding:0 1.5mm;line-height:1.3}.plan1 b{font-size:9.5pt}.plaene{gap:.5mm}
.info{font-size:9.6pt;line-height:1.35}
.cols{column-count:2;column-gap:6mm;column-rule:.5pt solid #bbb}.cols p,.cols li{break-inside:avoid}
.alltag{font-size:9.6pt}
.matrix{width:100%;border-collapse:collapse;margin:1mm 0 2mm}.matrix th,.matrix td{border:1.2pt solid #000;padding:2mm;vertical-align:top;line-height:1.7;text-align:left}
.matrix tr:first-child th{background:#e6e6e6;width:42%}.matrix tr:first-child th:first-child{width:16%;background:#fff;border-top-color:#fff;border-left-color:#fff}
.matrix th small,.matrix td small{display:block;font-weight:normal;font-style:italic;font-size:8.5pt;line-height:1.3}.matrix tr th:first-child{background:#e6e6e6}
.matrix td.grau{background:#e8e8e8;text-align:center;vertical-align:middle}
.vnt{margin:2mm 0 1mm}
.block{border:2pt solid #000;padding:2mm 3mm;margin-bottom:2mm;font-size:10pt;background:#f0f0f0}
.lt{margin:.5mm 0 1mm;line-height:1.4}
.s .lt{display:none}
.task{margin-bottom:2.2mm}
svg.lin{position:absolute;left:0;top:0;overflow:visible;pointer-events:none}.ab>.at,.karo>.at,.zl>*{position:relative}
.ab>.at{top:.6mm}.ab>.at *{margin-top:0!important;margin-bottom:0!important}.ab>.at :is(p,li,div){line-height:inherit}
:has(+.ab),:has(+.karo){margin-bottom:0!important}:is(ul,ol):has(+.ab)>li:last-child,:is(ul,ol):has(+.karo)>li:last-child{margin-bottom:0}
.zwei{display:grid;grid-template-columns:1fr 1fr;gap:6mm}.zwei>div+div{border-left:.5pt solid #bbb;padding-left:6mm}
td .a,th .a{border-bottom:none!important;min-width:0!important;padding:0}td .a.inzeile,th .a.inzeile{border-bottom:calc(var(--linie-dicke,.26)*1mm) solid var(--linie,#7a7a7a)!important;min-width:12mm!important;padding:0 1mm}
.t td:has(.a){height:7mm}
.zl{position:relative;min-height:12mm;line-height:6mm;font-size:9pt}.zl .a{line-height:6mm;font-size:9pt;position:relative;top:1.1mm}td:has(>.zl){padding-bottom:0!important}
.ut3 td{height:auto}
.zl small{display:block!important;line-height:6mm!important;margin:0!important;font-size:8.5pt}
.lsheet svg.lin{display:none}
.fig:not(.fig80)>svg:not(.leg){width:84%!important}.fig80>svg{width:92%}.pc{height:calc(297mm - 26mm);overflow:hidden}.lsheet .pc{height:calc(297mm - 29mm)}
.pc>.kap:not(:first-child){margin-top:5mm}.pc>.ak:first-child{margin-top:0}
#quelle{width:182mm;margin:0 auto}
.fig img{max-width:100%}img{max-width:100%}
.titel h1{font-size:22pt}.blattkopf .kopf{margin-bottom:3mm}
.ak{break-after:avoid}h4{font-size:10.5pt;margin:2mm 0 1mm}
.ueb .zwei p,.ueb .cols p{line-height:1.9}
.formelz{margin:0 0 2mm}.formel p{margin:0}
.code,code{font-family:"Courier New",Consolas,monospace;font-size:9pt}.code{border:.6pt solid #000;background:#f4f4f4;padding:1.5mm 2mm;white-space:pre-wrap;margin:0 0 2mm}
blockquote{margin:0 0 2mm;padding-left:3mm;border-left:1pt solid #888;font-style:italic}
mark{background:#ddd;color:inherit}
.planz,.legendez,.roh{margin-bottom:3mm}
.task .ab,.task .karo{margin-bottom:1mm}
.alltag>.cols,.szenario>.cols,.mat>.cols{margin-bottom:1.5mm}
.leerhinweis{font-style:italic}
.umbruch{height:0}
.schmal .t{width:auto}.ueb li:has(.a){line-height:1.9}
.l .ab,.l .karo{height:auto!important;min-height:var(--h);overflow:visible}
.lsheet .ab,.lsheet .karo{min-height:0!important}
.kn[hidden]{display:none}.titel .logo,.titel svg.logo{height:18mm;width:auto;max-width:45mm;flex:none;margin-left:5mm}
svg .lsg{fill:#1565c0;font-family:"Courier New",Consolas,monospace;font-weight:bold}.s svg .lsg{visibility:hidden}.s .nur-lsg{display:none}.s .a .frac span{border-color:transparent!important}
.steckbrief{border:0;padding:0}.steckbrief .t td:first-child{width:45mm;font-weight:bold;background:#eee}.steckbrief .t td{padding:.8mm 2mm}
`;
  // A5 (148 × 210 mm): gleiche Bausteine, etwas kleinere Schrift
  const A5_CSS = `@page{size:A5;margin:0}
body{font-size:9.6pt}.page{width:148mm;height:210mm;padding:8mm 9mm 11mm}
.foot{left:9mm;right:9mm;bottom:5mm;font-size:7pt}
.pc{height:calc(210mm - 19mm)}.lsheet .pc{height:calc(210mm - 25mm)}
#quelle{width:130mm}.kopf{font-size:8pt;padding:1.2mm 2mm}.titel{padding-bottom:1.5mm;margin-bottom:3mm}.titel h1{font-size:16pt}.tsub{font-size:8pt;letter-spacing:.6pt}
.titel .logo,.titel svg.logo{height:13mm}
.kap{font-size:13pt;padding-bottom:1mm;margin-bottom:2mm}.kn{width:7.5mm;height:7.5mm;font-size:11pt}.h3{font-size:10.5pt;margin:2.5mm 0 1mm}
.info,.alltag{font-size:9pt}.ak{font-size:10.5pt}.ueb{padding:4mm 3mm 1mm;margin:3.5mm 0 3mm}.ueb p{line-height:1.7}.t th,.t td{padding:.8mm 1.5mm}.lnr{font-size:20pt;right:9mm}
`;
  // Aufgabentypen (```ankreuzen …): Kästchen und Gitter sind SVG in mm, Rahmen per border, keine Verläufe
  const TYP_CSS = `.atyp{margin:1mm 0 2.5mm;break-inside:avoid}.atyp-t{break-inside:avoid}
.typhw{font-size:9pt;font-style:italic;margin:0 0 1.2mm}
.typfehler{border:1.5pt dashed #c62828;color:#c62828;padding:1.5mm 2.5mm;margin:1mm 0 2mm;font-size:9.5pt}
.kx{display:inline-block;width:4mm;height:4mm;vertical-align:-.7mm;overflow:visible}
.kb{display:inline-flex;align-items:center;justify-content:center;flex:none;width:6.5mm;height:6.5mm;border:.8pt solid #000;background:#fff}
.kb .at{font-size:10.5pt;line-height:1}
.ws{display:flex;flex-wrap:wrap;gap:1.2mm 6mm;border:1pt dashed #000;border-radius:2mm;padding:1.6mm 3.5mm;margin:0 0 2.5mm;line-height:1.35}
.ws.silben{gap:1.2mm 4.5mm;letter-spacing:.3pt}
.ankr{display:grid;grid-template-columns:repeat(var(--sp),minmax(0,1fr));gap:1.4mm 6mm}
.ankr>div{padding-left:6.5mm;text-indent:-6.5mm}.ankr .kx{margin-right:2.5mm}
.rf{margin-top:0}.rf td{vertical-align:middle}.rf th.rf-w,.rf td.rf-k{width:17mm;text-align:center;vertical-align:middle}.rf td.rf-k .kx{vertical-align:middle}
.rf .rf-nr{width:9mm;text-align:center}
.rf-b{font-size:9pt;font-style:italic;margin:2.5mm 0 0}
.vb-text{line-height:2.75;padding-top:.8mm}.vb-text p{margin:0 0 .5mm}.vb-text.mono,.mrk-text.mono{font-family:"Courier New",Consolas,monospace;font-size:9.5pt;white-space:pre-wrap}
.vb{position:relative}.l .vb:not(.vb-ein){text-decoration:line-through;text-decoration-color:#1565c0;text-decoration-thickness:1.1pt}
.vb-k{position:absolute;left:0;bottom:calc(100% + .2mm);white-space:nowrap;line-height:1;font-size:9.6pt}
.vb-ein{display:inline-block;width:0}.vb-m{position:absolute;left:-1.2mm;bottom:-.6mm;width:2.4mm;height:2mm;overflow:visible}
.zo{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:9mm}
.zo>div{display:flex;align-items:center;gap:2mm;min-height:8mm;padding-block:.7mm}.zo b{flex:none;min-width:4.5mm}.zo span:not(.kb):not(.at){flex:1}
.zo>.zo-r{border-left:.6pt solid #000;padding-left:3mm}
.so{table-layout:fixed}.so th{text-align:center}.so td{height:7.5mm;text-align:center;vertical-align:middle}
.rh{display:grid;grid-template-columns:repeat(var(--sp),minmax(0,1fr));gap:1.6mm 8mm}.rh>div{display:flex;align-items:center;gap:3mm}
.lt-text p,.lt-text li{line-height:2.2}.lt-text p{margin:0 0 1mm}
.mrk-text{line-height:1.8}.mrk-text p{margin:0 0 1.5mm}
.l .mrk{border-bottom:1.3pt solid #1565c0}.l .mrk2{border-bottom:2.8pt double #1565c0}.l .mrk3{border-bottom:1.3pt dashed #1565c0}
.kw{display:flex;flex-wrap:wrap;gap:3mm 7mm;align-items:flex-start}
.kw svg,.ss svg,.kw-lw svg{flex:none;display:block;max-width:100%;height:auto;overflow:visible}
.kw-h{flex:1 1 60mm;display:grid;grid-template-columns:repeat(auto-fit,minmax(55mm,1fr));gap:2mm 6mm;font-size:9.6pt;line-height:1.35}
.kw-ht{font-weight:bold;border-bottom:1pt solid #000;margin-bottom:1mm}
.kw-e{display:flex;gap:1.5mm;margin-bottom:.8mm}.kw-e b{flex:none;min-width:5mm;text-align:right}
.kw-lw{display:flex;align-items:center;gap:3mm;margin-top:3mm}
.ss-l{display:flex;flex-wrap:wrap;gap:1mm 6mm;margin-top:2mm}
.kk-r{display:grid;grid-template-columns:repeat(var(--sp),minmax(0,1fr));gap:3mm;margin:0 0 3mm}
.kk{display:grid;grid-template-columns:1fr 1fr;border:.7pt dashed #000;min-height:24mm}
.kk>div{padding:2.5mm 3mm;display:flex;align-items:center;justify-content:center;text-align:center;line-height:1.3}
.kk-v{font-weight:bold}.kk-h{border-left:.7pt dotted #000;font-size:9.5pt}
.bsch{display:flex;flex-direction:column;gap:3mm}.bsch.neben{flex-direction:row;align-items:flex-start}
.bsch-bild{position:relative;margin:0 auto;flex:none}.bsch.neben .bsch-bild{margin:0}.bsch-bild>img,.bsch-bild>svg{display:block;width:100%;height:auto}
.bsch-p{position:absolute;transform:translate(-50%,-50%);width:4.8mm;height:4.8mm;border-radius:50%;background:#000;color:#fff;font-size:8pt;font-weight:bold;display:flex;align-items:center;justify-content:center;line-height:1}
.bsch-l{flex:1;display:grid;grid-template-columns:repeat(auto-fill,minmax(52mm,1fr));gap:3mm 7mm;align-content:start}
.bsch-l>div{display:flex;align-items:baseline;gap:2mm}.bsch-l .a{flex:1}
.sr{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:2.2mm 3mm;align-items:baseline}
.info:not(:has(>:not(.atyp,.atyp-t,.typhw))){border-left:0;padding-left:0}
.lsheet .vb-text{line-height:2.5}.lsheet .lt-text p,.lsheet .lt-text li{line-height:1.7}
`;
  const TYP_A5_CSS = `.zo{column-gap:6mm}.kk{min-height:20mm}.kw-h{grid-template-columns:repeat(auto-fit,minmax(45mm,1fr))}.bsch-l{grid-template-columns:repeat(auto-fill,minmax(45mm,1fr))}
`;
  const VORSCHAU_CSS = '@media screen{[data-b]{cursor:pointer}[data-b]:hover{outline:1px dashed #5e81ac;outline-offset:1mm}.gewaehlt{outline:2px solid #c05a1c!important;outline-offset:1mm}.umbruch.gewaehlt{outline-width:4px}}';

  /* Skins (arbeitsblatt-skins.js, erzeugt aus IT/tools/skins/): „skin: klar“ im Vorspann. Ohne Angabe oder „standard“: Grundlayout. */
  const skinListe = () => (typeof window !== 'undefined' && window.ArbeitsblattSkins) || {};
  /* „Klar“, „ Lehrbuch “ → klar, lehrbuch; sonst ein Zusatzname aus „auch“ (Skin „Name“ (auch: …) in skin.css) */
  const skinName = doc => {
    const n = String(((doc && doc.meta) || {}).skin || '').trim().toLowerCase().replace(/[\s-]+/g, '_'), l = skinListe();
    return l[n] ? n : Object.keys(l).find(k => (l[k].auch || []).includes(n)) || n;
  };
  function skinCss(doc) { const n = skinName(doc), s = skinListe()[n]; return s ? `\n/* Skin ${n} */\n` + s.css : ''; }
  const SKINS = () => Object.keys(skinListe()).map(k => ({id: k, name: skinListe()[k].name}));
  const skinBekannt = doc => !skinName(doc) || skinName(doc) === 'standard' || !!skinListe()[skinName(doc)];
  window.Arbeitsblatt = {lesen, schreiben, seite, TYPEN, leer, MIT_TITEL, MIT_NR, OHNE_INHALT, attrText, hatAttr, inline, VORLAGEN, SKINS, skinBekannt, skinId: skinName};
})();
