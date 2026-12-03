/* abschrift.js – Abschrift-Vorlagen fürs Zehnfingerschreiben (10-Minuten-Abschrift, Übungszeilen) als A4-Seiten.
 * Eine Seitenbeschreibung (mm, Operationen) dient für Vorschau/HTML (SVG) und für die PDF (eigener kleiner PDF-Schreiber,
 * Standardschriften Courier/Helvetica, WinAnsi, keine fremde Bibliothek). Benutzt von abschrift.html.
 *
 *   Abschrift.STANDARD                 Standard-Einstellungen (Feldnamen siehe unten)
 *   Abschrift.normalisiere(roh)        JSON-Dokument prüfen und ergänzen → {doc, hinweise:[…]}; wirft Error mit Pfad bei falschem Aufbau
 *   Abschrift.leer()                   leeres Dokument (ein Abschnitt, ein Textblock)
 *   Abschrift.anschlaege(text, art)    Anschläge eines Textes ohne Zeilenende; art 'bsls' (Umschalt-/AltGr-Zeichen zählen 2) | 'zeichen'
 *   Abschrift.setzen(doc, masse)       Layout → {seiten:[[op…]], bloecke:{'i.j':{anschlaege, zeilen}}, warnungen:[…], maxZeichen}
 *                                      masse: {src: {w, h}} Bildgrößen (fehlt eine, gilt quadratisch)
 *   Abschrift.svg(seite)               SVG-Text einer Seite (210 × 297, Einheit mm)
 *   Abschrift.html(doc, erg)           eigenständige HTML-Datei zum Drucken (@page A4)
 *   Abschrift.bild(src)                Promise {w, h, jpeg: Uint8Array} – Bild für die PDF (über Canvas, weißer Grund)
 *   Abschrift.pdf(erg, bilder)         Uint8Array (PDF); bilder: {src: Ergebnis von Abschrift.bild}
 *   Abschrift.prompt(opt)              Prompt für eine KI, die Texte im Import-Format liefert
 *                                      opt: {titel, thema, anschlaege, niveau, art:'text'|'zeilen', buchstaben, abschnitte, zeichen}
 *
 * Dokument (Import/Export):
 *   {format:'abschrift/1', titel, untertitel, logo, fusszeile:[links, mitte, rechts], einstellungen:{…},
 *    abschnitte:[{nummer, titel, zusatz, bild, bloecke:[{art:'text'|'zeilen'|'zwischen'|'info', text}]}]}
 *   text = Fließtext (Absätze durch Leerzeile), zeilen = Übungszeilen wie eingegeben (Leerzeile = Abstand),
 *   zwischen = Zwischenüberschrift, info = Hinweis-/Aufgabentext. **fett** ist erlaubt. Fußzeile: {seite}, {seiten}.
 *   logo/bild: data:-URL. Anschläge nach BSLS: jede Taste zählt, also Großbuchstabe 2, Zeilenende 1, Leerzeile 1.
 */
(function(){
  'use strict';
  const PT = 25.4 / 72, W = 210, H = 297, ML = 16, MR = 13, MT = 14;

  const STANDARD = {
    zeichen: 64, schrift: 12, zeilenabstand: 1.2, zaehlung: 'bsls',
    anschlaege: 'rechts', anschlaegeNeu: 'block', farbeAnschlaege: '#4c566a', grundAnschlaege: '',
    zeilennr: 'aus', zeilennrNeu: 'dokument', farbeZeilennr: '#4c566a', grundZeilennr: '',
    trennstrich: true, spaltenkopf: true, block: 5, kasten: '',
    balken: '#4c6a92', balkenText: '#ffffff',
    logoPos: 'links', kopfLinie: true, kopfJedeSeite: false, fussLinie: true
  };
  const WAHL = {zaehlung: ['bsls', 'zeichen'], anschlaege: ['aus', 'links', 'rechts'], zeilennr: ['aus', 'links', 'rechts'],
    anschlaegeNeu: ['block', 'abschnitt', 'dokument'], zeilennrNeu: ['block', 'abschnitt', 'dokument'], logoPos: ['links', 'rechts']};
  const ZAHL = {zeichen: [20, 100], schrift: [9, 14], zeilenabstand: [1, 2.5], block: [0, 20]};
  const ARTEN = {text: 'text', fliesstext: 'text', 'fließtext': 'text', zeilen: 'zeilen', uebungszeilen: 'zeilen', 'übungszeilen': 'zeilen',
    zwischen: 'zwischen', zwischentitel: 'zwischen', ueberschrift: 'zwischen', 'überschrift': 'zwischen',
    info: 'info', hinweis: 'info', aufgabe: 'info', aufgaben: 'info'};

  /* ---------- Zeichen, Breiten, Zählen ---------- */
  const CP = {0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89,
    0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95,
    0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F};
  function code(ch){ const c = ch.codePointAt(0); if (c >= 32 && c < 127) return c; if (c >= 0xA0 && c <= 0xFF) return c; return CP[c] || -1; }
  // Helvetica / Helvetica-Bold, Breiten (1/1000 em) für WinAnsi 32–255 (aus den Adobe-AFM)
  const HW = [[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,761,556,0,222,556,333,1000,556,556,333,1000,667,333,1000,0,611,0,0,222,222,333,333,350,556,1000,333,1000,500,333,944,0,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500],
    [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,761,556,0,278,556,500,1000,556,556,333,1000,667,333,1000,0,611,0,0,278,278,500,500,350,556,1000,333,1000,556,333,944,0,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556]];
  function breite(s, fam, pt, fett){
    if (fam === 'C') return [...s].length * 0.6 * pt * PT;
    const t = HW[fett ? 1 : 0]; let w = 0;
    for (const ch of s){ const c = code(ch); w += c < 0 ? 556 : (t[c - 32] || 556); }
    return w / 1000 * pt * PT;
  }
  const runsBreite = (runs, fam, pt) => runs.reduce((w, r) => w + breite(r.s, fam, pt, r.b), 0);

  const UMSCHALT = new Set([...'!"§$%&/()=?`*\';:_°>^„“”‚‘’»«']);
  const ALTGR = new Set([...'@€{}[]\\~|²³µ']);
  function anschlaege(text, art){
    let n = 0;
    for (const ch of String(text)){
      if (art === 'zeichen' || ch === ' ' || ch === ' '){ n++; continue; }
      if (UMSCHALT.has(ch) || ALTGR.has(ch) || (ch !== ch.toLowerCase() && ch === ch.toUpperCase())) n += 2; else n++;
    }
    return n;
  }

  function sauber(s){
    return String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(/[­​-‍﻿]/g, '').replace(/…/g, '...');
  }
  // "**fett**" → [{ch, b}]
  function zeichenMitFett(s){
    const out = []; let b = false;
    for (let i = 0; i < s.length; i++){
      if (s[i] === '*' && s[i + 1] === '*'){ b = !b; i++; continue; }
      const c = s.codePointAt(i), ch = String.fromCodePoint(c); if (c > 0xFFFF) i++;
      out.push({ch, b});
    }
    return out;
  }
  function zuRuns(zs){
    const runs = [];
    for (const z of zs){ const l = runs[runs.length - 1]; if (l && l.b === z.b) l.s += z.ch; else runs.push({s: z.ch, b: z.b}); }
    return runs;
  }
  const klar = zs => zs.map(z => z.ch).join('');
  // Monospace-Umbruch auf n Zeichen, an Leerzeichen
  function umbrechen(zs, n){
    const woerter = []; let w = [];
    for (const z of zs){ if (z.ch === ' '){ if (w.length) woerter.push(w); w = []; } else w.push(z); }
    if (w.length) woerter.push(w);
    const zeilen = []; let z = [];
    for (let wort of woerter){
      if (z.length && z.length + 1 + wort.length <= n){ z.push({ch: ' ', b: false}, ...wort); continue; }
      if (z.length) zeilen.push(z);
      while (wort.length > n){ zeilen.push(wort.slice(0, n)); wort = wort.slice(n); }
      z = wort.slice();
    }
    if (z.length) zeilen.push(z);
    return zeilen;
  }
  // Proportional-Umbruch (Helvetica) auf Breite in mm; \n bleibt Zeilenumbruch
  function umbrechenH(text, breiteMm, pt, grundFett){
    const out = [];
    for (const absatz of sauber(text).split('\n')){
      const zs = zeichenMitFett(absatz).map(z => ({ch: z.ch, b: z.b !== !!grundFett}));
      const woerter = []; let w = [];
      for (const z of zs){ if (z.ch === ' '){ if (w.length) woerter.push(w); w = []; } else w.push(z); }
      if (w.length) woerter.push(w);
      if (!woerter.length){ out.push([]); continue; }
      let z = [];
      for (const wort of woerter){
        const probe = z.length ? z.concat([{ch: ' ', b: false}], wort) : wort;
        if (z.length && runsBreite(zuRuns(probe), 'H', pt) > breiteMm){ out.push(zuRuns(z)); z = wort.slice(); }
        else z = probe;
      }
      out.push(zuRuns(z));
    }
    return out;
  }

  /* ---------- Dokument ---------- */
  function leer(){
    return {format: 'abschrift/1', titel: '10-Minuten-Abschrift', untertitel: 'Schriftart: Courier New 12 pt', logo: null,
      fusszeile: ['', '', ''], einstellungen: Object.assign({}, STANDARD),
      abschnitte: [{nummer: '', titel: '', zusatz: '', bild: null, bloecke: [{art: 'text', text: ''}]}]};
  }
  const str = v => v == null ? '' : String(v);
  function normalisiere(roh){
    const hinweise = [];
    if (typeof roh === 'string') roh = {abschnitte: [{bloecke: [{art: 'text', text: roh}]}]};
    if (Array.isArray(roh)) roh = {abschnitte: roh};
    if (!roh || typeof roh !== 'object') throw new Error('Erwartet wird ein JSON-Objekt mit „abschnitte“.');
    if (!roh.abschnitte && (roh.text != null || roh.bloecke)) roh = Object.assign({}, roh, {abschnitte: [{bloecke: roh.bloecke || [{art: 'text', text: roh.text}]}]});
    if (!Array.isArray(roh.abschnitte)) throw new Error('„abschnitte“ fehlt oder ist keine Liste.');
    const doc = leer();
    if (roh.titel != null) doc.titel = str(roh.titel);
    if (roh.untertitel != null) doc.untertitel = str(roh.untertitel);
    if (typeof roh.logo === 'string' && roh.logo) doc.logo = roh.logo;
    const f = roh.fusszeile;
    if (Array.isArray(f)) doc.fusszeile = [0, 1, 2].map(i => str(f[i]));
    else if (f != null) doc.fusszeile = ['', str(f), ''];
    const e = roh.einstellungen && typeof roh.einstellungen === 'object' ? roh.einstellungen : {};
    for (const k of Object.keys(e)){
      if (!(k in STANDARD)){ hinweise.push('einstellungen.' + k + ' unbekannt, ignoriert'); continue; }
      let v = e[k];
      if (WAHL[k] && !WAHL[k].includes(v)){ hinweise.push('einstellungen.' + k + ': „' + v + '“ ungültig, Standard verwendet'); continue; }
      if (ZAHL[k]){ v = Number(v); if (!isFinite(v)){ hinweise.push('einstellungen.' + k + ' ist keine Zahl'); continue; } v = Math.min(ZAHL[k][1], Math.max(ZAHL[k][0], v)); }
      if (typeof STANDARD[k] === 'boolean') v = !!v;
      if (typeof STANDARD[k] === 'string' && !WAHL[k]) v = str(v);
      doc.einstellungen[k] = v;
    }
    doc.abschnitte = roh.abschnitte.map((a, i) => {
      const p = 'abschnitte[' + i + ']';
      if (typeof a === 'string') a = {bloecke: [{art: 'text', text: a}]};
      if (!a || typeof a !== 'object') throw new Error(p + ' ist kein Objekt.');
      let bl = a.bloecke;
      if (bl == null && a.text != null) bl = [{art: 'text', text: a.text}];
      if (bl == null) bl = [];
      if (!Array.isArray(bl)) throw new Error(p + '.bloecke ist keine Liste.');
      return {nummer: str(a.nummer), titel: str(a.titel), zusatz: str(a.zusatz), bild: typeof a.bild === 'string' && a.bild ? a.bild : null,
        bloecke: bl.map((b, j) => {
          const q = p + '.bloecke[' + j + ']';
          if (typeof b === 'string') b = {art: 'text', text: b};
          if (!b || typeof b !== 'object') throw new Error(q + ' ist kein Objekt.');
          const art = ARTEN[str(b.art || 'text').toLowerCase()];
          if (!art) throw new Error(q + '.art „' + b.art + '“ unbekannt (text, zeilen, zwischen, info).');
          const t = Array.isArray(b.text) ? b.text.map(str).join('\n') : str(b.text);
          return {art, text: t};
        })};
    });
    return {doc, hinweise};
  }

  /* ---------- Layout ---------- */
  function setzen(doc, masse){
    masse = masse || {};
    const E = Object.assign({}, STANDARD, doc.einstellungen || {});
    const warnungen = [], infos = {};
    const pt = E.schrift, cw = 0.6 * pt * PT, lh = pt * PT * E.zeilenabstand, n = Math.round(E.zeichen);
    const groessen = src => { const m = masse[src]; return m && m.w && m.h ? m : {w: 1, h: 1}; };

    // Spalten
    let x = ML, r = W - MR; const sp = {};
    if (E.zeilennr === 'links'){ sp.zn = [x, x + 7]; x += 9; }
    if (E.anschlaege === 'links'){ sp.an = [x, x + 11]; x += 13; }
    if (E.anschlaege === 'rechts'){ sp.an = [r - 11, r]; r -= 13; }
    if (E.zeilennr === 'rechts'){ sp.zn = [r - 7, r]; r -= 9; }
    const pad = E.kasten ? 2 : 0;
    const textX = x + pad, textR = r - pad;
    const maxZeichen = Math.floor((textR - textX) / cw + 0.001);
    if (n > maxZeichen) warnungen.push('Die Zeilen sind zu lang für die Seite: höchstens ' + maxZeichen + ' Zeichen bei ' + pt + ' pt mit diesen Randspalten.');

    // Einheiten für den Seitenumbruch
    const einheiten = [];
    let anz = 0, znr = 0;
    doc.abschnitte.forEach((a, i) => {
      if (E.anschlaegeNeu !== 'dokument') anz = 0;
      if (E.zeilennrNeu !== 'dokument') znr = 0;
      if (a.nummer || a.titel || a.zusatz || a.bild) einheiten.push({art: 'balken', h: 8, abstand: 5, halten: true, a});
      a.bloecke.forEach((b, j) => {
        const id = i + '.' + j;
        if (b.art === 'zwischen' || b.art === 'info'){
          const groesse = b.art === 'zwischen' ? 10.5 : 10;
          const zl = umbrechenH(b.text, W - MR - ML, groesse, b.art === 'zwischen');
          const zh = groesse * PT * 1.35;
          einheiten.push({art: 'hzeilen', h: zl.length * zh, zh, groesse, zl, abstand: b.art === 'zwischen' ? 3.5 : 2.5, halten: true});
          return;
        }
        if (E.anschlaegeNeu === 'block') anz = 0;
        if (E.zeilennrNeu === 'block') znr = 0;
        // Gruppen von Zeilen: [{zeilen:[{runs, klar, anz, nr}], abstand}]
        const gruppen = []; let summe = 0, zahl = 0;
        const zeile = (zs, extra) => {
          const k = klar(zs); const a2 = anschlaege(k, E.zaehlung) + 1 + (extra || 0);
          anz += a2; summe += a2; znr++; zahl++;
          return {runs: zuRuns(zs), anz, nr: znr};
        };
        const text = sauber(b.text);
        if (b.art === 'text'){
          const absaetze = text.split(/\n[ ]*\n+/).map(p => p.replace(/\n/g, ' ').replace(/ {2,}/g, ' ').trim()).filter(Boolean);
          absaetze.forEach((p, k) => {
            const zeilen = umbrechen(zeichenMitFett(p), n).map((zs, m) => zeile(zs, k > 0 && m === 0 ? 1 : 0));
            const g = E.block > 0 ? E.block : zeilen.length;
            for (let s = 0; s < zeilen.length; s += g) gruppen.push({zeilen: zeilen.slice(s, s + g), abstand: s === 0 && k > 0 ? lh : lh * 0.6});
          });
        } else {
          let akt = null, luecke = false;
          for (const roh of text.split('\n')){
            if (!roh.trim()){ luecke = true; continue; }
            const zs = zeichenMitFett(roh.replace(/\s+$/, ''));
            const teile = zs.length > n ? umbrechen(zs, n) : [zs];
            if (zs.length > n) warnungen.push('Übungszeile länger als ' + n + ' Zeichen umbrochen: „' + klar(zs).slice(0, 30) + '…“');
            if (!akt || luecke){ akt = {zeilen: [], abstand: akt ? lh * 0.6 : 0}; gruppen.push(akt); luecke = false; }
            teile.forEach(t => akt.zeilen.push(zeile(t)));
          }
        }
        infos[id] = {anschlaege: summe, zeilen: zahl};
        gruppen.forEach((g, k) => {
          const kopf = k === 0 && E.spaltenkopf && sp.an ? 3.2 : 0;
          einheiten.push({art: 'zeilen', block: id, h: g.zeilen.length * lh + kopf, kopf, zeilen: g.zeilen, abstand: k === 0 ? (kopf ? 2.5 : 3.5) : g.abstand, halten: false});
        });
      });
    });

    // Kopf und Fuß
    const logoM = doc.logo ? groessen(doc.logo) : null;
    const hatKopf = !!(doc.titel || doc.untertitel || doc.logo);
    const kopfH = !hatKopf ? 0 : Math.max(doc.logo ? 14 : 0, doc.untertitel ? 13 : 8);
    const fuss = (doc.fusszeile || []).map(str);
    const hatFuss = fuss.some(Boolean);
    const unten = H - (hatFuss ? 17 : 12);
    const start = p => (hatKopf && (p === 0 || E.kopfJedeSeite)) ? MT + kopfH + 6 : MT;

    // Seitenumbruch
    const seiten = [[]]; let y = start(0);
    for (const u of einheiten){
      let s = seiten[seiten.length - 1];
      const ab = s.length ? u.abstand : 0;
      if (s.length && y + ab + u.h > unten){
        const neu = []; // Überschriften/Balken am Seitenende mitnehmen
        while (s.length > 1 && s[s.length - 1].u.halten) neu.unshift(s.pop());
        seiten.push(neu.map(p => p)); s = seiten[seiten.length - 1];
        y = start(seiten.length - 1);
        s.forEach((p, k) => { if (k) y += p.u.abstand; p.y = y; y += p.u.h; });
      }
      const ab2 = s.length ? u.abstand : 0;
      if (y + ab2 + u.h > unten && !s.length && u.art === 'zeilen') warnungen.push('Eine Zeilengruppe ist höher als eine Seite.');
      y += ab2; s.push({u, y}); y += u.h;
    }
    if (seiten.length > 1 && !seiten[seiten.length - 1].length) seiten.pop();

    // Zeichnen
    const ausgabe = seiten.map((s, p) => {
      const hinten = [], vorne = [];
      // Kopf
      if (hatKopf && (p === 0 || E.kopfJedeSeite)){
        let tx = ML;
        if (doc.logo){
          const lh2 = 14, lw = Math.min(45, lh2 * logoM.w / logoM.h), lhh = lw * logoM.h / logoM.w;
          const lx = E.logoPos === 'rechts' ? W - MR - lw : ML;
          vorne.push({t: 'img', x: lx, y: MT + (14 - lhh) / 2, w: lw, h: lhh, src: doc.logo});
          if (E.logoPos !== 'rechts') tx = ML + lw + 4;
        }
        if (doc.titel) vorne.push({t: 'txt', fam: 'H', z: 16, c: '#1f2430', x: tx, y: MT + 6.3, runs: [{s: sauber(doc.titel), b: true}]});
        if (doc.untertitel) vorne.push({t: 'txt', fam: 'H', z: 10, c: '#333333', x: tx, y: MT + (doc.titel ? 12.2 : 6), runs: [{s: sauber(doc.untertitel), b: false}]});
        if (E.kopfLinie) vorne.push({t: 'l', x1: ML, y1: MT + kopfH + 2, x2: W - MR, y2: MT + kopfH + 2, c: '#333333', w: 0.3});
      }
      // Einheiten
      let lauf = null; const laeufe = [];
      for (const {u, y} of s){
        if (u.art === 'zeilen'){
          if (lauf && lauf.block === u.block) lauf.unten = y + u.h;
          else { lauf = {block: u.block, oben: y + u.kopf, unten: y + u.h}; laeufe.push(lauf); }
        } else lauf = null;
        if (u.art === 'balken'){
          const a = u.a;
          vorne.push({t: 'r', x: ML, y, w: W - ML - MR, h: u.h, c: E.balken});
          let bx = ML + 3;
          if (a.nummer){ vorne.push({t: 'txt', fam: 'H', z: 10, c: E.balkenText, x: bx, y: y + 5.4, runs: [{s: sauber(a.nummer), b: false}]}); bx = Math.max(ML + 30, bx + breite(sauber(a.nummer), 'H', 10) + 6); }
          const runs = [];
          if (a.titel) runs.push(...zuRuns(zeichenMitFett(sauber(a.titel)).map(z => ({ch: z.ch, b: !z.b}))));
          if (a.zusatz) runs.push({s: (a.titel ? ' – ' : '') + sauber(a.zusatz).replace(/\*\*/g, ''), b: false});
          if (runs.length) vorne.push({t: 'txt', fam: 'H', z: 10.5, c: E.balkenText, x: bx, y: y + 5.4, runs});
          if (a.bild){
            const m = groessen(a.bild), bh = 10, bw = Math.min(40, bh * m.w / m.h), bhh = bw * m.h / m.w;
            vorne.push({t: 'img', x: W - MR - 2 - bw, y: y + u.h / 2 - bhh / 2, w: bw, h: bhh, src: a.bild});
          }
        } else if (u.art === 'hzeilen'){
          u.zl.forEach((runs, k) => { if (runs.length) vorne.push({t: 'txt', fam: 'H', z: u.groesse, c: '#1f2430', x: ML, y: y + (k + 0.78) * u.zh, runs}); });
        } else {
          if (u.kopf) vorne.push({t: 'txt', fam: 'H', z: 7, c: E.farbeAnschlaege, x: sp.an[1] - breite('Anschläge', 'H', 7), y: y + 1.4, runs: [{s: 'Anschläge', b: false}]});
          u.zeilen.forEach((z, k) => {
            const bl = y + u.kopf + k * lh + lh * 0.74;
            vorne.push({t: 'txt', fam: 'C', z: pt, c: '#000000', x: textX, y: bl, runs: z.runs});
            if (sp.an){ const s2 = String(z.anz); vorne.push({t: 'txt', fam: 'H', z: 8, c: E.farbeAnschlaege, x: sp.an[1] - 0.8 - breite(s2, 'H', 8), y: bl, runs: [{s: s2, b: false}]}); }
            if (sp.zn){ const s2 = String(z.nr); vorne.push({t: 'txt', fam: 'H', z: 8.5, c: E.farbeZeilennr, x: sp.zn[1] - 0.8 - breite(s2, 'H', 8.5), y: bl, runs: [{s: s2, b: false}]}); }
          });
        }
      }
      // Kasten, Spaltengrund, Trennstrich je zusammenhängendem Lauf eines Blocks
      for (const l of laeufe){
        const o = l.oben - 1.3, h = l.unten - l.oben + 2.6;
        if (E.kasten) hinten.push({t: 'r', x: x, y: o, w: r - x, h, c: E.kasten});
        if (sp.an && E.grundAnschlaege) hinten.push({t: 'r', x: sp.an[0], y: o, w: sp.an[1] - sp.an[0], h, c: E.grundAnschlaege});
        if (sp.zn && E.grundZeilennr) hinten.push({t: 'r', x: sp.zn[0], y: o, w: sp.zn[1] - sp.zn[0], h, c: E.grundZeilennr});
        if (sp.an && E.trennstrich){ const tx = E.anschlaege === 'rechts' ? sp.an[0] - 1 : sp.an[1] + 1; hinten.push({t: 'l', x1: tx, y1: o, x2: tx, y2: o + h, c: '#333333', w: 0.25}); }
      }
      // Fuß
      if (hatFuss){
        const ersetze = t => sauber(t).replace(/\{seite\}/g, p + 1).replace(/\{seiten\}/g, seiten.length);
        if (E.fussLinie) vorne.push({t: 'l', x1: ML, y1: H - 13.5, x2: W - MR, y2: H - 13.5, c: '#555555', w: 0.2});
        fuss.forEach((t, k) => {
          if (!t) return;
          const s2 = ersetze(t), w2 = breite(s2, 'H', 8.5);
          const fx = k === 0 ? ML : k === 1 ? (W - w2) / 2 : W - MR - w2;
          vorne.push({t: 'txt', fam: 'H', z: 8.5, c: '#333333', x: fx, y: H - 9, runs: [{s: s2, b: false}]});
        });
      }
      return hinten.concat(vorne);
    });
    return {seiten: ausgabe, bloecke: infos, warnungen, maxZeichen};
  }

  /* ---------- SVG / HTML ---------- */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const FAM = {C: "'Courier New','Liberation Mono','Nimbus Mono PS',Courier,monospace", H: "Arial,'Liberation Sans',Helvetica,sans-serif"};
  const f2 = v => Math.round(v * 100) / 100;
  function svg(seite){
    let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297" width="210mm" height="297mm"><rect width="210" height="297" fill="#fff"/>';
    for (const o of seite){
      if (o.t === 'r') s += '<rect x="' + f2(o.x) + '" y="' + f2(o.y) + '" width="' + f2(o.w) + '" height="' + f2(o.h) + '" fill="' + esc(o.c) + '"/>';
      else if (o.t === 'l') s += '<line x1="' + f2(o.x1) + '" y1="' + f2(o.y1) + '" x2="' + f2(o.x2) + '" y2="' + f2(o.y2) + '" stroke="' + esc(o.c) + '" stroke-width="' + o.w + '"/>';
      else if (o.t === 'img') s += '<image x="' + f2(o.x) + '" y="' + f2(o.y) + '" width="' + f2(o.w) + '" height="' + f2(o.h) + '" href="' + esc(o.src) + '" preserveAspectRatio="xMidYMid meet"/>';
      else if (o.t === 'txt'){
        s += '<text x="' + f2(o.x) + '" y="' + f2(o.y) + '" font-family="' + esc(FAM[o.fam]) + '" font-size="' + f2(o.z * PT) + '" fill="' + esc(o.c) + '" xml:space="preserve" style="white-space:pre">';
        for (const r of o.runs) s += r.b ? '<tspan font-weight="bold">' + esc(r.s) + '</tspan>' : esc(r.s);
        s += '</text>';
      }
    }
    return s + '</svg>';
  }
  function html(doc, erg){
    return '<!doctype html>\n<html lang="de"><head><meta charset="utf-8"><title>' + esc(doc.titel || 'Abschrift') + '</title>\n<style>@page{size:A4;margin:0}html,body{margin:0;background:#888}' +
      'svg{display:block;width:210mm;height:297mm;margin:0 auto 8mm;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.3)}' +
      '@media print{html,body{background:#fff}svg{margin:0;box-shadow:none;break-after:page}svg:last-child{break-after:auto}}</style></head><body>\n' +
      erg.seiten.map(svg).join('\n') + '\n</body></html>\n';
  }

  /* ---------- PDF ---------- */
  function bild(src){
    return new Promise((ok, nein) => {
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth || 1, h = img.naturalHeight || 1, f = Math.min(1, 1600 / Math.max(w, h));
          const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * f)); c.height = Math.max(1, Math.round(h * f));
          const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
          const b64 = c.toDataURL('image/jpeg', 0.9).split(',')[1], bin = atob(b64), u = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
          ok({w: c.width, h: c.height, jpeg: u});
        } catch (e){ nein(new Error('Bild kann nicht eingebettet werden (fremde Quelle?).')); }
      };
      img.onerror = () => nein(new Error('Bild konnte nicht geladen werden.'));
      img.src = src;
    });
  }
  function farbe(c){
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c || '').trim()); if (!m) return '0 0 0';
    let h = m[1]; if (h.length === 3) h = h.replace(/./g, x => x + x);
    return [0, 2, 4].map(i => f2(parseInt(h.substr(i, 2), 16) / 255)).join(' ');
  }
  function pdf(erg, bilder){
    bilder = bilder || {};
    const fehlend = new Set();
    const pdfText = s => { let o = ''; for (const ch of s){ let c = code(ch); if (c < 0){ fehlend.add(ch); c = 63; } const z = String.fromCharCode(c); o += (z === '(' || z === ')' || z === '\\') ? '\\' + z : z; } return o; };
    const X = v => f2(v / PT), Y = v => f2((H - v) / PT);
    const FONT = {C0: '/F1', C1: '/F2', H0: '/F3', H1: '/F4'};
    const quellen = [...new Set(erg.seiten.flat().filter(o => o.t === 'img' && bilder[o.src]).map(o => o.src))];
    const bildNr = Object.fromEntries(quellen.map((s, i) => [s, i + 1]));
    const teile = []; let laenge = 0; const offs = [];
    const bytes = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };
    const put = x => { const b = typeof x === 'string' ? bytes(x) : x; teile.push(b); laenge += b.length; };
    const obj = (nr, inhalt) => { offs[nr] = laenge; put(nr + ' 0 obj\n'); (Array.isArray(inhalt) ? inhalt : [inhalt]).forEach(put); put('\nendobj\n'); };
    put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const nSeiten = erg.seiten.length, ersteSeite = 7 + quellen.length;
    const kids = erg.seiten.map((_, i) => (ersteSeite + 2 * i) + ' 0 R').join(' ');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + kids + '] /Count ' + nSeiten + ' >>');
    ['Courier', 'Courier-Bold', 'Helvetica', 'Helvetica-Bold'].forEach((f, i) => obj(3 + i, '<< /Type /Font /Subtype /Type1 /BaseFont /' + f + ' /Encoding /WinAnsiEncoding >>'));
    quellen.forEach((s, i) => {
      const b = bilder[s];
      obj(7 + i, ['<< /Type /XObject /Subtype /Image /Width ' + b.w + ' /Height ' + b.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + b.jpeg.length + ' >>\nstream\n', b.jpeg, '\nendstream']);
    });
    const xobj = quellen.length ? ' /XObject << ' + quellen.map((s, i) => '/Im' + (i + 1) + ' ' + (7 + i) + ' 0 R').join(' ') + ' >>' : '';
    erg.seiten.forEach((seite, i) => {
      let c = '';
      for (const o of seite){
        if (o.t === 'r') c += farbe(o.c) + ' rg ' + X(o.x) + ' ' + Y(o.y + o.h) + ' ' + X(o.w) + ' ' + X(o.h) + ' re f\n';
        else if (o.t === 'l') c += farbe(o.c) + ' RG ' + f2(o.w / PT) + ' w ' + X(o.x1) + ' ' + Y(o.y1) + ' m ' + X(o.x2) + ' ' + Y(o.y2) + ' l S\n';
        else if (o.t === 'img' && bildNr[o.src]) c += 'q ' + X(o.w) + ' 0 0 ' + X(o.h) + ' ' + X(o.x) + ' ' + Y(o.y + o.h) + ' cm /Im' + bildNr[o.src] + ' Do Q\n';
        else if (o.t === 'txt'){
          let x = o.x; c += 'BT ' + farbe(o.c) + ' rg\n';
          for (const r of o.runs){
            c += FONT[o.fam + (r.b ? 1 : 0)] + ' ' + o.z + ' Tf 1 0 0 1 ' + X(x) + ' ' + Y(o.y) + ' Tm (' + pdfText(r.s) + ') Tj\n';
            x += breite(r.s, o.fam, o.z, r.b);
          }
          c += 'ET\n';
        }
      }
      const nr = ersteSeite + 2 * i;
      obj(nr, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + f2(W / PT) + ' ' + f2(H / PT) + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >>' + xobj + ' >> /Contents ' + (nr + 1) + ' 0 R >>');
      obj(nr + 1, ['<< /Length ' + c.length + ' >>\nstream\n', c, '\nendstream']);
    });
    const anzahl = ersteSeite + 2 * nSeiten, xref = laenge;
    let x = 'xref\n0 ' + anzahl + '\n0000000000 65535 f \n';
    for (let i = 1; i < anzahl; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
    put(x + 'trailer\n<< /Size ' + anzahl + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    const out = new Uint8Array(laenge); let p = 0; for (const t of teile){ out.set(t, p); p += t.length; }
    out.fehlend = [...fehlend];
    return out;
  }

  /* ---------- Prompt ---------- */
  function prompt(o){
    o = Object.assign({titel: '10-Minuten-Abschrift', thema: '', anschlaege: 2500, niveau: '8. Klasse Realschule', art: 'text', buchstaben: '', abschnitte: 1, zeichen: 64}, o || {});
    const n = Math.max(1, Math.round(o.abschnitte) || 1), an = Math.max(100, Math.round(o.anschlaege) || 0);
    const z = Math.round(an / 1.06);
    const pro = n > 1 ? ' je Abschnitt' : '';
    const L = [];
    if (o.art === 'zeilen'){
      L.push('Erstelle Übungszeilen für Anfänger im Zehnfingerschreiben (' + o.niveau + ').');
      L.push('Überschrift des Blatts: „' + o.titel + '“');
      if (o.thema) L.push('Wortschatz / Thema: ' + o.thema);
      L.push('Erlaubte Zeichen: ' + (o.buchstaben ? 'nur die Buchstaben ' + o.buchstaben + ' (klein; groß nur, wenn ausdrücklich genannt), Leerzeichen, Punkt und Komma' : 'alle Buchstaben einer deutschen Tastatur, Leerzeichen, Punkt und Komma') + '.');
      L.push('Umfang: ' + n + ' Abschnitt(e), je Abschnitt etwa ' + Math.max(4, Math.round(an / o.zeichen / n)) + ' Zeilen.');
      L.push('Regeln:');
      L.push('- jede Zeile höchstens ' + o.zeichen + ' Zeichen, Zeilen mit „\\n“ trennen, nach 2 bis 3 Zeilen eine Leerzeile („\\n\\n“)');
      L.push('- vom Leichten zum Schweren: Griffübungen (z. B. „fgf fgf gfg“), dann Silben, dann echte deutsche Wörter, am Ende kurze Sätze');
      L.push('- nur echte, unverfängliche Wörter, keine Namen von Personen oder Marken');
      L.push('- vor jeder Stufe darf eine Zwischenüberschrift stehen (Block "zwischen"), z. B. „Wortübungen“');
    } else {
      L.push('Schreibe einen Übungstext für eine Abschrift im Zehnfingerschreiben (' + o.niveau + ').');
      L.push('Überschrift des Blatts: „' + o.titel + '“');
      if (o.thema) L.push('Thema / Schwerpunkt: ' + o.thema);
      L.push('Umfang: ' + (n > 1 ? n + ' Abschnitte mit je einem eigenen Text, ' : '') + 'etwa ' + an + ' Anschläge' + pro + '. Gezählt wird jede Taste: Ein Großbuchstabe zählt 2 (Umschalttaste), jedes Zeilenende 1. Das sind ungefähr ' + z + ' Zeichen einschließlich Leerzeichen' + pro + '.');
      L.push('Regeln für den Text:');
      L.push('- zusammenhängender, sachlich richtiger Fließtext in ganzen Sätzen, für ' + o.niveau + ' verständlich und interessant');
      L.push('- keine Aufzählungen, keine Überschriften im Text, keine Silbentrennung, keine Emojis, keine Zeilenumbrüche innerhalb eines Absatzes');
      L.push('- nur Zeichen einer deutschen Tastatur; Zahlen sparsam, typografische Anführungszeichen „…“ und der Gedankenstrich – sind erlaubt');
      L.push('- Absätze mit einer Leerzeile trennen („\\n\\n“), ein Absatz etwa 4 bis 8 Sätze');
      L.push('- nenne keine realen Privatpersonen');
    }
    L.push('');
    L.push('Antworte ausschließlich mit gültigem JSON in genau diesem Format, ohne Erklärungen davor oder danach:');
    const bsp = [];
    for (let i = 0; i < Math.min(n, 2); i++){
      bsp.push({nummer: 'Übung ' + (i + 1), titel: '…', zusatz: '',
        bloecke: o.art === 'zeilen'
          ? [{art: 'zwischen', text: 'Griffübungen'}, {art: 'zeilen', text: '… Zeile 1\n… Zeile 2\n\n… Zeile 3'}]
          : [{art: 'info', text: 'Erfasse den Text als Fließtext (10 Minuten).'}, {art: 'text', text: 'Erster Absatz …\n\nZweiter Absatz …'}]});
    }
    L.push(JSON.stringify({format: 'abschrift/1', titel: o.titel, abschnitte: bsp}, null, 2));
    if (n > 2) L.push('(insgesamt ' + n + ' Einträge in „abschnitte“)');
    return L.join('\n');
  }

  window.Abschrift = {STANDARD, normalisiere, leer, anschlaege, setzen, svg, html, bild, pdf, prompt};
})();
