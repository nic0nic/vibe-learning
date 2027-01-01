/* Vektorgrafik-Editor: Rechenkern (window.VektorKern, in Node auch module.exports)
   ==============================================================================
   Datenmodell, Geometrie, Gruppen, Pfade, SVG schreiben und lesen. Ohne DOM lauffähig,
   außer svgLesen (DOMParser) und textMessen (misst ohne Browser nur ungefähr).
   Beschreibung des Datenmodells: notizen/vektor-vertrag.md.

   Festlegungen
   - Winkel in Grad, im Uhrzeigersinn. Matrix [a,b,c,d,e,f] wie in SVG.
   - obj.m bildet die Geometrie in das Koordinatensystem der Eltern ab. Gedrehte Objekte drehen sich um
     ihre Mitte, x/y/b/h sind also die Maße des ungedrehten Objekts an derselben Stelle.
     Gruppen und Linien behalten die Identität (Gruppen geben weiter, Linien rechnen alles ein).
   - vieleck: winkel 0 = erste Ecke zeigt nach oben; innen = Innenradius / radius (nur bei stern).
   - text: y ist die Grundlinie der ersten Zeile, Zeilenabstand 1,25 * groesse.
   - Verlauf linear: winkel 0 = von links nach rechts, 90 = von oben nach unten.
   - Zwei Felder kommen nur aus eingelesenem SVG: text.zeilenabstand (Faktor, falls nicht 1,25) und
     pfad.regel:'evenodd' (Löcher unabhängig von der Zeichenrichtung).
   - bild.vorlage:true kennzeichnet ein Bild zum Nachzeichnen. docPruefen behält es; weggelassen wird es
     erst vom Editor beim Speichern als SVG und beim Rendern (ohneVorlage in vektor-editor.js).

   Anlegen      neuesDoc(b,h)  neuesObjekt(typ,werte)  neueEbene(name)  kopie(obj)  klonen(wert)  neueId(vorsatz)
                docPruefen(json|text) -> Doc   baut fremde Projekte neu auf, nur bekannte Felder; wirft Error
   Suchen       finden(doc,id) -> {obj,eltern,liste,index,ebene}|null    alle(doc) -> [Obj] (auch in Gruppen)
   Rechnen      matrix.mal(a,b) (erst b, dann a)  invers  punkt -> [x,y]  verschieben  drehen  skalieren  gleich
                transformieren(obj,m,{konturMit})   m gilt im System der Eltern
                weltTransformieren(doc,id,m,{konturMit})   dasselbe in Blattkoordinaten, auch in Gruppen
                weltMatrix(doc,id) Geometrie -> Blatt (mit obj.m)    elternMatrix(doc,id) ohne obj.m
                setzen(obj,{b:50,…})   Geometrie ändern, gedreht wird weiter um die (neue) Mitte
   Messen       kasten(obj|objs,{mitKontur}) -> {x,y,b,h}|null (null: nichts da), im System der Eltern
                kastenWelt(doc,ids,{mitKontur})  in Blattkoordinaten
                rahmen(obj) -> {x,y,b,h,m}  mitgedrehter Kasten für die Griffe
                drehwinkel(obj)  textMessen(obj) -> {x,y,b,h,zeilen}  bildGroesse(dataURL) -> {b,h}|null
                treffer(doc,x,y,toleranz,{tief}|{in:gruppenId}) -> id|null   tief: innerstes Objekt,
                in: direktes Kind dieser Gruppe       imRahmen(doc,{x,y,b,h}) -> [id]
   Ordnen       gruppieren  aufloesen  ordnen  ausrichten  verteilen  loeschen
   Pfade        inPfad(obj) -> Pfad mit gleicher id, null bei text/bild/gruppe
                knotenEinfuegen(obj,teil,nach,t) -> Index   knotenLoeschen(obj,teil,i) -> false, wenn nichts übrig ist
                knotenArt(obj,teil,i,'eck'|'glatt')  'eck' entfernt die Griffe
                knotenVerschieben(obj,teil,i,dx,dy)  griffSetzen(obj,teil,i,'ein'|'aus',x,y)  (Geometrie-Koordinaten)
                naechsteStelle(obj,x,y)   x,y und Ergebnis im System der Eltern (nach obj.m)
                freihand(punkte [[x,y]]|[{x,y}], glaettung) -> teile   glaettung = erlaubte Abweichung in px (Standard 2)
   SVG          svg(doc,{auswahl,einrueckung,huelle,ausschnitt:{x,y,b,h},breite,hoehe,ids,kurz})
                  auswahl schneidet auf die Auswahl zu (ohne Hintergrund); ids schreibt data-id;
                  kurz kürzt Bilddaten (nur zum Anzeigen)
                objektSvg(obj,{einrueckung,ids,kurz})   Verlauf und Pfeil stehen als <defs> davor
                svgLesen(text) -> {doc,hinweise}   Positivliste, fremde Teile werden nie in die Seite gehängt
*/
(function (wurzel) {
'use strict';

var NS = 'http://www.w3.org/2000/svg';
var EINS = [1, 0, 0, 1, 0, 0];
var KAPPA = 0.5522847498;
var ZEILE = 1.25;
var GRENZE = { zahl: 1e7, blatt: 20000, tiefe: 50, objekte: 20000, punkte: 300000, text: 20000, ebenen: 300, datei: 40e6, bild: 30e6 };
var NAMEN = { rechteck: 'Rechteck', ellipse: 'Ellipse', linie: 'Linie', vieleck: 'Vieleck', pfad: 'Pfad', text: 'Text', bild: 'Bild', gruppe: 'Gruppe' };

function standardName(o) { return o.typ === 'vieleck' && o.stern ? 'Stern' : NAMEN[o.typ]; }

/* ---------- Matrix ---------- */
function mal(p, q) {
  return [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3],
    p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]];
}
function det(m) { return m[0] * m[3] - m[1] * m[2]; }
function invers(m) {
  var d = det(m);
  if (!d || !isFinite(d)) return EINS.slice();
  return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d];
}
function punkt(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
function verschieben(dx, dy) { return [1, 0, 0, 1, dx, dy]; }
/** lineare Matrix so ergänzen, dass der Punkt (x|y) liegen bleibt */
function umPunkt(a, b, c, d, x, y) { return [a, b, c, d, x - a * x - c * y, y - b * x - d * y].map(glatt9); }
function drehen(grad, cx, cy) {
  var w = grad * Math.PI / 180, c = glatt9(Math.cos(w)), s = glatt9(Math.sin(w));
  return umPunkt(c, s, -s, c, cx || 0, cy || 0);
}
function skalieren(sx, sy, cx, cy) { return umPunkt(sx, 0, 0, sy == null ? sx : sy, cx || 0, cy || 0); }
function gleich(p, q) {
  q = q || EINS;
  for (var i = 0; i < 6; i++) if (Math.abs(p[i] - q[i]) > (i < 4 ? 1e-9 : 1e-7)) return false;
  return true;
}
/** Rechenreste wie 6e-17 oder 0,9999999999 wegnehmen */
function glatt9(v) { var r = Math.round(v); return Math.abs(v - r) < 1e-10 ? r + 0 : v; }
function r6(v) { return Math.round(v * 1e6) / 1e6 + 0; }

/** m = Drehung * [[sx,k],[0,sy]]; bei Spiegelung wird die Drehung zwischen -90 und 90 Grad gewählt */
function zerlegen(m) {
  var sx = Math.hypot(m[0], m[1]), c = m[0] / sx, s = m[1] / sx;
  var k = m[2] * c + m[3] * s, sy = m[3] * c - m[2] * s;
  if (sy < 0 && (c < -1e-9 || (Math.abs(c) <= 1e-9 && s < 0))) { c = -c; s = -s; sx = -sx; k = -k; sy = -sy; }
  if (Math.abs(k) < 1e-7 * (Math.abs(sx) + Math.abs(sy))) k = 0;
  return { c: glatt9(c), s: glatt9(s), sx: sx, k: k, sy: sy };
}
/** Drehung mal [[a,k],[0,d]] um den Punkt w */
function ausTeilen(z, a, k, d, w) {
  return umPunkt(z.c * a, z.s * a, z.c * k - z.s * d, z.s * k + z.c * d, w[0], w[1]);
}

/* ---------- Anlegen ---------- */
var laufend = 0;
function neueId(vorsatz) {
  laufend = (laufend + 1) % 1296;
  return (vorsatz || 'o') + Math.random().toString(36).slice(2, 8) + laufend.toString(36);
}
function klonen(w) {
  if (Array.isArray(w)) return w.map(klonen);
  if (w && typeof w === 'object') { var n = {}; Object.keys(w).forEach(function (k) { n[k] = klonen(w[k]); }); return n; }
  return w;
}
function neueEbene(name) {
  return { id: neueId('e'), name: name || 'Ebene', sichtbar: true, gesperrt: false, deckkraft: 1, objekte: [] };
}
function neuesDoc(b, h) {
  return { format: 'vektor/1', name: 'Grafik', b: b || 800, h: h || 600, hintergrund: null, aktiv: 0, ebenen: [neueEbene('Ebene 1')] };
}
var FORMEN = {
  rechteck: { x: 0, y: 0, b: 100, h: 60, r: 0 },
  ellipse: { cx: 50, cy: 50, rx: 50, ry: 50 },
  linie: { x1: 0, y1: 0, x2: 100, y2: 0, pfeilAnfang: false, pfeilEnde: false },
  vieleck: { cx: 50, cy: 50, radius: 50, zacken: 5, stern: false, innen: 0.5, winkel: 0 },
  pfad: { teile: [], pfeilAnfang: false, pfeilEnde: false },
  text: { x: 0, y: 0, text: '', groesse: 24, schrift: 'Arial, sans-serif', fett: false, kursiv: false, anker: 'links' },
  bild: { x: 0, y: 0, b: 100, h: 100, daten: '' },
  gruppe: { kinder: [] }
};
function neuesObjekt(typ, werte) {
  if (!FORMEN.hasOwnProperty(typ)) throw new Error('Unbekannte Form: ' + typ);
  var flaeche = typ === 'rechteck' || typ === 'ellipse' || typ === 'vieleck';
  var o = { id: neueId(), typ: typ, name: '', sichtbar: true, gesperrt: false, deckkraft: 1, m: EINS.slice(),
    fuellung: flaeche ? '#8ecae6' : typ === 'text' ? '#000000' : null,
    kontur: flaeche || typ === 'linie' || typ === 'pfad' ? '#1d3557' : null,
    konturbreite: typ === 'text' ? 1 : 2, strich: '', enden: 'stumpf', ecken: 'spitz' };
  Object.assign(o, klonen(FORMEN[typ]), klonen(werte || {}));
  o.typ = typ;
  if (!o.name) o.name = standardName(o);
  return o;
}
function kopie(obj) {
  var n = klonen(obj);
  (function neu(o) { o.id = neueId(); if (o.kinder) o.kinder.forEach(neu); })(n);
  return n;
}

/* ---------- Prüfen fremder Projekte ---------- */
function zahl(v, sonst, min, max) {
  if (typeof v !== 'number' || !isFinite(v)) return sonst;
  return Math.min(max == null ? GRENZE.zahl : max, Math.max(min == null ? -GRENZE.zahl : min, v));
}
function farbe(v, sonst) {
  if (typeof v === 'string') {
    if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(v)) return ('#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3]).toLowerCase();
  }
  return sonst === undefined ? null : sonst;
}
function fuellungPruefen(f) {
  if (f && typeof f === 'object' && (f.art === 'linear' || f.art === 'radial'))
    return { art: f.art, von: farbe(f.von, '#ffffff'), nach: farbe(f.nach, '#000000'), winkel: zahl(f.winkel, 0) };
  return farbe(f);
}
/** Zeichen, die in XML verboten sind, entfernen; Länge begrenzen */
function zeichen(v, max) {
  if (typeof v !== 'string') return '';
  return v.slice(0, max).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g, function (p) { return p.length === 2 ? p : ''; });
}
function schriftPruefen(v) {
  var s = zeichen(v, 200).replace(/["'<>&;:{}()\\/@\n\r\t]/g, '').trim();
  return s || 'sans-serif';
}
function bilddaten(v) {
  if (typeof v !== 'string' || v.length > GRENZE.bild) return null;
  var k = /^data:image\/(png|jpe?g|webp|gif);base64,/i.exec(v.slice(0, 40));
  if (!k) return null;
  var rest = v.slice(k[0].length).replace(/\s+/g, '');
  if (!rest || /[^A-Za-z0-9+/=]/.test(rest)) return null;
  return 'data:image/' + k[1].toLowerCase().replace('jpg', 'jpeg') + ';base64,' + rest;
}
function matrixPruefen(m) {
  if (!Array.isArray(m) || m.length !== 6) return EINS.slice();
  for (var i = 0; i < 6; i++) if (typeof m[i] !== 'number' || !isFinite(m[i]) || Math.abs(m[i]) > GRENZE.zahl) return EINS.slice();
  return Math.abs(det(m)) < 1e-9 ? EINS.slice() : m.slice();
}
function istZahl(v) { return typeof v === 'number' && isFinite(v); }
function griffPruefen(g) { return Array.isArray(g) && g.length === 2 && istZahl(g[0]) && istZahl(g[1]) ? [zahl(g[0]), zahl(g[1])] : null; }

function docPruefen(json) {
  if (typeof json === 'string') {
    try { json = JSON.parse(json); } catch (e) { throw new Error('Die Datei ist kein lesbares Projekt.'); }
  }
  if (!json || typeof json !== 'object' || json.format !== 'vektor/1') throw new Error('Das ist kein Projekt aus dem Vektorgrafik-Editor.');
  if (!Array.isArray(json.ebenen) || !json.ebenen.length) throw new Error('Im Projekt fehlen die Ebenen.');
  if (json.ebenen.length > GRENZE.ebenen) throw new Error('Das Projekt hat zu viele Ebenen.');
  if (!(zahl(json.b, 0) > 0) || !(zahl(json.h, 0) > 0)) throw new Error('Im Projekt fehlt die Blattgröße.');
  var ids = Object.create(null), anzahl = 0, punkte = 0;
  function id(v, vorsatz) {
    var n = typeof v === 'string' && /^[A-Za-z][\w-]{0,40}$/.test(v) && !ids[v] ? v : neueId(vorsatz);
    ids[n] = true;
    return n;
  }
  function objekt(q, tiefe) {
    if (!q || typeof q !== 'object' || typeof q.typ !== 'string' || !FORMEN.hasOwnProperty(q.typ)) return null;
    if (tiefe > GRENZE.tiefe) throw new Error('Die Gruppen im Projekt sind zu tief verschachtelt.');
    if (++anzahl > GRENZE.objekte) throw new Error('Das Projekt hat zu viele Objekte.');
    var typ = q.typ, o = { id: id(q.id, 'o'), typ: typ };
    o.name = zeichen(q.name, 200);
    o.sichtbar = q.sichtbar !== false;
    o.gesperrt = q.gesperrt === true;
    o.deckkraft = zahl(q.deckkraft, 1, 0, 1);
    o.m = matrixPruefen(q.m);
    o.fuellung = typ === 'linie' ? null : fuellungPruefen(q.fuellung);
    o.kontur = farbe(q.kontur);
    o.konturbreite = zahl(q.konturbreite, 1, 0, 10000);
    o.strich = q.strich === 'gestrichelt' || q.strich === 'gepunktet' ? q.strich : '';
    o.enden = q.enden === 'rund' ? 'rund' : 'stumpf';
    o.ecken = q.ecken === 'rund' ? 'rund' : 'spitz';
    if (typ === 'rechteck' || typ === 'bild') {
      o.x = zahl(q.x, 0); o.y = zahl(q.y, 0); o.b = zahl(q.b, 0, 0); o.h = zahl(q.h, 0, 0);
      if (typ === 'rechteck') o.r = zahl(q.r, 0, 0);
      else { o.daten = bilddaten(q.daten); if (!o.daten) return null; }
    } else if (typ === 'ellipse') {
      o.cx = zahl(q.cx, 0); o.cy = zahl(q.cy, 0); o.rx = zahl(q.rx, 0, 0); o.ry = zahl(q.ry, 0, 0);
    } else if (typ === 'linie') {
      ['x1', 'y1', 'x2', 'y2'].forEach(function (k) { o[k] = zahl(q[k], 0); });
    } else if (typ === 'vieleck') {
      o.cx = zahl(q.cx, 0); o.cy = zahl(q.cy, 0); o.radius = zahl(q.radius, 0, 0);
      o.zacken = Math.round(zahl(q.zacken, 5, 3, 200)); o.stern = q.stern === true;
      o.innen = zahl(q.innen, 0.5, 0, 1); o.winkel = zahl(q.winkel, 0);
    } else if (typ === 'text') {
      o.x = zahl(q.x, 0); o.y = zahl(q.y, 0);
      o.text = zeichen(q.text, GRENZE.text).replace(/\r\n?/g, '\n').replace(/\t/g, ' ');
      o.groesse = zahl(q.groesse, 24, 0.01, 20000); o.schrift = schriftPruefen(q.schrift);
      o.fett = q.fett === true; o.kursiv = q.kursiv === true;
      o.anker = q.anker === 'mitte' || q.anker === 'rechts' ? q.anker : 'links';
      if (istZahl(q.zeilenabstand)) o.zeilenabstand = zahl(q.zeilenabstand, ZEILE, 0.1, 20);
    } else if (typ === 'pfad') {
      o.teile = [];
      (Array.isArray(q.teile) ? q.teile : []).forEach(function (t) {
        if (!t || !Array.isArray(t.punkte)) return;
        var ps = [];
        t.punkte.forEach(function (p) {
          if (!p || !istZahl(p.x) || !istZahl(p.y)) return;
          if (++punkte > GRENZE.punkte) throw new Error('Das Projekt hat zu viele Knoten.');
          ps.push({ x: zahl(p.x), y: zahl(p.y), ein: griffPruefen(p.ein), aus: griffPruefen(p.aus), art: p.art === 'glatt' ? 'glatt' : 'eck' });
        });
        if (ps.length) o.teile.push({ zu: t.zu === true, punkte: ps });
      });
      if (!o.teile.length) return null;
      if (q.regel === 'evenodd') o.regel = 'evenodd';
    } else {
      o.kinder = (Array.isArray(q.kinder) ? q.kinder : []).map(function (k) { return objekt(k, tiefe + 1); }).filter(Boolean);
      if (!o.kinder.length) return null;
      if (!gleich(o.m)) gruppeEinrechnen(o);
    }
    if (typ === 'bild' && q.vorlage === true) o.vorlage = true;
    if (typ === 'linie' || typ === 'pfad') { o.pfeilAnfang = q.pfeilAnfang === true; o.pfeilEnde = q.pfeilEnde === true; }
    if (!o.name) o.name = standardName(o);
    return o;
  }
  var doc = { format: 'vektor/1', name: zeichen(json.name, 200) || 'Grafik', b: zahl(json.b, 800, 1, GRENZE.blatt), h: zahl(json.h, 600, 1, GRENZE.blatt),
    hintergrund: farbe(json.hintergrund), aktiv: 0, ebenen: [] };
  json.ebenen.forEach(function (e, i) {
    if (!e || typeof e !== 'object') return;
    doc.ebenen.push({ id: id(e.id, 'e'), name: zeichen(e.name, 200) || 'Ebene ' + (i + 1), sichtbar: e.sichtbar !== false, gesperrt: e.gesperrt === true,
      deckkraft: zahl(e.deckkraft, 1, 0, 1), objekte: (Array.isArray(e.objekte) ? e.objekte : []).map(function (o) { return objekt(o, 1); }).filter(Boolean) });
  });
  if (!doc.ebenen.length) throw new Error('Im Projekt fehlen die Ebenen.');
  doc.aktiv = Math.round(zahl(json.aktiv, 0, 0, doc.ebenen.length - 1));
  return doc;
}

/* ---------- Suchen ---------- */
/** Weg von der äußersten Gruppe bis zum Objekt, samt Ebene */
function weg(doc, id) {
  function suche(liste) {
    for (var i = 0; i < liste.length; i++) {
      if (liste[i].id === id) return [{ obj: liste[i], liste: liste, index: i }];
      if (liste[i].kinder) { var w = suche(liste[i].kinder); if (w) { w.unshift({ obj: liste[i], liste: liste, index: i }); return w; } }
    }
    return null;
  }
  for (var e = 0; e < doc.ebenen.length; e++) { var w = suche(doc.ebenen[e].objekte); if (w) { w.ebene = doc.ebenen[e]; return w; } }
  return [];
}
function finden(doc, id) {
  var w = weg(doc, id), l = w.length;
  return l ? { obj: w[l - 1].obj, eltern: l > 1 ? w[l - 2].obj : null, liste: w[l - 1].liste, index: w[l - 1].index, ebene: w.ebene } : null;
}
function alle(doc) {
  var aus = [];
  function sammle(o) { aus.push(o); if (o.kinder) o.kinder.forEach(sammle); }
  doc.ebenen.forEach(function (e) { e.objekte.forEach(sammle); });
  return aus;
}
function kette(teile) { return teile.reduce(function (m, w) { return mal(m, w.obj.m); }, EINS.slice()); }
function weltMatrix(doc, id) { return kette(weg(doc, id)); }
function elternMatrix(doc, id) { return kette(weg(doc, id).slice(0, -1)); }

/* ---------- Formen als Kurven ---------- */
function ecke(x, y) { return { x: x, y: y, ein: null, aus: null, art: 'eck' }; }
function vieleckEcken(o) {
  var n = o.stern ? o.zacken * 2 : o.zacken, aus = [];
  for (var i = 0; i < n; i++) {
    var w = (o.winkel + 360 * i / n) * Math.PI / 180, r = o.stern && i % 2 ? o.radius * o.innen : o.radius;
    aus.push([o.cx + r * Math.sin(w), o.cy - r * Math.cos(w)]);
  }
  return aus;
}
/** Vieleck mit eingerechneter Verzerrung: {punkte, m}, m enthält nur noch die Drehung */
function vieleckFertig(o) {
  var z = zerlegen(o.m), w = punkt(o.m, o.cx, o.cy);
  return { m: ausTeilen(z, 1, 0, 1, w), punkte: vieleckEcken(o).map(function (p) {
    var x = p[0] - o.cx, y = p[1] - o.cy;
    return [w[0] + z.sx * x + z.k * y, w[1] + z.sy * y];
  }) };
}
function teileVon(o) {
  if (o.typ === 'pfad') return o.teile;
  if (o.typ === 'linie') return [{ zu: false, punkte: [ecke(o.x1, o.y1), ecke(o.x2, o.y2)] }];
  if (o.typ === 'vieleck') return [{ zu: true, punkte: vieleckEcken(o).map(function (p) { return ecke(p[0], p[1]); }) }];
  if (o.typ === 'ellipse') {
    var x = o.cx, y = o.cy, a = o.rx, b = o.ry, ka = a * KAPPA, kb = b * KAPPA;
    return [{ zu: true, punkte: [
      { x: x, y: y - b, ein: [x - ka, y - b], aus: [x + ka, y - b], art: 'glatt' },
      { x: x + a, y: y, ein: [x + a, y - kb], aus: [x + a, y + kb], art: 'glatt' },
      { x: x, y: y + b, ein: [x + ka, y + b], aus: [x - ka, y + b], art: 'glatt' },
      { x: x - a, y: y, ein: [x - a, y + kb], aus: [x - a, y - kb], art: 'glatt' }] }];
  }
  if (o.typ === 'rechteck') {
    var l = o.x, t = o.y, r = o.x + o.b, u = o.y + o.h, e = Math.min(o.r || 0, o.b / 2, o.h / 2), k = e * (1 - KAPPA);
    if (!(e > 0)) return [{ zu: true, punkte: [ecke(l, t), ecke(r, t), ecke(r, u), ecke(l, u)] }];
    var p = function (px, py, ein, aus) { return { x: px, y: py, ein: ein, aus: aus, art: 'eck' }; };
    var ps = [p(l + e, t, [l + k, t], null), p(r - e, t, null, [r - k, t]), p(r, t + e, [r, t + k], null), p(r, u - e, null, [r, u - k]),
      p(r - e, u, [r - k, u], null), p(l + e, u, null, [l + k, u]), p(l, u - e, [l, u - k], null), p(l, t + e, null, [l, t + k])];
    return [{ zu: true, punkte: ps.filter(function (q, i) { // bei ganz runden Seiten fallen zwei Knoten zusammen
      var n = ps[(i + 1) % 8];
      if (i % 2 === 0 && Math.abs(q.x - n.x) < 1e-9 && Math.abs(q.y - n.y) < 1e-9) { n.ein = q.ein; n.art = 'glatt'; return false; }
      return true;
    }) }];
  }
  return [];
}
/** Kurvenstücke eines Teils: f(p0, griff, griff, p3, index, gerade) */
function stuecke(teil, f) {
  var ps = teil.punkte, n = ps.length;
  for (var i = 0; i < (teil.zu && n > 1 ? n : n - 1); i++) {
    var p = ps[i], q = ps[(i + 1) % n];
    f([p.x, p.y], p.aus || [p.x, p.y], q.ein || [q.x, q.y], [q.x, q.y], i, !p.aus && !q.ein);
  }
}
function bez(a, b, c, d, t) { var s = 1 - t; return s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d; }
function bezP(s, t) { return [bez(s[0][0], s[1][0], s[2][0], s[3][0], t), bez(s[0][1], s[1][1], s[2][1], s[3][1], t)]; }
/** Randwerte einer Kurve in einer Richtung */
function extreme(a, b, c, d, f) {
  f(a); f(d);
  var A = -a + 3 * b - 3 * c + d, B = 2 * (a - 2 * b + c), C = b - a, ts = [];
  if (Math.abs(A) < 1e-9) { if (Math.abs(B) > 1e-12) ts.push(-C / B); }
  else { var w = B * B - 4 * A * C; if (w >= 0) { w = Math.sqrt(w); ts.push((-B + w) / (2 * A), (-B - w) / (2 * A)); } }
  ts.forEach(function (t) { if (t > 0 && t < 1) f(bez(a, b, c, d, t)); });
}

/* ---------- Kästen ---------- */
function Grenzen() { this.l = this.o = Infinity; this.r = this.u = -Infinity; }
Grenzen.prototype.px = function (x) { if (x < this.l) this.l = x; if (x > this.r) this.r = x; };
Grenzen.prototype.py = function (y) { if (y < this.o) this.o = y; if (y > this.u) this.u = y; };
Grenzen.prototype.p = function (p) { this.px(p[0]); this.py(p[1]); };
Grenzen.prototype.kasten = function () {
  if (!(this.r >= this.l)) return null;
  return { x: glatt9(this.l), y: glatt9(this.o), b: glatt9(this.r - this.l), h: glatt9(this.u - this.o) };
};
function hatKontur(o) { return !!o.kontur && o.konturbreite > 0 && o.typ !== 'bild' && o.typ !== 'gruppe'; }
/** Pfeile gibt es nur an offenen Linien */
function hatPfeil(o) { return o.typ === 'linie' || (o.typ === 'pfad' && o.teile.length > 0 && !o.teile[0].zu && !o.teile[o.teile.length - 1].zu); }
function richtung(a, b) { var l = Math.hypot(b[0] - a[0], b[1] - a[1]); return l > 1e-9 ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l] : null; }
/** Richtung am Anfang bzw. Ende eines Kurvenstücks, auch wenn Griffe auf dem Knoten liegen */
function tangente(s, ende) {
  return ende ? richtung(s[2], s[3]) || richtung(s[1], s[3]) || richtung(s[0], s[3]) : richtung(s[0], s[1]) || richtung(s[0], s[2]) || richtung(s[0], s[3]);
}
function kastenIn(o, m, mitKontur, g) {
  if (o.typ === 'gruppe') { o.kinder.forEach(function (k) { kastenIn(k, mal(m, k.m), mitKontur, g); }); return; }
  var breite = mitKontur && hatKontur(o) ? o.konturbreite : 0, w = breite / 2;
  if (o.typ === 'vieleck') { // wie gezeichnet: Verzerrung steckt in den Punkten, nicht in der Kontur
    var v = vieleckFertig(Object.assign({}, o, { m: m }));
    m = v.m;
    o = { typ: 'pfad', teile: [{ zu: true, punkte: v.punkte.map(function (p) { return ecke(p[0], p[1]); }) }], ecken: o.ecken };
  }
  var mx = w * Math.hypot(m[0], m[2]), my = w * Math.hypot(m[1], m[3]);
  function rand(p) { g.px(p[0] - mx); g.px(p[0] + mx); g.py(p[1] - my); g.py(p[1] + my); }
  if (o.typ === 'ellipse') {
    var c = punkt(m, o.cx, o.cy), ex = Math.hypot(m[0] * o.rx, m[2] * o.ry), ey = Math.hypot(m[1] * o.rx, m[3] * o.ry);
    rand([c[0] - ex, c[1] - ey]); rand([c[0] + ex, c[1] + ey]);
    return;
  }
  if (o.typ === 'text' || o.typ === 'bild') {
    var k = o.typ === 'text' ? textMessen(o) : o;
    [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(function (e) { rand(punkt(m, k.x + e[0] * k.b, k.y + e[1] * k.h)); });
    return;
  }
  var teile = teileVon(o), erstes = null, letztes = null;
  teile.forEach(function (teil) {
    var liste = [];
    if (teil.punkte.length === 1) rand(punkt(m, teil.punkte[0].x, teil.punkte[0].y));
    stuecke(teil, function (a, b, c, d) {
      var A = punkt(m, a[0], a[1]), B = punkt(m, b[0], b[1]), C = punkt(m, c[0], c[1]), D = punkt(m, d[0], d[1]);
      extreme(A[0], B[0], C[0], D[0], function (x) { g.px(x - mx); g.px(x + mx); });
      extreme(A[1], B[1], C[1], D[1], function (y) { g.py(y - my); g.py(y + my); });
      if (w) { letztes = [a, b, c, d]; erstes = erstes || letztes; liste.push(letztes); }
    });
    if (!w || o.ecken === 'rund') return;
    liste.forEach(function (s, i) { // Spitzen der Ecken (SVG: bis zum Vierfachen der Breite)
      var n = liste[i + 1] || (teil.zu ? liste[0] : null), u = n && tangente(s, true), v = n && tangente(n, false);
      if (!u || !v) return;
      var sin = Math.sqrt(Math.max(0, (1 + u[0] * v[0] + u[1] * v[1]) / 2)), l = Math.hypot(u[0] - v[0], u[1] - v[1]);
      if (sin * 4 < 1 || l < 1e-9) return;
      g.p(punkt(m, s[3][0] + (u[0] - v[0]) / l * w / sin, s[3][1] + (u[1] - v[1]) / l * w / sin));
    });
  });
  if (w && hatPfeil(o)) {
    var spitze = function (p, r) { // Maße passend zum <marker>: 4 Konturbreiten groß, Bezug bei 7/10
      if (r) [[1.2, 0], [-2.8, 2], [-2.8, -2]].forEach(function (q) {
        g.p(punkt(m, p[0] + (r[0] * q[0] - r[1] * q[1]) * breite, p[1] + (r[1] * q[0] + r[0] * q[1]) * breite));
      });
    };
    var ra = erstes && tangente(erstes, false);
    if (o.pfeilAnfang && ra) spitze(erstes[0], [-ra[0], -ra[1]]);
    if (o.pfeilEnde && letztes) spitze(letztes[3], tangente(letztes, true));
  }
}
function kasten(objs, opt) {
  var g = new Grenzen();
  [].concat(objs).forEach(function (o) { if (o) kastenIn(o, o.m, opt && opt.mitKontur, g); });
  return g.kasten();
}
function kastenWelt(doc, ids, opt) {
  var g = new Grenzen();
  [].concat(ids).forEach(function (id) { var w = weg(doc, id); if (w.length) kastenIn(w[w.length - 1].obj, kette(w), opt && opt.mitKontur, g); });
  return g.kasten();
}
function rahmen(o) {
  var g = new Grenzen(), m = o.m;
  if (o.typ === 'vieleck') { var v = vieleckFertig(o); m = v.m; v.punkte.forEach(function (p) { g.p(p); }); }
  else kastenIn(o, EINS, false, g);
  var k = g.kasten() || { x: 0, y: 0, b: 0, h: 0 };
  k.m = m.slice();
  return k;
}
function drehwinkel(o) { var z = zerlegen(o.m); return r6(Math.atan2(z.s, z.c) * 180 / Math.PI); }

/* ---------- Text messen ---------- */
var messStift = null, messSpeicher = Object.create(null), messAnzahl = 0;
function zeileMessen(text, font) {
  var k = font + '|' + text;
  if (messSpeicher[k]) return messSpeicher[k];
  var w;
  if (messStift === null) {
    try { messStift = typeof document !== 'undefined' && document.createElement('canvas').getContext('2d') || false; } catch (e) { messStift = false; }
  }
  if (messStift) {
    messStift.font = '100px sans-serif';
    messStift.font = font;
    var t = messStift.measureText(text);
    w = { b: t.width / 100, auf: (t.fontBoundingBoxAscent || 93) / 100, ab: (t.fontBoundingBoxDescent || 24) / 100 };
  } else {
    var b = 0;
    for (var i = 0; i < text.length; i++) b += /[iljtfrI.,:;!'| ]/.test(text[i]) ? 0.28 : /[mwMW@%]/.test(text[i]) ? 0.86 : /[A-ZÄÖÜ]/.test(text[i]) ? 0.69 : 0.55;
    w = { b: b, auf: 0.93, ab: 0.24 };
  }
  if (++messAnzahl > 2000) { messSpeicher = Object.create(null); messAnzahl = 0; }
  return (messSpeicher[k] = w);
}
function textMessen(o) {
  var font = (o.kursiv ? 'italic ' : '') + (o.fett ? 'bold ' : '') + '100px ' + o.schrift;
  var zeilen = String(o.text).split('\n').map(function (z) { return zeileMessen(z, font); });
  var b = zeilen.reduce(function (m, z) { return Math.max(m, z.b); }, 0) * o.groesse, erste = zeilen[0];
  return { x: o.x - (o.anker === 'mitte' ? b / 2 : o.anker === 'rechts' ? b : 0), y: o.y - erste.auf * o.groesse, b: b,
    h: ((zeilen.length - 1) * (o.zeilenabstand || ZEILE) + erste.auf + erste.ab) * o.groesse,
    zeilen: zeilen.map(function (z) { return z.b * o.groesse; }) };
}

/* ---------- Transformieren ---------- */
function verlaufSpiegeln(o, x, y) {
  var f = o.fuellung;
  if (!f || f.art !== 'linear' || (!x && !y)) return;
  var w = f.winkel || 0;
  if (x) w = 180 - w;
  if (y) w = -w;
  o.fuellung = Object.assign({}, f, { winkel: ((w % 360) + 360) % 360 });
}
function jederPunkt(o, f) { // legt neue Knoten an, damit geteilte Stände im Rückgängig heil bleiben
  o.teile = o.teile.map(function (t) {
    return Object.assign({}, t, { punkte: t.punkte.map(function (p) {
      var n = f([p.x, p.y]);
      return { x: r6(n[0]), y: r6(n[1]), ein: p.ein ? f(p.ein).map(r6) : null, aus: p.aus ? f(p.aus).map(r6) : null, art: p.art };
    }) });
  });
}
function schieben(o, dx, dy) {
  if (o.typ === 'pfad') jederPunkt(o, function (p) { return [p[0] + dx, p[1] + dy]; });
  else if (o.typ === 'linie') { o.x1 = r6(o.x1 + dx); o.x2 = r6(o.x2 + dx); o.y1 = r6(o.y1 + dy); o.y2 = r6(o.y2 + dy); }
  else {
    var x = o.typ === 'ellipse' || o.typ === 'vieleck' ? 'cx' : 'x', y = x === 'cx' ? 'cy' : 'y';
    o[x] = r6(o[x] + dx); o[y] = r6(o[y] + dy);
  }
}
/** Bezugspunkt der Drehung in der Geometrie */
function mitte(o) {
  if (o.typ === 'rechteck' || o.typ === 'bild') return [o.x + o.b / 2, o.y + o.h / 2];
  if (o.typ === 'ellipse' || o.typ === 'vieleck') return [o.cx, o.cy];
  if (o.typ === 'text') return [o.x, o.y];
  if (o.typ === 'linie') return [(o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2];
  var g = new Grenzen(); kastenIn(o, EINS, false, g);
  var k = g.kasten(); return k ? [k.x + k.b / 2, k.y + k.h / 2] : [0, 0];
}
function transformieren(o, t, opt) {
  var konturMit = !!(opt && opt.konturMit), dt = det(t);
  if (!isFinite(dt) || !isFinite(t[4] + t[5]) || Math.abs(dt) < 1e-12) return o;
  if (o.typ === 'gruppe') {
    var tk = gleich(o.m) ? t : mal(mal(invers(o.m), t), o.m);
    o.kinder.forEach(function (k) { transformieren(k, tk, opt); });
    return o;
  }
  var alt = o.m;
  if (t[0] === 1 && t[1] === 0 && t[2] === 0 && t[3] === 1) {
    schieben(o, t[4], t[5]);
    if (!gleich(alt)) o.m = [alt[0], alt[1], alt[2], alt[3], alt[4] + t[4] - alt[0] * t[4] - alt[2] * t[5], alt[5] + t[5] - alt[1] * t[4] - alt[3] * t[5]].map(glatt9);
    return o;
  }
  var n = mal(t, alt), z = zerlegen(n), c = mitte(o), w = punkt(n, c[0], c[1]), ax = Math.abs(z.sx), ay = Math.abs(z.sy);
  if (o.typ === 'linie') {
    var p = punkt(n, o.x1, o.y1), q = punkt(n, o.x2, o.y2);
    o.x1 = r6(p[0]); o.y1 = r6(p[1]); o.x2 = r6(q[0]); o.y2 = r6(q[1]);
    o.m = EINS.slice();
  } else if (o.typ === 'rechteck' || o.typ === 'bild') {
    o.b = r6(o.b * ax); o.h = r6(o.h * ay); o.x = r6(w[0] - o.b / 2); o.y = r6(w[1] - o.h / 2);
    if (o.typ === 'rechteck') {
      o.r = r6((o.r || 0) * Math.sqrt(ax * ay));
      verlaufSpiegeln(o, z.sx < 0, z.sy < 0);
      o.m = ausTeilen(z, 1, z.k / z.sy, 1, w);
    } else o.m = ausTeilen(z, z.sx < 0 ? -1 : 1, z.k / ay, z.sy < 0 ? -1 : 1, w);
  } else if (o.typ === 'ellipse') {
    var dreh = z;
    if (!z.k) { o.rx = r6(o.rx * ax); o.ry = r6(o.ry * ay); }
    else { // eine gescherte Ellipse ist wieder eine Ellipse: neue Halbachsen und Richtung
      var m11 = z.sx * o.rx, m12 = z.k * o.ry, m22 = z.sy * o.ry;
      var pp = m11 * m11 + m12 * m12, qq = m22 * m22, s = m12 * m22, wu = Math.hypot((pp - qq) / 2, s);
      var r1 = Math.sqrt((pp + qq) / 2 + wu), r2 = Math.sqrt(Math.max(0, (pp + qq) / 2 - wu)), phi = Math.atan2(2 * s, pp - qq) / 2;
      if (Math.abs(phi) > Math.PI / 4) { phi -= Math.sign(phi) * Math.PI / 2; var h = r1; r1 = r2; r2 = h; }
      o.rx = r6(r1); o.ry = r6(r2);
      var cp = Math.cos(phi), sp = Math.sin(phi);
      dreh = { c: z.c * cp - z.s * sp, s: z.s * cp + z.c * sp };
    }
    verlaufSpiegeln(o, z.sx < 0, z.sy < 0);
    o.cx = r6(w[0]); o.cy = r6(w[1]);
    o.m = ausTeilen(dreh, 1, 0, 1, w);
  } else if (o.typ === 'vieleck') {
    if (z.sx < 0) o.winkel = -o.winkel;
    if (z.sy < 0) o.winkel = 180 - o.winkel;
    if (z.sx < 0 || z.sy < 0) o.winkel = r6(((o.winkel % 360) + 360) % 360);
    verlaufSpiegeln(o, z.sx < 0, z.sy < 0);
    var gl = Math.sqrt(ax * ay), gleichm = !z.k && Math.abs(ax - ay) < 1e-7 * gl;
    o.radius = r6(o.radius * gl); o.cx = r6(w[0]); o.cy = r6(w[1]);
    o.m = gleichm ? ausTeilen(z, 1, 0, 1, w) : ausTeilen(z, ax / gl, z.k * (z.sy < 0 ? -1 : 1) / gl, ay / gl, w);
  } else if (o.typ === 'text') {
    o.groesse = r6(o.groesse * ay); o.x = r6(w[0]); o.y = r6(w[1]);
    o.m = ausTeilen(z, Math.abs(z.sx / ay - 1) < 1e-7 ? 1 : z.sx / ay, z.k / ay, z.sy < 0 ? -1 : 1, w);
  } else if (o.typ === 'pfad') {
    jederPunkt(o, function (p) { var x = p[0] - c[0], y = p[1] - c[1]; return [w[0] + z.sx * x + z.k * y, w[1] + z.sy * y]; });
    verlaufSpiegeln(o, z.sx < 0, z.sy < 0);
    o.m = ausTeilen(z, 1, 0, 1, w);
  }
  if (gleich(o.m)) o.m = EINS.slice();
  var f = Math.sqrt(Math.abs(det(alt) * (konturMit ? dt : 1) / det(o.m)));
  if (Math.abs(f - 1) > 1e-9) o.konturbreite = r6(o.konturbreite * f);
  return o;
}
/** Matrix einer Gruppe auf die Kinder übertragen */
function gruppeEinrechnen(g) {
  var m = g.m;
  g.m = EINS.slice();
  transformieren(g, m, { konturMit: true });
}
function weltTransformieren(doc, id, t, opt) {
  var f = finden(doc, id);
  if (!f) return;
  var e = elternMatrix(doc, id);
  transformieren(f.obj, gleich(e) ? t : mal(mal(invers(e), t), e), opt);
}
function setzen(o, werte) {
  Object.assign(o, klonen(werte));
  if (!gleich(o.m) && o.typ !== 'gruppe') { var c = mitte(o); o.m = umPunkt(o.m[0], o.m[1], o.m[2], o.m[3], c[0], c[1]); }
  return o;
}

/* ---------- Treffer ---------- */
function flach(teil) {
  var ps = [], erster = teil.punkte[0];
  if (erster) ps.push([erster.x, erster.y]);
  stuecke(teil, function (a, b, c, d, i, gerade) {
    if (!gerade) for (var k = 1; k < 24; k++) ps.push(bezP([a, b, c, d], k / 24));
    ps.push(d);
  });
  return ps;
}
function streckenAbstand(x, y, a, b) {
  var dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0;
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
}
function trifft(o, m, x, y, tol) {
  var g = new Grenzen(); kastenIn(o, m, true, g);
  if (!(x >= g.l - tol && x <= g.r + tol && y >= g.o - tol && y <= g.u + tol)) return false;
  var q = punkt(invers(m), x, y), lt = tol / (Math.sqrt(Math.abs(det(m))) || 1);
  if (o.typ === 'text' || o.typ === 'bild') {
    var k = o.typ === 'text' ? textMessen(o) : o;
    return q[0] >= k.x - lt && q[0] <= k.x + k.b + lt && q[1] >= k.y - lt && q[1] <= k.y + k.h + lt;
  }
  var nah = lt + (hatKontur(o) ? o.konturbreite / 2 : 0), wind = 0, kreuz = 0;
  var linien = teileVon(o).map(flach);
  for (var i = 0; i < linien.length; i++) {
    var ps = linien[i];
    if (ps.length === 1 && Math.hypot(q[0] - ps[0][0], q[1] - ps[0][1]) <= nah) return true;
    for (var j = 0; j < ps.length; j++) {
      var a = ps[j], b = ps[(j + 1) % ps.length];
      if (j < ps.length - 1 && streckenAbstand(q[0], q[1], a, b) <= nah) return true;
      if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]) { kreuz++; wind += b[1] > a[1] ? 1 : -1; }
    }
  }
  return !!o.fuellung && o.typ !== 'linie' && (o.regel === 'evenodd' ? kreuz % 2 === 1 : wind !== 0);
}
function treffer(doc, x, y, toleranz, opt) {
  opt = opt || {};
  var tol = toleranz || 0;
  function suche(o, m) { // id des innersten getroffenen Objekts
    if (!o.sichtbar || o.gesperrt) return null;
    m = mal(m, o.m);
    if (o.typ !== 'gruppe') return trifft(o, m, x, y, tol) ? o.id : null;
    for (var i = o.kinder.length - 1; i >= 0; i--) { var t = suche(o.kinder[i], m); if (t) return t; }
    return null;
  }
  function liste(l, m) {
    for (var i = l.length - 1; i >= 0; i--) { var t = suche(l[i], m); if (t) return opt.tief ? t : l[i].id; }
    return null;
  }
  if (opt.in) { var f = finden(doc, opt.in); return f && f.obj.kinder ? liste(f.obj.kinder, weltMatrix(doc, opt.in)) : null; }
  for (var e = doc.ebenen.length - 1; e >= 0; e--) {
    if (!doc.ebenen[e].sichtbar || doc.ebenen[e].gesperrt) continue;
    var t = liste(doc.ebenen[e].objekte, EINS);
    if (t) return t;
  }
  return null;
}
function imRahmen(doc, r) {
  var l = Math.min(r.x, r.x + r.b), o = Math.min(r.y, r.y + r.h), re = l + Math.abs(r.b), u = o + Math.abs(r.h), aus = [];
  doc.ebenen.forEach(function (e) {
    if (!e.sichtbar || e.gesperrt) return;
    e.objekte.forEach(function (x) {
      var k = x.sichtbar && !x.gesperrt && kasten(x);
      if (k && k.x >= l && k.y >= o && k.x + k.b <= re && k.y + k.h <= u) aus.push(x.id);
    });
  });
  return aus;
}

/* ---------- Gruppen und Anordnung ---------- */
/** Ausgewählte in Zeichenreihenfolge; was in einer ausgewählten Gruppe steckt, zählt mit ihr */
function oberste(doc, ids) {
  var aus = [];
  function geh(l) { l.forEach(function (o) { if (ids.indexOf(o.id) >= 0) aus.push(o.id); else if (o.kinder) geh(o.kinder); }); }
  doc.ebenen.forEach(function (e) { geh(e.objekte); });
  return aus;
}
function leereGruppenWeg(doc) {
  function sauber(l) {
    for (var i = l.length - 1; i >= 0; i--) if (l[i].kinder) { sauber(l[i].kinder); if (!l[i].kinder.length) l.splice(i, 1); }
  }
  doc.ebenen.forEach(function (e) { sauber(e.objekte); });
}
function gruppieren(doc, ids) {
  var wahl = oberste(doc, ids);
  if (!wahl.length) return null;
  var ziel = finden(doc, wahl[wahl.length - 1]), zielInv = invers(elternMatrix(doc, ziel.obj.id)), g = neuesObjekt('gruppe');
  ziel.liste.splice(ziel.index + 1, 0, g);
  wahl.forEach(function (id) {
    var f = finden(doc, id), m = mal(zielInv, elternMatrix(doc, id));
    f.liste.splice(f.index, 1);
    if (f.liste !== ziel.liste && !gleich(m)) transformieren(f.obj, m, { konturMit: true });
    g.kinder.push(f.obj);
  });
  leereGruppenWeg(doc);
  return g.id;
}
function aufloesen(doc, id) {
  var f = finden(doc, id);
  if (!f || f.obj.typ !== 'gruppe') return [];
  var g = f.obj;
  if (!gleich(g.m)) gruppeEinrechnen(g);
  g.kinder.forEach(function (k) {
    k.deckkraft = r6(k.deckkraft * g.deckkraft);
    if (!g.sichtbar) k.sichtbar = false;
    if (g.gesperrt) k.gesperrt = true;
  });
  f.liste.splice.apply(f.liste, [f.index, 1].concat(g.kinder));
  return g.kinder.map(function (k) { return k.id; });
}
function ordnen(doc, ids, wie) {
  var listen = [];
  oberste(doc, ids).forEach(function (id) { var l = finden(doc, id).liste; if (listen.indexOf(l) < 0) listen.push(l); });
  listen.forEach(function (l) {
    var drin = function (o) { return ids.indexOf(o.id) >= 0; }, i, h;
    if (wie === 'vorn' || wie === 'hinten') {
      var a = l.filter(drin), r = l.filter(function (o) { return !drin(o); }), neu = wie === 'vorn' ? r.concat(a) : a.concat(r);
      for (i = 0; i < l.length; i++) l[i] = neu[i];
    } else if (wie === 'vor') {
      for (i = l.length - 2; i >= 0; i--) if (drin(l[i]) && !drin(l[i + 1])) { h = l[i]; l[i] = l[i + 1]; l[i + 1] = h; }
    } else if (wie === 'zurueck') {
      for (i = 1; i < l.length; i++) if (drin(l[i]) && !drin(l[i - 1])) { h = l[i]; l[i] = l[i - 1]; l[i - 1] = h; }
    }
  });
}
function ausrichten(doc, ids, wie, bezug) {
  var wahl = oberste(doc, ids), ziel = bezug === 'blatt' ? { x: 0, y: 0, b: doc.b, h: doc.h } : kastenWelt(doc, wahl);
  if (!ziel) return;
  wahl.forEach(function (id) {
    var k = kastenWelt(doc, id), dx = 0, dy = 0;
    if (!k) return;
    if (wie === 'links') dx = ziel.x - k.x;
    else if (wie === 'mitteX') dx = ziel.x + ziel.b / 2 - k.x - k.b / 2;
    else if (wie === 'rechts') dx = ziel.x + ziel.b - k.x - k.b;
    else if (wie === 'oben') dy = ziel.y - k.y;
    else if (wie === 'mitteY') dy = ziel.y + ziel.h / 2 - k.y - k.h / 2;
    else if (wie === 'unten') dy = ziel.y + ziel.h - k.y - k.h;
    if (dx || dy) weltTransformieren(doc, id, verschieben(dx, dy));
  });
}
function verteilen(doc, ids, achse) {
  var l = achse === 'y' ? 'h' : 'b', a = achse === 'y' ? 'y' : 'x';
  var ks = oberste(doc, ids).map(function (id) { return { id: id, k: kastenWelt(doc, id) }; }).filter(function (e) { return e.k; });
  if (ks.length < 3) return;
  ks.sort(function (p, q) { return p.k[a] + p.k[l] / 2 - q.k[a] - q.k[l] / 2; });
  var anfang = ks[0].k[a], letzter = ks[ks.length - 1].k, summe = ks.reduce(function (s, e) { return s + e.k[l]; }, 0);
  var luecke = (letzter[a] + letzter[l] - anfang - summe) / (ks.length - 1), pos = anfang;
  ks.forEach(function (e, i) {
    var d = pos - e.k[a];
    if (i && i < ks.length - 1 && Math.abs(d) > 1e-9) weltTransformieren(doc, e.id, achse === 'y' ? verschieben(0, d) : verschieben(d, 0));
    pos += e.k[l] + luecke;
  });
}
function loeschen(doc, ids) {
  oberste(doc, ids).forEach(function (id) { var f = finden(doc, id); f.liste.splice(f.index, 1); });
  leereGruppenWeg(doc);
}

/* ---------- Pfade und Knoten ---------- */
function inPfad(o) {
  if (o.typ === 'pfad') return klonen(o);
  if (o.typ === 'text' || o.typ === 'bild' || o.typ === 'gruppe') return null;
  var n = { typ: 'pfad' };
  ['id', 'name', 'sichtbar', 'gesperrt', 'deckkraft', 'm', 'fuellung', 'kontur', 'konturbreite', 'strich', 'enden', 'ecken'].forEach(function (k) {
    if (o[k] !== undefined) n[k] = klonen(o[k]);
  });
  n.teile = klonen(teileVon(o));
  n.pfeilAnfang = !!o.pfeilAnfang; n.pfeilEnde = !!o.pfeilEnde;
  if (n.name === standardName(o)) n.name = 'Pfad';
  if (o.typ === 'vieleck') { // Verzerrung wie gezeichnet einrechnen
    var v = vieleckFertig(o);
    n.teile = [{ zu: true, punkte: v.punkte.map(function (p) { return ecke(r6(p[0]), r6(p[1])); }) }];
    n.m = v.m;
  }
  return n;
}
function zwischen(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
function knotenEinfuegen(o, teil, nach, t) {
  var ps = o.teile[teil].punkte, p = ps[nach], q = ps[(nach + 1) % ps.length], P = [p.x, p.y], Q = [q.x, q.y], neu;
  if (t == null) t = 0.5;
  if (!p.aus && !q.ein) { var g = zwischen(P, Q, t); neu = ecke(r6(g[0]), r6(g[1])); }
  else { // Kurve teilen (de Casteljau), die Form bleibt gleich
    var a = p.aus || P, b = q.ein || Q, ab = zwischen(P, a, t), bc = zwischen(a, b, t), cd = zwischen(b, Q, t), e = zwischen(ab, bc, t), f = zwischen(bc, cd, t), m = zwischen(e, f, t);
    if (p.aus) p.aus = ab.map(r6);
    if (q.ein) q.ein = cd.map(r6);
    neu = { x: r6(m[0]), y: r6(m[1]), ein: e.map(r6), aus: f.map(r6), art: 'glatt' };
  }
  ps.splice(nach + 1, 0, neu);
  return nach + 1;
}
function knotenLoeschen(o, teil, i) {
  var t = o.teile[teil], ps = t.punkte;
  ps.splice(i, 1);
  if (ps.length < 2) o.teile.splice(teil, 1);
  else if (t.zu && ps.length === 2 && ps.every(function (p) { return !p.ein && !p.aus; })) t.zu = false;
  if (ps.length && !t.zu) ps[0].ein = ps[ps.length - 1].aus = null;
  return o.teile.length > 0;
}
function knotenArt(o, teil, i, art) {
  var t = o.teile[teil], ps = t.punkte, p = ps[i], n = ps.length;
  p.art = art === 'glatt' ? 'glatt' : 'eck';
  if (p.art === 'eck') { p.ein = p.aus = null; return; }
  var vor = i > 0 ? ps[i - 1] : t.zu ? ps[n - 1] : null, nach = i < n - 1 ? ps[i + 1] : t.zu ? ps[0] : null, P = [p.x, p.y];
  var lv = vor ? Math.hypot(vor.x - p.x, vor.y - p.y) / 3 : 0, ln = nach ? Math.hypot(nach.x - p.x, nach.y - p.y) / 3 : 0, r;
  if (p.ein && p.aus) r = richtung(p.ein, p.aus);
  else if (p.ein) r = richtung(p.ein, P);
  else if (p.aus) r = richtung(P, p.aus);
  else r = richtung(vor ? [vor.x, vor.y] : P, nach ? [nach.x, nach.y] : P);
  if (!r) r = [1, 0];
  if (p.ein) lv = Math.hypot(p.ein[0] - p.x, p.ein[1] - p.y);
  if (p.aus) ln = Math.hypot(p.aus[0] - p.x, p.aus[1] - p.y);
  p.ein = vor ? [r6(p.x - r[0] * lv), r6(p.y - r[1] * lv)] : null;
  p.aus = nach ? [r6(p.x + r[0] * ln), r6(p.y + r[1] * ln)] : null;
}
function knotenVerschieben(o, teil, i, dx, dy) {
  var p = o.teile[teil].punkte[i];
  p.x = r6(p.x + dx); p.y = r6(p.y + dy);
  ['ein', 'aus'].forEach(function (k) { if (p[k]) p[k] = [r6(p[k][0] + dx), r6(p[k][1] + dy)]; });
}
function griffSetzen(o, teil, i, welcher, x, y) {
  var p = o.teile[teil].punkte[i], anderer = welcher === 'ein' ? 'aus' : 'ein';
  p[welcher] = [r6(x), r6(y)];
  var r = p.art === 'glatt' && p[anderer] && richtung([x, y], [p.x, p.y]);
  if (r) { var l = Math.hypot(p[anderer][0] - p.x, p[anderer][1] - p.y); p[anderer] = [r6(p.x + r[0] * l), r6(p.y + r[1] * l)]; }
}
function naechsteStelle(o, x, y) {
  var pf = o.typ === 'pfad' ? o : inPfad(o), best = null;
  if (!pf) return null;
  pf.teile.forEach(function (teil, ti) {
    stuecke(teil, function (a, b, c, d, i, gerade) {
      var s = [a, b, c, d].map(function (p) { return punkt(pf.m, p[0], p[1]); });
      var P = function (t) { return gerade ? zwischen(s[0], s[3], t) : bezP(s, t); };
      var ab = function (t) { var p = P(t); return Math.hypot(p[0] - x, p[1] - y); };
      var t = 0, w = Infinity, n = 32, k;
      for (k = 0; k <= n; k++) { var e = ab(k / n); if (e < w) { w = e; t = k / n; } }
      for (var l = Math.max(0, t - 1 / n), r = Math.min(1, t + 1 / n), z = 0; z < 40; z++) {
        var u = l + (r - l) / 3, v = r - (r - l) / 3;
        if (ab(u) < ab(v)) r = v; else l = u;
      }
      var m = (l + r) / 2; if (ab(m) < w) { t = m; w = ab(m); }
      if (!best || w < best.abstand) { var p = P(t); best = { teil: ti, nach: i, t: t, x: p[0], y: p[1], abstand: w }; }
    });
  });
  return best;
}
/** ein/aus auf einer Linie durch den Knoten? */
function istGlatt(p) {
  if (!p.ein || !p.aus) return false;
  var u = richtung(p.ein, [p.x, p.y]), v = richtung([p.x, p.y], p.aus);
  return !!u && !!v && Math.abs(u[0] * v[1] - u[1] * v[0]) < 0.02 && u[0] * v[0] + u[1] * v[1] > 0;
}

/* Freihand: Ecken suchen, dazwischen Kurven nach Schneider einpassen (Graphics Gems, 1990) */
function kurvePassen(ps, t1, t2, fehler, aus) {
  var n = ps.length, a = ps[0], d = ps[n - 1], l = Math.hypot(d[0] - a[0], d[1] - a[1]), i;
  if (n === 2) { aus.push([a, [a[0] + t1[0] * l / 3, a[1] + t1[1] * l / 3], [d[0] + t2[0] * l / 3, d[1] + t2[1] * l / 3], d]); return; }
  var u = [0];
  for (i = 1; i < n; i++) u.push(u[i - 1] + Math.hypot(ps[i][0] - ps[i - 1][0], ps[i][1] - ps[i - 1][1]));
  var ges = u[n - 1];
  u = u.map(function (v) { return v / ges; });
  var s, schlimm, wo;
  for (var runde = 0; runde < 6; runde++) {
    var c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
    for (i = 0; i < n; i++) {
      var t = u[i], q = 1 - t, b0 = q * q * q, b1 = 3 * t * q * q, b2 = 3 * t * t * q, b3 = t * t * t;
      c00 += b1 * b1; c01 += b1 * b2 * (t1[0] * t2[0] + t1[1] * t2[1]); c11 += b2 * b2;
      var rx = ps[i][0] - a[0] * (b0 + b1) - d[0] * (b2 + b3), ry = ps[i][1] - a[1] * (b0 + b1) - d[1] * (b2 + b3);
      x0 += b1 * (t1[0] * rx + t1[1] * ry); x1 += b2 * (t2[0] * rx + t2[1] * ry);
    }
    var D = c00 * c11 - c01 * c01, al = D ? (x0 * c11 - x1 * c01) / D : 0, ar = D ? (c00 * x1 - c01 * x0) / D : 0;
    if (!(al > 1e-3 * l && ar > 1e-3 * l && al < 4 * ges && ar < 4 * ges)) al = ar = l / 3;
    s = [a, [a[0] + t1[0] * al, a[1] + t1[1] * al], [d[0] + t2[0] * ar, d[1] + t2[1] * ar], d];
    schlimm = 0; wo = n >> 1;
    for (i = 1; i < n - 1; i++) { var p = bezP(s, u[i]), e = Math.hypot(p[0] - ps[i][0], p[1] - ps[i][1]); if (e > schlimm) { schlimm = e; wo = i; } }
    if (schlimm <= fehler) { aus.push(s); return; }
    if (schlimm > fehler * 5) break;
    for (i = 1; i < n - 1; i++) { // Parameter nachstellen (Newton)
      var h = u[i], g = 1 - h, P = bezP(s, h), d1 = [0, 1].map(function (k) { return 3 * (g * g * (s[1][k] - s[0][k]) + 2 * g * h * (s[2][k] - s[1][k]) + h * h * (s[3][k] - s[2][k])); });
      var d2 = [0, 1].map(function (k) { return 6 * (g * (s[2][k] - 2 * s[1][k] + s[0][k]) + h * (s[3][k] - 2 * s[2][k] + s[1][k])); });
      var ex = P[0] - ps[i][0], ey = P[1] - ps[i][1], nenner = d1[0] * d1[0] + d1[1] * d1[1] + ex * d2[0] + ey * d2[1];
      if (nenner) u[i] = Math.max(0, Math.min(1, h - (ex * d1[0] + ey * d1[1]) / nenner));
    }
  }
  var v1 = Math.max(0, wo - 2), v2 = Math.min(n - 1, wo + 2), tm = richtung(ps[v2], ps[v1]) || richtung(ps[wo], ps[wo - 1]) || [1, 0];
  kurvePassen(ps.slice(0, wo + 1), t1, tm, fehler, aus);
  kurvePassen(ps.slice(wo), [-tm[0], -tm[1]], t2, fehler, aus);
}
function freihand(punkte, glaettung) {
  var gl = Math.max(0.1, glaettung == null ? 2 : +glaettung || 0), ps = [], lang = 0;
  punkte.forEach(function (p) {
    var q = Array.isArray(p) ? [p[0], p[1]] : [p.x, p.y], v = ps[ps.length - 1], d = v ? Math.hypot(q[0] - v[0], q[1] - v[1]) : Infinity;
    if (d > 0.5) { ps.push(q); if (v) lang += d; }
  });
  if (ps.length < 2) return [];
  var n = ps.length, zu = n > 7 && lang > 60 && Math.hypot(ps[0][0] - ps[n - 1][0], ps[0][1] - ps[n - 1][1]) < Math.min(lang / 8, Math.max(8, 3 * gl));
  if (zu) ps[n - 1] = ps[0].slice();
  function nachbar(i, s) { // Punkt etwa 7 px vor (s=-1) oder nach (s=1) i
    for (var weit = 0, j = i; weit < 7;) {
      var k = j + s;
      if (k < 0 || k >= n) { if (!zu) break; k = s < 0 ? n - 2 : 1; }
      weit += Math.hypot(ps[k][0] - ps[j][0], ps[k][1] - ps[j][1]); j = k;
    }
    return ps[j];
  }
  var winkel = ps.map(function (p, i) {
    var u = richtung(nachbar(i, -1), p), v = richtung(p, nachbar(i, 1));
    return u && v ? Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) * 180 / Math.PI : zu ? 0 : 180;
  });
  var schnitte = [0];
  for (var i = 1; i < n - 1; i++) {
    if (winkel[i] < 55) continue;
    var groesster = true;
    for (var j = Math.max(1, i - 4); j <= Math.min(n - 2, i + 4); j++) if (winkel[j] > winkel[i] || (winkel[j] === winkel[i] && j < i)) groesster = false;
    if (groesster) schnitte.push(i);
  }
  if (zu && schnitte.length === 1) schnitte.push(n >> 1); // geschlossen braucht mindestens zwei Knoten
  schnitte.push(n - 1);
  function tang(st, i) { // an runden Stellen dieselbe Richtung für beide Seiten
    if (winkel[i] < 55) { var r = richtung(nachbar(i, -1), nachbar(i, 1)); if (r) return r; }
    return richtung(st[0], st[Math.min(3, st.length - 1)]) || richtung(st[0], st[1]);
  }
  var kurven = [];
  for (var s = 0; s < schnitte.length - 1; s++) {
    var st = ps.slice(schnitte[s], schnitte[s + 1] + 1), m = st.length, rund2 = winkel[schnitte[s + 1]] < 55;
    if (st.every(function (p) { return streckenAbstand(p[0], p[1], st[0], st[m - 1]) <= gl * 0.6; })) { kurven.push([st[0], null, null, st[m - 1]]); continue; }
    var t1 = tang(st, schnitte[s]), t2 = tang(st.slice().reverse(), schnitte[s + 1]);
    kurvePassen(st, t1, rund2 ? [-t2[0], -t2[1]] : t2, gl, kurven);
  }
  var r2 = function (p) { return p && [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]; };
  var kn = [ecke(r2(kurven[0][0])[0], r2(kurven[0][0])[1])];
  kurven.forEach(function (k, i) {
    kn[kn.length - 1].aus = r2(k[1]);
    var e = r2(k[3]);
    if (zu && i === kurven.length - 1) kn[0].ein = r2(k[2]);
    else kn.push({ x: e[0], y: e[1], ein: r2(k[2]), aus: null, art: 'eck' });
  });
  kn.forEach(function (p) { if (istGlatt(p)) p.art = 'glatt'; });
  return [{ zu: zu, punkte: kn }];
}

/* ---------- SVG schreiben ---------- */
function z2(v) { // ab 100 zwei, darunter drei Nachkommastellen
  return (+v || 0).toFixed(Math.abs(v) >= 100 ? 2 : 3).replace(/\.?0+$/, '').replace(/^-0$/, '0');
}
function z6(v) { return (+v || 0).toFixed(6).replace(/\.?0+$/, '').replace(/^-0$/, '0'); }
function mask(s) {
  return zeichen(String(s), Infinity).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
/** Anfangsmarke; leere Angaben fallen weg */
function auf(name, attr, ende) {
  return '<' + name + attr.reduce(function (s, a) { return a && a[1] != null && a[1] !== '' ? s + ' ' + a[0] + '="' + mask(a[1]) + '"' : s; }, '') + (ende || '>');
}
function marke(name, attr, inhalt) { return inhalt == null ? auf(name, attr, '/>') : auf(name, attr) + inhalt + '</' + name + '>'; }
function transformText(m) {
  if (gleich(m)) return null;
  if (Math.abs(m[0] - m[3]) < 1e-7 && Math.abs(m[1] + m[2]) < 1e-7 && Math.abs(m[0] * m[0] + m[1] * m[1] - 1) < 1e-7) {
    var w = Math.atan2(m[1], m[0]) * 180 / Math.PI;
    if (Math.abs(w) < 1e-6) return 'translate(' + z2(m[4]) + ' ' + z2(m[5]) + ')';
    // Drehpunkt: der Punkt, der liegen bleibt
    var n = (1 - m[0]) * (1 - m[0]) + m[1] * m[1], x = ((1 - m[0]) * m[4] - m[1] * m[5]) / n, y = (m[1] * m[4] + (1 - m[0]) * m[5]) / n;
    if (Math.abs(x) < 1e5 && Math.abs(y) < 1e5) return 'rotate(' + z2(w) + (Math.abs(x) < 5e-4 && Math.abs(y) < 5e-4 ? '' : ' ' + z2(x) + ' ' + z2(y)) + ')';
  }
  if (Math.abs(m[1]) < 1e-9 && Math.abs(m[2]) < 1e-9) return (Math.abs(m[4]) + Math.abs(m[5]) > 5e-4 ? 'translate(' + z2(m[4]) + ' ' + z2(m[5]) + ') ' : '') + 'scale(' + z6(m[0]) + ' ' + z6(m[3]) + ')';
  return 'matrix(' + m.map(function (v, i) { return i < 4 ? z6(v) : z6(Math.round(v * 1000) / 1000); }).join(' ') + ')';
}
function pfadText(teile) {
  return teile.map(function (t) {
    var p = t.punkte[0], s = 'M' + z2(p.x) + ' ' + z2(p.y), letzte = t.punkte.length - 1;
    stuecke(t, function (a, b, c, d, i, gerade) {
      if (gerade) { if (i !== letzte) s += ' L' + z2(d[0]) + ' ' + z2(d[1]); }
      else s += ' C' + [b, c, d].map(function (q) { return z2(q[0]) + ' ' + z2(q[1]); }).join(', ');
    });
    return t.zu ? s + ' Z' : s;
  }).join(' ');
}
function Schreiber(opt) {
  this.opt = opt; this.defs = []; this.schon = Object.create(null); this.nr = { verlauf: 0, pfeil: 0 };
  this.neu = opt.einrueckung === false ? '' : '\n';
}
/** Verlauf oder Pfeil anlegen; gleiche werden im Dokument nur einmal geschrieben */
Schreiber.prototype.def = function (art, schluessel, o, bauen) {
  var k = art + schluessel + (this.opt.einzeln ? o.id : '');
  if (!this.schon[k]) {
    this.schon[k] = art + (this.opt.einzeln ? '-' + o.id : ++this.nr[art]);
    this.defs.push(bauen(this.schon[k]));
  }
  return 'url(#' + this.schon[k] + ')';
};
Schreiber.prototype.farbe = function (f, o) {
  if (!f) return 'none';
  if (typeof f === 'string') return f;
  return this.def('verlauf', [f.art, f.von, f.nach, f.art === 'linear' ? f.winkel || 0 : ''].join(), o, function (id) {
    var stopp = marke('stop', [['offset', '0'], ['stop-color', f.von]]) + marke('stop', [['offset', '1'], ['stop-color', f.nach]]);
    if (f.art === 'radial') return marke('radialGradient', [['id', id]], stopp);
    var w = (f.winkel || 0) * Math.PI / 180, c = Math.cos(w), s = Math.sin(w), l = (Math.abs(c) + Math.abs(s)) / 2;
    return marke('linearGradient', [['id', id], ['x1', z2(0.5 - c * l)], ['y1', z2(0.5 - s * l)], ['x2', z2(0.5 + c * l)], ['y2', z2(0.5 + s * l)]], stopp);
  });
};
Schreiber.prototype.allgemein = function (o) {
  return [this.opt.ids && ['data-id', o.id], o.name && o.name !== standardName(o) && ['data-name', o.name],
    o.gesperrt && ['data-gesperrt', '1'],
    o.deckkraft < 1 && ['opacity', z2(o.deckkraft)], !o.sichtbar && ['display', 'none']];
};
Schreiber.prototype.aussehen = function (o) {
  var a = [], b = o.konturbreite;
  if (o.typ !== 'linie') a.push(['fill', this.farbe(o.fuellung, o)]);
  if (o.regel === 'evenodd' && o.fuellung) a.push(['fill-rule', 'evenodd']);
  if (!hatKontur(o)) return a;
  var rund = o.enden === 'rund';
  a.push(['stroke', o.kontur], Math.abs(b - 1) > 5e-4 && ['stroke-width', z2(b)]);
  if (o.strich === 'gestrichelt') a.push(['stroke-dasharray', z2(3 * b) + ' ' + z2((rund ? 3 : 2) * b)]);
  if (o.strich === 'gepunktet') { a.push(['stroke-dasharray', '0 ' + z2(2 * b)]); rund = true; }
  if (rund) a.push(['stroke-linecap', 'round']);
  if (o.ecken === 'rund' && o.typ !== 'linie') a.push(['stroke-linejoin', 'round']);
  if (hatPfeil(o) && (o.pfeilAnfang || o.pfeilEnde)) {
    var url = this.def('pfeil', o.kontur, o, function (id) {
      return marke('marker', [['id', id], ['viewBox', '0 0 10 10'], ['refX', '7'], ['refY', '5'], ['markerWidth', '4'], ['markerHeight', '4'], ['orient', 'auto-start-reverse']],
        marke('path', [['d', 'M0 0 L10 5 L0 10 Z'], ['fill', o.kontur]]));
    });
    if (o.pfeilAnfang) a.push(['marker-start', url]);
    if (o.pfeilEnde) a.push(['marker-end', url]);
  }
  return a;
};
/** Objekt als Liste von Zeilen */
Schreiber.prototype.objekt = function (o, tiefe) {
  var rand = this.neu ? '  '.repeat(tiefe) : '', ich = this, a = this.allgemein(o), tr = ['transform', transformText(o.m)];
  if (o.typ === 'gruppe') {
    var z = [rand + auf('g', a.concat([tr]))];
    o.kinder.forEach(function (k) { if (!ich.opt.nur || ich.opt.nur[k.id]) z = z.concat(ich.objekt(k, tiefe + 1)); });
    z.push(rand + '</g>');
    return z;
  }
  if (o.typ === 'bild') {
    var d = o.daten;
    if (this.opt.kurz && d.length > 60) d = d.slice(0, 46) + '… (' + Math.max(1, Math.round(d.length * 0.75 / 1024)) + ' KB)';
    return [rand + marke('image', [['x', z2(o.x)], ['y', z2(o.y)], ['width', z2(o.b)], ['height', z2(o.h)], ['preserveAspectRatio', 'none'], tr].concat(a, [['href', d]]))];
  }
  var s = this.aussehen(o).concat([tr], a), name, form, inhalt;
  if (o.typ === 'text') {
    var zeilen = String(o.text).split('\n'), lh = o.groesse * (o.zeilenabstand || ZEILE), x = z2(o.x);
    name = 'text';
    form = [['x', x], ['y', z2(o.y)], ['font-family', o.schrift], ['font-size', z2(o.groesse)], o.fett && ['font-weight', 'bold'],
      o.kursiv && ['font-style', 'italic'], o.anker !== 'links' && ['text-anchor', o.anker === 'mitte' ? 'middle' : 'end'],
      /^ | $| {2}/m.test(o.text) && ['xml:space', 'preserve'],
      o.zeilenabstand && Math.abs(o.zeilenabstand - ZEILE) > 1e-6 && ['data-zeilenabstand', z6(o.zeilenabstand)]];
    inhalt = zeilen.length === 1 ? mask(zeilen[0]) : zeilen.map(function (t, i) { return t ? marke('tspan', [['x', x], ['y', z2(o.y + i * lh)]], mask(t)) : ''; }).join('');
  } else if (o.typ === 'rechteck') {
    var r = Math.min(o.r || 0, o.b / 2, o.h / 2);
    name = 'rect'; form = [['x', z2(o.x)], ['y', z2(o.y)], ['width', z2(o.b)], ['height', z2(o.h)], r > 0 && ['rx', z2(r)]];
  } else if (o.typ === 'ellipse') {
    var kreis = Math.abs(o.rx - o.ry) < 5e-4;
    name = kreis ? 'circle' : 'ellipse';
    form = [['cx', z2(o.cx)], ['cy', z2(o.cy)]].concat(kreis ? [['r', z2(o.rx)]] : [['rx', z2(o.rx)], ['ry', z2(o.ry)]]);
  } else if (o.typ === 'linie') {
    name = 'line'; form = [['x1', z2(o.x1)], ['y1', z2(o.y1)], ['x2', z2(o.x2)], ['y2', z2(o.y2)]];
  } else if (o.typ === 'vieleck') {
    var v = vieleckFertig(o);
    tr[1] = transformText(v.m);
    name = 'polygon'; form = [['points', v.punkte.map(function (p) { return z2(p[0]) + ',' + z2(p[1]); }).join(' ')]];
    s.push(o.stern ? ['data-stern', o.zacken + ' ' + z2(o.innen)] : ['data-vieleck', o.zacken]);
  } else { name = 'path'; form = [['d', pfadText(o.teile)]]; }
  return [rand + marke(name, form.concat(s), inhalt)];
};
Schreiber.prototype.defsZeilen = function (tiefe) {
  if (!this.defs.length) return [];
  var r = this.neu ? '  '.repeat(tiefe) : '', e = this.neu ? '  ' : '';
  return [r + '<defs>'].concat(this.defs.map(function (d) { return r + e + d; }), [r + '</defs>']);
};
function objektSvg(o, opt) {
  var s = new Schreiber(Object.assign({}, opt, { einzeln: true })), z = s.objekt(o, 0);
  return s.defsZeilen(0).concat(z).join(s.neu);
}
function svg(doc, opt) {
  opt = Object.assign({}, opt);
  var feld = { x: 0, y: 0, b: doc.b, h: doc.h }, wahl = opt.auswahl && opt.auswahl.length ? opt.auswahl : null;
  if (wahl) {
    opt.nur = Object.create(null);
    wahl.forEach(function (id) {
      var w = weg(doc, id);
      w.forEach(function (s) { opt.nur[s.obj.id] = true; });
      if (w.length) (function rein(o) { opt.nur[o.id] = true; if (o.kinder) o.kinder.forEach(rein); })(w[w.length - 1].obj);
    });
    var k = kastenWelt(doc, wahl, { mitKontur: true });
    if (k) { // auf Hundertstel nach außen runden, nie leer
      var l = Math.floor(k.x * 100 + 1e-6) / 100, o = Math.floor(k.y * 100 + 1e-6) / 100;
      feld = { x: l, y: o, b: Math.max(0.01, Math.ceil((k.x + k.b) * 100 - 1e-6) / 100 - l), h: Math.max(0.01, Math.ceil((k.y + k.h) * 100 - 1e-6) / 100 - o) };
    }
  }
  if (opt.ausschnitt) feld = opt.ausschnitt;
  var huelle = opt.huelle !== false, t = huelle ? 1 : 0, s = new Schreiber(opt), e = s.neu && huelle ? '  ' : '', koerper = [];
  if (doc.hintergrund && !wahl) koerper.push(e + marke('rect', [['width', z2(doc.b)], ['height', z2(doc.h)], ['fill', doc.hintergrund], ['data-hintergrund', '1']]));
  doc.ebenen.forEach(function (eb) {
    var objs = eb.objekte.filter(function (x) { return !wahl || opt.nur[x.id]; });
    if (wahl && !objs.length) return;
    koerper.push(e + auf('g', [['data-ebene', eb.name || 'Ebene'], opt.ids && ['data-id', eb.id], eb.gesperrt && ['data-gesperrt', '1'],
      eb.deckkraft < 1 && ['opacity', z2(eb.deckkraft)], !eb.sichtbar && ['display', 'none']]));
    objs.forEach(function (x) { koerper = koerper.concat(s.objekt(x, t + 1)); });
    koerper.push(e + '</g>');
  });
  var z = s.defsZeilen(t).concat(koerper);
  if (huelle) {
    z.unshift(auf('svg', [['xmlns', NS], ['width', z2(opt.breite || feld.b)], ['height', z2(opt.hoehe || (opt.breite ? opt.breite * feld.h / feld.b : feld.h))],
      ['viewBox', [feld.x, feld.y, feld.b, feld.h].map(z2).join(' ')]]), e + '<title>' + mask(doc.name || 'Grafik') + '</title>');
    z.push('</svg>');
  }
  return z.join(s.neu);
}

/* ---------- Bildgröße aus den Dateibytes ---------- */
function bildGroesse(daten) {
  try {
    var k = daten.indexOf(',') + 1, roh = daten.slice(k, k + 400000), s = atob(roh.slice(0, roh.length - roh.length % 4));
    var b = function (i) { return s.charCodeAt(i); }, b2 = function (i) { return b(i) * 256 + b(i + 1); }, k2 = function (i) { return b(i) + b(i + 1) * 256; }, g = null;
    if (s.slice(1, 4) === 'PNG') g = { b: b2(16) * 65536 + b2(18), h: b2(20) * 65536 + b2(22) };
    else if (s.slice(0, 3) === 'GIF') g = { b: k2(6), h: k2(8) };
    else if (s.slice(8, 12) === 'WEBP') {
      var art = s.slice(12, 16);
      if (art === 'VP8X') g = { b: 1 + k2(24) + b(26) * 65536, h: 1 + k2(27) + b(29) * 65536 };
      else if (art === 'VP8 ') g = { b: k2(26) & 16383, h: k2(28) & 16383 };
      else if (art === 'VP8L') g = { b: 1 + (k2(21) & 16383), h: 1 + ((b(22) >> 6) | (b(23) << 2) | ((b(24) & 15) << 10)) };
    } else if (b(0) === 255 && b(1) === 216) {
      for (var i = 2; i < s.length - 9;) {
        if (b(i) !== 255) { i++; continue; }
        var m = b(i + 1);
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { g = { b: b2(i + 7), h: b2(i + 5) }; break; }
        if (m === 255) i++; else i += 2 + (m === 1 || (m >= 0xd0 && m <= 0xd8) ? 0 : b2(i + 2));
      }
    }
    return g && g.b > 0 && g.h > 0 ? g : null;
  } catch (e) { return null; }
}

/* ---------- SVG lesen ---------- */
/* Gelesen wird nur, was hier ausdrücklich vorkommt. Aus dem fremden Dokument entstehen ausschließlich eigene
   Objekte aus geprüften Zahlen, Farben und Texten; am Ende läuft alles noch einmal durch docPruefen. */
var INK = 'http://www.inkscape.org/namespaces/inkscape', SODI = 'http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd';
var VERERBT = ['fill', 'stroke', 'stroke-width', 'fill-opacity', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'fill-rule',
  'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'visibility', 'color', 'marker-start', 'marker-end', 'dominant-baseline', 'white-space'];
var EIGENE = ['opacity', 'display', 'stop-color', 'stop-opacity', 'clip-path', 'mask', 'filter', 'transform'];
var STIL = VERERBT.concat(EIGENE);
var STILL = /^(defs|symbol|marker|clippath|mask|pattern|filter|lineargradient|radialgradient|title|desc|metadata|style|view|script)$/;
var EINHEIT = { '': 1, px: 1, mm: 96 / 25.4, cm: 960 / 25.4, in: 96, pt: 4 / 3, pc: 16, q: 24 / 25.4 };

function zahlen(s) { return (String(s || '').match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || []).map(Number); }
function transformLesen(s) {
  var m = EINS, r = /([a-z]+)\s*\(([^()]*)\)/gi, t;
  s = String(s || '').slice(0, 5000);
  while ((t = r.exec(s))) {
    var z = zahlen(t[2]), n = null, tan = function (g) { return Math.tan((g || 0) * Math.PI / 180); };
    switch (t[1].toLowerCase()) {
      case 'matrix': if (z.length === 6) n = z; break;
      case 'translate': n = verschieben(z[0] || 0, z[1] || 0); break;
      case 'translatex': n = verschieben(z[0] || 0, 0); break;
      case 'translatey': n = verschieben(0, z[0] || 0); break;
      case 'scale': if (z.length) n = skalieren(z[0], z.length > 1 ? z[1] : z[0]); break;
      case 'rotate': n = drehen(z[0] || 0, z[1], z[2]); break;
      case 'skewx': n = [1, 0, tan(z[0]), 1, 0, 0]; break;
      case 'skewy': n = [1, tan(z[0]), 0, 1, 0, 0]; break;
    }
    if (n) m = mal(m, n);
  }
  return m;
}
/** Bogen (SVG-Endpunktform) als Bézierstücke [[griff,griff,ende]…] */
function bogen(x1, y1, rx, ry, dreh, gross, pos, x2, y2) {
  rx = Math.abs(rx); ry = Math.abs(ry);
  if (x1 === x2 && y1 === y2) return [];
  if (!rx || !ry) return [[[x1, y1], [x2, y2], [x2, y2]]];
  var f = dreh * Math.PI / 180, c = Math.cos(f), s = Math.sin(f), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, x = c * dx + s * dy, y = -s * dx + c * dy;
  var l = x * x / (rx * rx) + y * y / (ry * ry);
  if (l > 1) { l = Math.sqrt(l); rx *= l; ry *= l; }
  var n = rx * rx * y * y + ry * ry * x * x, k = Math.sqrt(Math.max(0, (rx * rx * ry * ry - n) / n)) * (gross === pos ? -1 : 1);
  var mx = k * rx * y / ry, my = -k * ry * x / rx, cx = c * mx - s * my + (x1 + x2) / 2, cy = s * mx + c * my + (y1 + y2) / 2;
  var a = Math.atan2((y - my) / ry, (x - mx) / rx), b = Math.atan2((-y - my) / ry, (-x - mx) / rx), d = b - a;
  if (pos && d < 0) d += 2 * Math.PI;
  if (!pos && d > 0) d -= 2 * Math.PI;
  var anz = Math.max(1, Math.ceil(Math.abs(d) / (Math.PI / 2) - 1e-6)), st = d / anz, h = 4 / 3 * Math.tan(st / 4), aus = [];
  var P = function (w, t) { // Punkt beim Winkel w, um t entlang der Tangente verschoben
    var X = rx * (Math.cos(w) - t * Math.sin(w)), Y = ry * (Math.sin(w) + t * Math.cos(w));
    return [cx + c * X - s * Y, cy + s * X + c * Y];
  };
  for (var i = 0; i < anz; i++) { var w1 = a + i * st, w2 = w1 + st; aus.push([P(w1, h), P(w2, -h), i === anz - 1 ? [x2, y2] : P(w2, 0)]); }
  return aus;
}
/** Attribut d -> teile; bei einem Fehler zählt wie im Browser alles davor */
function pfadLesen(d) {
  var i = 0, teile = [], t = null, x = 0, y = 0, sx = 0, sy = 0, bef = '', g = null, letzt = '';
  d = String(d || '');
  function leer() { while (i < d.length && /[\s,]/.test(d[i])) i++; }
  var muster = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/iy;
  function n() { leer(); muster.lastIndex = i; var r = muster.exec(d); if (!r) throw 0; i = muster.lastIndex; return +r[0]; }
  function flagge() { leer(); var c = d[i]; if (c !== '0' && c !== '1') throw 0; i++; return c === '1'; }
  function anfang() { if (!t) { t = { zu: false, punkte: [ecke(x, y)] }; teile.push(t); } }
  function linie(a, b) { anfang(); t.punkte.push(ecke(a, b)); x = a; y = b; }
  function kurve(p, q, e) { anfang(); t.punkte[t.punkte.length - 1].aus = p; var k = ecke(e[0], e[1]); k.ein = q; t.punkte.push(k); x = e[0]; y = e[1]; }
  function quad(a, b, e, f) { kurve([x + 2 / 3 * (a - x), y + 2 / 3 * (b - y)], [e + 2 / 3 * (a - e), f + 2 / 3 * (b - f)], [e, f]); g = [a, b]; }
  try {
    for (;;) {
      leer();
      if (i >= d.length) break;
      if (/[a-z]/i.test(d[i])) bef = d[i++];
      else if (!bef || /z/i.test(bef)) throw 0;
      else if (bef === 'M') bef = 'L'; else if (bef === 'm') bef = 'l';
      var B = bef.toUpperCase(), rel = bef !== B, ox = rel ? x : 0, oy = rel ? y : 0, a, b, c, e, f, h, v;
      if (!teile.length && B !== 'M') throw 0;
      switch (B) {
        case 'M': a = n() + ox; b = n() + oy; x = sx = a; y = sy = b; t = { zu: false, punkte: [ecke(x, y)] }; teile.push(t); break;
        case 'L': a = n() + ox; b = n() + oy; linie(a, b); break;
        case 'H': linie(n() + ox, y); break;
        case 'V': linie(x, n() + oy); break;
        case 'C': a = n() + ox; b = n() + oy; c = n() + ox; e = n() + oy; f = n() + ox; h = n() + oy; kurve([a, b], [c, e], [f, h]); g = [c, e]; break;
        case 'S': c = n() + ox; e = n() + oy; f = n() + ox; h = n() + oy;
          kurve(/[CS]/.test(letzt) ? [2 * x - g[0], 2 * y - g[1]] : [x, y], [c, e], [f, h]); g = [c, e]; break;
        case 'Q': a = n() + ox; b = n() + oy; e = n() + ox; f = n() + oy; quad(a, b, e, f); break;
        case 'T': e = n() + ox; f = n() + oy; if (/[QT]/.test(letzt)) quad(2 * x - g[0], 2 * y - g[1], e, f); else quad(x, y, e, f); break;
        case 'A': a = n(); b = n(); c = n(); e = flagge(); f = flagge(); h = n() + ox; v = n() + oy;
          bogen(x, y, a, b, c, e, f, h, v).forEach(function (k) { kurve(k[0], k[1], k[2]); }); x = h; y = v; break;
        case 'Z': if (t) t.zu = true; t = null; x = sx; y = sy; break;
        default: throw 0;
      }
      letzt = B;
    }
  } catch (fehler) { if (fehler !== 0) throw fehler; }
  teile = teile.filter(function (q) { return q.punkte.length > 1; });
  teile.forEach(knotenAufraeumen);
  return teile;
}
function knotenAufraeumen(t) {
  var ps = t.punkte, n = ps.length, a = ps[0], e = ps[n - 1], g = 0;
  ps.forEach(function (p) { g = Math.max(g, Math.abs(p.x - a.x), Math.abs(p.y - a.y)); });
  var eng = Math.max(1e-9, g * 1e-5), nah = function (p, q) { return Math.abs(p[0] - q[0]) <= eng && Math.abs(p[1] - q[1]) <= eng; };
  if (t.zu && n > 2 && nah([a.x, a.y], [e.x, e.y])) { a.ein = e.ein; ps.pop(); }
  ps.forEach(function (p) {
    if (p.ein && nah(p.ein, [p.x, p.y])) p.ein = null;
    if (p.aus && nah(p.aus, [p.x, p.y])) p.aus = null;
    p.art = istGlatt(p) ? 'glatt' : 'eck';
  });
}
/** points eines Vielecks -> Werte fürs Objekt, falls es wirklich regelmäßig (oder gleichmäßig verzerrt) ist */
function vieleckLesen(ps, zacken, innen) {
  var stern = innen != null, n = stern ? zacken * 2 : zacken;
  if (!(zacken >= 3 && zacken <= 200) || ps.length !== n) return null;
  var cx = 0, cy = 0, muster = vieleckEcken({ cx: 0, cy: 0, radius: 1, zacken: zacken, stern: stern, innen: innen, winkel: 0 }), s = [0, 0, 0, 0], q = 0;
  ps.forEach(function (p) { cx += p[0] / n; cy += p[1] / n; });
  ps.forEach(function (p, i) { // kleinste Quadrate: welche Matrix macht aus dem Muster diese Punkte?
    var x = p[0] - cx, y = p[1] - cy, u = muster[i];
    s[0] += x * u[0]; s[1] += y * u[0]; s[2] += x * u[1]; s[3] += y * u[1]; q += u[0] * u[0];
  });
  s = s.map(function (v) { return v / q; });
  var groesse = Math.hypot(s[0], s[1]) + Math.hypot(s[2], s[3]), eng = Math.max(0.01, groesse * 5e-4);
  for (var i = 0; i < n; i++) if (Math.hypot(s[0] * muster[i][0] + s[2] * muster[i][1] - ps[i][0] + cx, s[1] * muster[i][0] + s[3] * muster[i][1] - ps[i][1] + cy) > eng) return null;
  var r = Math.sqrt(Math.abs(s[0] * s[3] - s[1] * s[2]));
  if (!(r > 1e-6)) return null;
  var o = { cx: Math.round(cx * 1000) / 1000, cy: Math.round(cy * 1000) / 1000, radius: Math.round(r * 1000) / 1000, zacken: zacken, stern: stern, innen: stern ? innen : 0.5, winkel: 0 };
  // zerlegen in Verzerrung mal Drehung: die Drehung wird zum Winkel des Vielecks
  var w = Math.atan2(s[1], s[3]), c = Math.cos(w), sn = Math.sin(w);
  o.winkel = Math.round(w * 18000 / Math.PI) / 100;
  if (Math.hypot(s[0] - s[3], s[1] + s[2]) >= 0.002 * r + 0.004) o.m = umPunkt((s[0] * c - s[2] * sn) / r, 0, (s[0] * sn + s[2] * c) / r, (s[1] * sn + s[3] * c) / r, o.cx, o.cy);
  return o;
}
function stilLesen(s) {
  var aus = {};
  String(s || '').split(';').forEach(function (z) {
    var k = z.indexOf(':'), n = z.slice(0, Math.max(0, k)).trim().toLowerCase();
    if (STIL.indexOf(n) >= 0) aus[n] = z.slice(k + 1).replace(/!\s*important/i, '').trim();
  });
  return aus;
}
/** einfache Regeln: .klasse, #id, element, element.klasse, auch mit Komma; alles andere wird übergangen */
function cssLesen(text) {
  var regeln = [], i = 0, rein = '', k;
  text = String(text).slice(0, 2e6);
  while ((k = text.indexOf('/*', i)) >= 0) { rein += text.slice(i, k); i = text.indexOf('*/', k + 2); if (i < 0) { i = text.length; break; } i += 2; }
  text = rein + text.slice(i);
  i = 0;
  while (regeln.length < 5000 && (k = text.indexOf('{', i)) >= 0) {
    var kopf = text.slice(i, k).split(';').pop().trim(), e = text.indexOf('}', k);
    if (e < 0) e = text.length;
    if (kopf[0] === '@') { // @media, @font-face …: Block samt Inhalt überspringen
      for (var tief = 1, j = k + 1; j < text.length && tief; j++) { if (text[j] === '{') tief++; else if (text[j] === '}') tief--; }
      i = j; continue;
    }
    var stil = stilLesen(text.slice(k + 1, e));
    kopf.slice(0, 5000).split(',').forEach(function (w) {
      var t = /^(\*|[a-zA-Z]+)?(?:([.#])([\wäöüÄÖÜß-]+))?$/.exec(w.trim());
      if (!t || !t[0]) return;
      var name = t[1] && t[1] !== '*' ? t[1].toLowerCase() : null;
      regeln.push({ tag: name, klasse: t[2] === '.' ? t[3] : null, id: t[2] === '#' ? t[3] : null, rang: (t[2] === '#' ? 100 : t[2] ? 10 : 0) + (name ? 1 : 0), stil: stil });
    });
    i = e + 1;
  }
  return regeln;
}

function svgLesen(text) {
  if (typeof DOMParser === 'undefined') throw new Error('SVG lesen geht nur im Browser.');
  text = String(text).replace(/^[\ufeff\s]+/, '');
  if (text.length > GRENZE.datei) throw new Error('Die SVG-Datei ist zu groß.');
  // Illustrator kürzt Namensräume über <!ENTITY> ab: einfache Werte einsetzen, DOCTYPE immer entfernen
  var dt = text.indexOf('<!DOCTYPE');
  if (dt >= 0) {
    var ab = text.slice(dt).search(/<(?:[\w-]+:)?svg[\s>]/), ent = Object.create(null), e, r = /<!ENTITY\s+([\w.-]+)\s+"([^"&<%]{0,200})"\s*>/g;
    if (ab < 0) throw new Error('Die Datei enthält keine SVG-Grafik.');
    var kopf = text.slice(dt, dt + ab);
    while ((e = r.exec(kopf))) ent[e[1]] = e[2];
    text = text.slice(0, dt) + text.slice(dt + ab).replace(/&([\w.-]{1,60});/g, function (g, n) { return ent[n] != null ? ent[n] : g; });
    if (text.length > GRENZE.datei * 2) throw new Error('Die SVG-Datei ist zu groß.');
  }
  var xml = new DOMParser().parseFromString(text, 'image/svg+xml'), root = xml.documentElement;
  if (!root || xml.getElementsByTagName('parsererror').length) throw new Error('Die Datei ist kein gültiges SVG.');
  if (String(root.localName).toLowerCase() !== 'svg') throw new Error('Die Datei enthält keine SVG-Grafik.');

  var zaehler = Object.create(null), ids = Object.create(null), css = [], besucht = 0, anzahl = 0, blick;
  function hinweis(t) { zaehler[t] = (zaehler[t] || 0) + 1; }
  function tag(el) { return String(el.localName || '').toLowerCase(); }
  function fremd(el) { return !!el.namespaceURI && el.namespaceURI !== NS; }
  [root].concat(Array.prototype.slice.call(root.getElementsByTagName('*'))).forEach(function (el) {
    var i = el.getAttribute('id'), n = tag(el);
    if (i && !ids[i]) ids[i] = el;
    if (n === 'style' && !fremd(el)) css = css.concat(cssLesen(el.textContent));
    if (n === 'script') hinweis('Skript entfernt');
    for (var k = 0; k < el.attributes.length; k++) {
      var a = el.attributes[k].name.toLowerCase();
      if (/^on/.test(a)) hinweis('Ereignis-Attribut entfernt');
      else if (/(^|:)href$/.test(a) && /^\s*javascript:/i.test(el.attributes[k].value)) hinweis('Link mit Skript entfernt');
    }
  });
  css.sort(function (a, b) { return a.rang - b.rang; });

  function eigenerStil(el) {
    var s = {}, kl = ' ' + (el.getAttribute('class') || '').replace(/\s+/g, ' ') + ' ', i = el.getAttribute('id'), n = tag(el);
    STIL.forEach(function (k) { var v = k !== 'transform' && el.getAttribute(k); if (v) s[k] = v.trim(); });
    css.forEach(function (r) { if ((!r.tag || r.tag === n) && (!r.klasse || kl.indexOf(' ' + r.klasse + ' ') >= 0) && (!r.id || r.id === i)) Object.assign(s, r.stil); });
    return Object.assign(s, stilLesen(el.getAttribute('style')));
  }
  function stil(el, eltern) {
    var s = {}, e = eigenerStil(el);
    VERERBT.forEach(function (k) { s[k] = e[k] && e[k] !== 'inherit' ? e[k] : eltern[k]; });
    EIGENE.forEach(function (k) { s[k] = e[k] === 'inherit' ? eltern[k] : e[k]; });
    s['font-size'] = e['font-size'] && e['font-size'] !== 'inherit' ? String(schriftGroesse(e['font-size'], +eltern['font-size'])) : eltern['font-size'];
    [['clip-path', 'Beschneidung'], ['mask', 'Maske'], ['filter', 'Filter']].forEach(function (p) { if (s[p[0]] && s[p[0]] !== 'none') hinweis(p[1] + ' nicht übernommen'); });
    return s;
  }
  function laenge(v, bezug, fs) {
    var t = /^\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s*([a-z%]*)/i.exec(v == null ? '' : v);
    if (!t) return null;
    var u = t[2].toLowerCase(), n = parseFloat(t[1]) * (u === '%' ? bezug / 100 : u === 'em' ? fs || 16 : u === 'rem' ? 16 : u === 'ex' ? (fs || 16) / 2 : EINHEIT[u] || 1);
    return isFinite(n) ? n : null;
  }
  function schriftGroesse(v, eltern) { var n = laenge(v, eltern, eltern); return n > 0 ? n : eltern; }
  var stift = document.createElement('canvas').getContext('2d');
  /** Farbwert -> {farbe, alpha}|null */
  function farbWert(v, s) {
    v = String(v || '').trim();
    if (/^currentcolor$/i.test(v)) v = s && s.color && !/^currentcolor$/i.test(s.color) ? s.color : '#000000';
    if (!v || v === 'none' || v === 'transparent' || v.length > 100) return null;
    var f = farbe(v);
    if (f) return { farbe: f, alpha: 1 };
    stift.fillStyle = '#010203'; stift.fillStyle = v; // Namen, rgb(), hsl() liest der Browser
    var w = String(stift.fillStyle);
    if (w === '#010203') return null;
    if (farbe(w)) return { farbe: w, alpha: 1 };
    var t = /^rgba?\(/.test(w) ? zahlen(w) : [];
    if (t.length < 4) return null;
    return { farbe: '#' + t.slice(0, 3).map(function (n) { return ('0' + Math.round(n).toString(16)).slice(-2); }).join(''), alpha: t[3] };
  }
  function anteil(v) { var n = v == null ? NaN : parseFloat(v); return isFinite(n) ? Math.max(0, Math.min(1, /%/.test(v) ? n / 100 : n)) : 1; }
  function verweis(v) { var t = /^url\(\s*["']?#([^"')]+)["']?\s*\)/.exec(v || ''); return t ? t[1] : null; }
  function href(el) { return (el.getAttribute('href') || el.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '').trim(); }
  function malfarbe(v, s) {
    v = String(v || '');
    if (!/^url\(/.test(v)) return farbWert(v, s);
    var id = verweis(v), g = id && ids[id], art = g && tag(g), ersatz = v.replace(/^url\([^)]*\)\s*/, '');
    if (art !== 'lineargradient' && art !== 'radialgradient') {
      if (!id) hinweis('Verweis nach außen entfernt'); else if (g) hinweis('Muster als Füllung nicht übernommen');
      return farbWert(ersatz, s);
    }
    var kette = [g], n = g; // Farben und Maße können von einem anderen Verlauf stammen
    while (kette.length < 10 && (n = ids[href(n).replace(/^#/, '')]) && kette.indexOf(n) < 0) kette.push(n);
    function attr(k) { for (var i = 0; i < kette.length; i++) { var w = kette[i].getAttribute(k); if (w != null) return w; } return null; }
    for (var i = 0, stopps = []; i < kette.length && !stopps.length; i++)
      stopps = Array.prototype.filter.call(kette[i].childNodes, function (c) { return c.nodeType === 1 && tag(c) === 'stop'; });
    if (!stopps.length) return null;
    var farben = stopps.map(function (st) { var e = eigenerStil(st), f = farbWert(e['stop-color'] || '#000', e) || { farbe: '#000000', alpha: 0 }; return { farbe: f.farbe, alpha: f.alpha * anteil(e['stop-opacity']) }; });
    var a = farben[0], b = farben[farben.length - 1], w = 0;
    if (!a.alpha && !b.alpha) return null;
    if (a.alpha < 1 || b.alpha < 1) hinweis('Durchsichtiger Verlauf vereinfacht');
    if (farben.length === 1) return { farbe: a.farbe, alpha: 1 };
    if (farben.length > 2) hinweis('Verlauf auf zwei Farben vereinfacht');
    if (art === 'lineargradient') {
      var p = ['x1', 'y1', 'x2', 'y2'].map(function (k) { var t = attr(k); return t == null ? (k === 'x2' ? 1 : 0) : parseFloat(t) * (/%/.test(t) ? 0.01 : 1) || 0; });
      var m = transformLesen(attr('gradientTransform')), A = punkt(m, p[0], p[1]), B = punkt(m, p[2], p[3]);
      w = (Math.round(Math.atan2(B[1] - A[1], B[0] - A[0]) * 1800 / Math.PI) / 10 + 360) % 360;
    }
    return { farbe: { art: art === 'radialgradient' ? 'radial' : 'linear', von: a.farbe, nach: b.farbe, winkel: w }, alpha: 1 };
  }
  function allgemein(el, s) {
    var n = el.getAttribute('data-name') || el.getAttribute('data-ebene') || el.getAttributeNS(INK, 'label') || '', i = el.getAttribute('id') || '';
    if (!n && i.length < 60 && !/^_?(path|rect|g|text|image|svg|circle|ellipse|use|tspan|layer|polygon|polyline|line|shape|group|SVGID|[a-z])?[-_]?\d/i.test(i)) n = i;
    return { name: n, sichtbar: s.display !== 'none' && s.visibility !== 'hidden' && s.visibility !== 'collapse', deckkraft: anteil(s.opacity),
      gesperrt: el.getAttribute('data-gesperrt') === '1' || el.getAttributeNS(SODI, 'insensitive') === 'true' };
  }
  function aussehen(o, s) {
    var f = o.typ === 'linie' ? null : malfarbe(s.fill, s), k = malfarbe(s.stroke, s), b = laenge(s['stroke-width'], Math.hypot(blick.b, blick.h) / Math.SQRT2, +s['font-size']);
    if (b == null) b = 1;
    if (k && typeof k.farbe !== 'string') { hinweis('Verlauf in der Kontur vereinfacht'); k = { farbe: k.farbe.von, alpha: 1 }; }
    var fa = f ? f.alpha * anteil(s['fill-opacity']) : 0, ka = k && b > 0 ? k.alpha * anteil(s['stroke-opacity']) : 0;
    o.fuellung = fa > 0 ? f.farbe : null;
    o.kontur = ka > 0 ? k.farbe : null;
    o.konturbreite = ka > 0 ? b : 1;
    if (fa > 0 && ka > 0 && Math.abs(fa - ka) > 0.02) hinweis('Unterschiedliche Deckkraft von Füllung und Kontur vereinfacht');
    o.deckkraft *= Math.max(fa, ka) || 1;
    var str = s['stroke-dasharray'], z = str && str !== 'none' ? zahlen(str) : [];
    o.strich = z.some(function (v) { return v > 0; }) ? (z[0] <= b * 1.05 ? 'gepunktet' : 'gestrichelt') : '';
    o.enden = s['stroke-linecap'] === 'round' || s['stroke-linecap'] === 'square' ? 'rund' : 'stumpf';
    o.ecken = s['stroke-linejoin'] === 'round' ? 'rund' : 'spitz';
    if (o.typ === 'pfad' && s['fill-rule'] === 'evenodd') o.regel = 'evenodd';
    if (hatPfeil(o) && o.kontur) [['pfeilAnfang', 'marker-start'], ['pfeilEnde', 'marker-end']].forEach(function (p) {
      var v = verweis(s[p[1]]);
      if (v && ids[v] && tag(ids[v]) === 'marker') { o[p[0]] = true; if (!/^pfeil/.test(v)) hinweis('Linienende als einfacher Pfeil übernommen'); }
    });
  }
  function fertig(typ, werte, el, s, m) {
    if (Math.abs(det(m)) < 1e-12) return []; // auf null zusammengedrückt: unsichtbar
    if (++anzahl > GRENZE.objekte * 0.9) { if (!zaehler['Zu viele Objekte, der Rest fehlt']) hinweis('Zu viele Objekte, der Rest fehlt'); return []; }
    var o = neuesObjekt(typ, Object.assign(allgemein(el, s), werte));
    if (typ !== 'bild') aussehen(o, s);
    transformieren(o, m, { konturMit: true });
    return [o];
  }
  /** viewBox eines <svg> oder <symbol>: Matrix und Maße des Inhalts */
  function sichtfeld(el, b, h) {
    var v = zahlen(el.getAttribute('viewBox'));
    if (v.length !== 4 || !(v[2] > 0) || !(v[3] > 0)) return { m: EINS, b: b, h: h };
    var p = el.getAttribute('preserveAspectRatio') || '', sx = b / v[2], sy = h / v[3], l = einpassen(p, 1, 1);
    if (!/none/.test(p)) sx = sy = /slice/.test(p) ? Math.max(sx, sy) : Math.min(sx, sy);
    return { m: [sx, 0, 0, sy, (b - v[2] * sx) * l[0] - v[0] * sx, (h - v[3] * sy) * l[1] - v[1] * sy], b: v[2], h: v[3] };
  }
  /** freien Platz nach preserveAspectRatio verteilen */
  function einpassen(p, b, h) { return [b * (/xMin/.test(p) ? 0 : /xMax/.test(p) ? 1 : 0.5), h * (/YMin/.test(p) ? 0 : /YMax/.test(p) ? 1 : 0.5)]; }
  function kinder(el, m, s, tiefe) {
    var aus = [];
    for (var k = el.firstChild; k; k = k.nextSibling) if (k.nodeType === 1) Array.prototype.push.apply(aus, lies(k, m, s, tiefe + 1));
    return aus;
  }
  function gruppe(el, objs, s, tiefe) {
    if (!objs.length) return [];
    var a = allgemein(el, s);
    a.sichtbar = s.display !== 'none'; // visibility vererbt sich schon auf die Kinder
    if (tiefe > GRENZE.tiefe - 5 || ++anzahl > GRENZE.objekte * 0.9) { // zu tief: Kinder eine Stufe höher einhängen
      objs.forEach(function (o) { o.deckkraft *= a.deckkraft; if (!a.sichtbar) o.sichtbar = false; });
      return objs;
    }
    var g = neuesObjekt('gruppe', a);
    g.kinder = objs;
    return [g];
  }
  function lies(el, m, eltern, tiefe) {
    var n = tag(el);
    if (++besucht > 200000 || tiefe > 200) { if (!zaehler['Zu stark verschachtelte Teile weggelassen']) hinweis('Zu stark verschachtelte Teile weggelassen'); return []; }
    if (fremd(el) || STILL.test(n)) return [];
    if (!/^(rect|circle|ellipse|line|polygon|polyline|path|text|image|g|a|switch|svg|use)$/.test(n)) {
      hinweis(n === 'foreignobject' ? 'HTML-Inhalt (foreignObject) entfernt' : /^(animate|set$)/.test(n) ? 'Animation entfernt' : 'Nicht unterstütztes Element entfernt: ' + n.replace(/[^\w-]/g, '').slice(0, 30));
      return [];
    }
    var s = stil(el, eltern), fs = +s['font-size'];
    function X(k) { return laenge(el.getAttribute(k), blick.b, fs) || 0; }
    function Y(k) { return laenge(el.getAttribute(k), blick.h, fs) || 0; }
    m = mal(m, transformLesen(el.getAttribute('transform') || s.transform));
    var alt = blick, objs, b, h, ps, z, i;
    switch (n) {
      case 'g': case 'a': case 'switch':
        return gruppe(el, kinder(el, m, s, tiefe), s, tiefe);
      case 'svg':
        blick = sichtfeld(el, X('width') || blick.b, Y('height') || blick.h);
        objs = kinder(el, mal(mal(m, verschieben(X('x'), Y('y'))), blick.m), s, tiefe);
        blick = alt;
        return gruppe(el, objs, s, tiefe);
      case 'use':
        h = href(el);
        if (h[0] !== '#') { if (h) hinweis('Verweis nach außen entfernt'); return []; }
        var ziel = ids[h.slice(1)];
        if (!ziel || ziel.contains(el)) return [];
        m = mal(m, verschieben(X('x'), Y('y')));
        if (tag(ziel) === 'symbol') {
          blick = sichtfeld(ziel, X('width') || blick.b, Y('height') || blick.h);
          objs = kinder(ziel, mal(m, blick.m), stil(ziel, s), tiefe);
          blick = alt;
          return gruppe(el, objs, s, tiefe);
        }
        objs = lies(ziel, m, s, tiefe + 1);
        objs.forEach(function (o) { o.deckkraft *= anteil(s.opacity); if (s.display === 'none') o.sichtbar = false; });
        return objs;
      case 'rect':
        b = X('width'); h = Y('height');
        if (!(b > 0 && h > 0)) return [];
        return fertig('rechteck', { x: X('x'), y: Y('y'), b: b, h: h, r: Math.max(0, Math.min(X('rx') || Y('ry'), b / 2, h / 2)) }, el, s, m);
      case 'circle':
        return X('r') > 0 ? fertig('ellipse', { cx: X('cx'), cy: Y('cy'), rx: X('r'), ry: X('r') }, el, s, m) : [];
      case 'ellipse':
        b = X('rx') || Y('ry'); h = Y('ry') || b;
        return b > 0 && h > 0 ? fertig('ellipse', { cx: X('cx'), cy: Y('cy'), rx: b, ry: h }, el, s, m) : [];
      case 'line': return fertig('linie', { x1: X('x1'), y1: Y('y1'), x2: X('x2'), y2: Y('y2') }, el, s, m);
      case 'polygon': case 'polyline':
        z = zahlen(el.getAttribute('points')); ps = [];
        for (i = 0; i + 1 < z.length; i += 2) ps.push([z[i], z[i + 1]]);
        if (ps.length < 2) return [];
        if (n === 'polygon') {
          var ve = zahlen(el.getAttribute('data-vieleck')), st = zahlen(el.getAttribute('data-stern'));
          var w = ve.length ? vieleckLesen(ps, ve[0]) : st.length === 2 ? vieleckLesen(ps, st[0], Math.max(0, Math.min(1, st[1]))) : null;
          if (w) return fertig('vieleck', w, el, s, m);
        }
        return fertig('pfad', { teile: [{ zu: n === 'polygon', punkte: ps.map(function (p) { return ecke(p[0], p[1]); }) }] }, el, s, m);
      case 'path': z = pfadLesen(el.getAttribute('d')); return z.length ? fertig('pfad', { teile: z }, el, s, m) : [];
      case 'image': return bildLesen(el, s, m, X, Y);
      case 'text': return textLesen(el, s, m);
    }
    return [];
  }
  function bildLesen(el, s, m, X, Y) {
    var v = href(el), d = bilddaten(v);
    if (!d) { hinweis(/^data:image\/svg/i.test(v) ? 'Eingebettetes SVG-Bild entfernt' : /^data:/i.test(v) || !v ? 'Bild mit unbekanntem Format entfernt' : 'Verknüpftes Bild entfernt (nicht in der Datei enthalten)'); return []; }
    var g = bildGroesse(d), b = X('width'), h = Y('height'), x = X('x'), y = Y('y'), p = el.getAttribute('preserveAspectRatio') || '';
    if (!b && !h) { b = g ? g.b : 100; h = g ? g.h : 100; }
    if (!b) b = g ? h * g.b / g.h : h;
    if (!h) h = g ? b * g.h / g.b : b;
    if (b < 0 || h < 0) return [];
    if (g && !/none/.test(p) && Math.abs(b / h / (g.b / g.h) - 1) > 0.005) {
      if (/slice/.test(p)) hinweis('Bildausschnitt nicht übernommen');
      var f = Math.min(b / g.b, h / g.h), l = einpassen(p, b - g.b * f, h - g.h * f);
      x += l[0]; y += l[1]; b = g.b * f; h = g.h * f;
    }
    return fertig('bild', { x: x, y: y, b: b, h: h, daten: d }, el, s, m);
  }
  function textLesen(el, s0, m) {
    var zeilen = [], jetzt = null, leerDavor = true;
    function wert(el, k, bezug, s) {
      var v = el.getAttribute(k);
      if (v && /[xy]$/.test(k) && k[0] !== 'd' && zahlen(v).length > 1) hinweis('Einzeln gesetzte Buchstaben vereinfacht');
      return laenge(v, bezug, +s['font-size']);
    }
    function geh(el, s, halten, tiefe) {
      var sp = el.getAttribute('xml:space');
      if (sp) halten = sp === 'preserve';
      if (/^(pre|break-spaces)/.test(s['white-space'] || '')) halten = true;
      var x = wert(el, 'x', blick.b, s), y = wert(el, 'y', blick.h, s), dx = wert(el, 'dx', blick.b, s) || 0, dy = wert(el, 'dy', blick.h, s) || 0;
      if (!jetzt || x != null || (y != null && Math.abs(y - jetzt.y) > 1e-6) || Math.abs(dy) > 0.6 * s['font-size']) {
        jetzt = { x: (x != null ? x : jetzt ? jetzt.x : 0) + dx, y: (y != null ? y : jetzt ? jetzt.y : 0) + dy, t: '', s: s };
        zeilen.push(jetzt); leerDavor = true;
      } else if (dx || dy) hinweis('Abstände im Text vereinfacht');
      for (var k = el.firstChild; k; k = k.nextSibling) {
        if (k.nodeType === 3 || k.nodeType === 4) {
          var t = k.nodeValue.replace(halten ? /[\t\r\n]/g : /[\t\r\n ]+/g, ' ');
          if (!halten && leerDavor) t = t.replace(/^ /, '');
          if (!t) continue;
          if (!jetzt.t.trim()) jetzt.s = s;
          else if (t.trim() && ['fill', 'font-weight', 'font-style', 'font-size', 'font-family'].some(function (e) { return jetzt.s[e] !== s[e]; })) hinweis('Verschiedene Formate in einer Textzeile vereinheitlicht');
          jetzt.t += t; jetzt.halten = halten; leerDavor = / $/.test(t);
        } else if (k.nodeType === 1 && !fremd(k) && tiefe < 20 && /^(tspan|a|textpath)$/.test(tag(k))) {
          if (tag(k) === 'textpath') hinweis('Text auf einem Pfad als gerade Zeile übernommen');
          var ks = stil(k, s);
          if (ks.display !== 'none') geh(k, ks, halten, tiefe + 1);
        }
      }
    }
    geh(el, s0, false, 0);
    zeilen.forEach(function (z) { if (!z.halten) z.t = z.t.trim(); });
    zeilen = zeilen.filter(function (z) { return z.t; });
    if (!zeilen.length) return [];
    // Zeilen mit gleichem x, gleichem Format und gleichmäßigem Abstand sind ein mehrzeiliger Text
    var a = zeilen[0], g = +a.s['font-size'], eigen = parseFloat(el.getAttribute('data-zeilenabstand')), za = eigen > 0 ? eigen : ZEILE;
    var ab = zeilen.slice(1).map(function (z, i) { return (z.y - zeilen[i].y) / g; });
    var passt = function () { return ab.every(function (v) { var n = v / za; return n > 0.5 && n < 30 && Math.abs(n - Math.round(n)) < 0.02; }); };
    var einer = zeilen.every(function (z) { return Math.abs(z.x - a.x) < 0.01 * g && VERERBT.every(function (k) { return z.s[k] === a.s[k]; }); });
    if (einer && !passt()) { za = Math.min.apply(null, ab); einer = za >= 0.1 && passt(); }
    function bau(z, text) {
      var s = z.s, gr = +s['font-size'], bl = s['dominant-baseline'], w = s['font-weight'] || '';
      var o = { x: z.x, y: z.y + (/^(middle|central)$/.test(bl) ? 0.35 : /hanging|before/.test(bl) ? 0.8 : 0) * gr, text: text, groesse: gr,
        schrift: schriftPruefen(s['font-family']), fett: /^bold/.test(w) || parseInt(w, 10) >= 600, kursiv: /italic|oblique/.test(s['font-style'] || ''),
        anker: s['text-anchor'] === 'middle' ? 'mitte' : s['text-anchor'] === 'end' ? 'rechts' : 'links' };
      if (einer && Math.abs(za - ZEILE) > 1e-3) o.zeilenabstand = za;
      return fertig('text', o, el, Object.assign({}, s, { opacity: s0.opacity, display: s0.display }), m);
    }
    if (einer) return bau(a, zeilen.reduce(function (t, z, i) { return t + '\n'.repeat(Math.round(ab[i - 1] / za)) + z.t; }, '').replace(/^\n+/, ''));
    return zeilen.reduce(function (l, z) { return l.concat(bau(z, z.t)); }, []);
  }

  // Blattgröße
  var v = zahlen(root.getAttribute('viewBox')), gut = v.length === 4 && v[2] > 0 && v[3] > 0;
  function seite(k) { var w = root.getAttribute(k); return w && !/%/.test(w) ? laenge(w, 0, 16) : null; }
  var b = seite('width'), h = seite('height');
  if (!(b > 0)) b = gut ? (h > 0 ? h * v[2] / v[3] : v[2]) : 800;
  if (!(h > 0)) h = gut ? b * v[3] / v[2] : 600;
  var f = Math.max(b, h) > GRENZE.blatt ? GRENZE.blatt / Math.max(b, h) : Math.min(b, h) < 1 ? 1 / Math.min(b, h) : 1;
  if (f !== 1) hinweis('Blattgröße angepasst');
  var doc = neuesDoc(Math.round(b * f * 100) / 100, Math.round(h * f * 100) / 100);
  blick = sichtfeld(root, b, h);
  var M = mal(skalieren(f), blick.m), lose = null;
  var s0 = stil(root, { fill: '#000000', stroke: 'none', 'stroke-width': '1', 'font-size': '16', 'font-family': 'serif', color: '#000000' });
  doc.ebenen = [];
  for (var k = root.firstChild; k; k = k.nextSibling) {
    if (k.nodeType !== 1 || fremd(k)) continue;
    var n = tag(k);
    if (n === 'title') { doc.name = k.textContent.trim().slice(0, 200) || doc.name; continue; }
    if (n === 'rect' && k.getAttribute('data-hintergrund') && !doc.ebenen.length) {
      var hg = farbWert(k.getAttribute('fill'));
      if (hg) { doc.hintergrund = hg.farbe; continue; }
    }
    if (n === 'g' && doc.ebenen.length < GRENZE.ebenen - 1 && (k.getAttribute('data-ebene') != null || k.getAttributeNS(INK, 'groupmode') === 'layer')) {
      var s = stil(k, s0), eb = Object.assign(neueEbene(), allgemein(k, s));
      eb.sichtbar = s.display !== 'none';
      eb.name = eb.name || 'Ebene ' + (doc.ebenen.length + 1);
      eb.objekte = kinder(k, mal(M, transformLesen(k.getAttribute('transform') || s.transform)), s, 1);
      doc.ebenen.push(eb); lose = null;
    } else {
      var objs = lies(k, M, s0, 1);
      if (!objs.length) continue;
      if (!lose) { lose = neueEbene('Ebene ' + (doc.ebenen.length + 1)); doc.ebenen.push(lose); }
      Array.prototype.push.apply(lose.objekte, objs);
    }
  }
  if (!doc.ebenen.length) doc.ebenen.push(neueEbene('Ebene 1'));
  doc.ebenen.forEach(function (e) { e.deckkraft *= anteil(s0.opacity); });
  doc.aktiv = doc.ebenen.length - 1;
  doc = docPruefen(doc);
  if (!alle(doc).length) hinweis('Keine darstellbaren Objekte gefunden');
  return { doc: doc, hinweise: Object.keys(zaehler).map(function (t) { return zaehler[t] > 1 ? t + ' (' + zaehler[t] + '-mal)' : t; }) };
}

var VektorKern = {
  neuesDoc: neuesDoc, neuesObjekt: neuesObjekt, neueEbene: neueEbene, kopie: kopie, klonen: klonen, neueId: neueId, docPruefen: docPruefen,
  finden: finden, alle: alle,
  matrix: { mal: mal, invers: invers, punkt: punkt, verschieben: verschieben, drehen: drehen, skalieren: skalieren, gleich: gleich },
  transformieren: transformieren, weltTransformieren: weltTransformieren, weltMatrix: weltMatrix, elternMatrix: elternMatrix, setzen: setzen,
  kasten: kasten, kastenWelt: kastenWelt, rahmen: rahmen, drehwinkel: drehwinkel, textMessen: textMessen, bildGroesse: bildGroesse,
  treffer: treffer, imRahmen: imRahmen,
  gruppieren: gruppieren, aufloesen: aufloesen, ordnen: ordnen, ausrichten: ausrichten, verteilen: verteilen, loeschen: loeschen,
  inPfad: inPfad, knotenEinfuegen: knotenEinfuegen, knotenLoeschen: knotenLoeschen, knotenArt: knotenArt, knotenVerschieben: knotenVerschieben,
  griffSetzen: griffSetzen, naechsteStelle: naechsteStelle, freihand: freihand,
  svg: svg, objektSvg: objektSvg, svgLesen: svgLesen
};
if (typeof module !== 'undefined' && module.exports) module.exports = VektorKern;
if (wurzel) wurzel.VektorKern = VektorKern;
})(typeof window !== 'undefined' ? window : null);
