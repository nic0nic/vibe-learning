/*
  vektor-editor.js – Bedienung des Vektorgrafik-Editors (vektor-editor.html). Baut auf vektor-kern.js (K) und vektor-werk.js (W) auf.

  Zeichenfläche: #bild enthält je Ebene ein <g>, darin je Objekt ein <g>, gezeichnet mit K.objektSvg. Neu gezeichnet wird nur,
  was sich geändert hat (abgleichen). #griffe liegt darüber in Bildschirm-Pixeln, deshalb bleiben Griffe bei jedem Zoom gleich groß.
  Ändern: Funktionen verändern doc direkt, danach fertig(). fertig() vergleicht mit dem letzten Stand und legt nur dann einen
  Schritt für Rückgängig an, wenn sich etwas geändert hat. Ein Ziehvorgang ruft fertig() erst am Ende auf und ist damit ein Schritt.
  Unveränderte Objekte teilen sich in allen Ständen dieselbe Kopie (standVon: lebendes Objekt → Kopie im Stand).
  sel = ids der gewählten Objekte, offen = id der geöffneten Gruppe (Doppelklick), dann gilt die Auswahl für ihre Kinder.
  Mit Strg+Umschalt+Klick kann sel auch Objekte aus verschiedenen Gruppen enthalten, aber nie eine Gruppe samt Inhalt (objektWaehlen).
  Speicher im Browser: vektor-doc (Entwurf), vektor-opt (Einstellungen), vektor-farben (eigene Farben), vektor-dock (Fenster rechts).
*/
(function () {
'use strict';
const K = window.VektorKern, W = window.VektorWerk, M = K.matrix, NS = 'http://www.w3.org/2000/svg';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const ls = {
  get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }};
const grenze = (v, a, b) => Math.max(a, Math.min(b, v)), rund = (v, n = 3) => +(+v).toFixed(n);
const ID = [1, 0, 0, 1, 0, 0], MM = 96 / 25.4, FARBE = /^#[0-9a-f]{6}$/i;
const vonHex = h => { const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(String(h).trim()); return m ? '#' + (m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1]).toLowerCase() : null; };

/* ---------- Werkzeuge ---------- */
const ICON = {
  auswahl: '<path d="M6 3l13 9-6 1.2L10.5 20z"/>',
  knoten: '<path d="M4.5 18C6 9 11 6 19 6"/><rect x="2.5" y="16" width="4.5" height="4.5"/><rect x="17" y="3.7" width="4.5" height="4.5"/><path d="M12 13l7 5-3.4.6L14 22z"/>',
  rechteck: '<rect x="4" y="6" width="16" height="12"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/>',
  linie: '<path d="M5 19L19 5"/><path d="M12 5h7v7"/>',
  vieleck: '<path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.1 6.3L12 17.2 6.5 20.3l1.1-6.3L3 9.6l6.3-.8z"/>',
  pfad: '<path d="M12 3l5 9-3 6h-4l-3-6z"/><path d="M12 3v8"/><circle cx="12" cy="12.3" r="1.4"/><path d="M9 21h6"/>',
  freihand: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>',
  text: '<path d="M5 7V4.5h14V7M12 4.5v15M9 19.5h6"/>',
  pipette: '<path d="M14 4l6 6"/><path d="M17 3l4 4-3 3-4-4z"/><path d="M15 9l-9 9-2 3 3-2 9-9"/>',
  hand: '<path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11"/><path d="M11 10V4.5a1.5 1.5 0 0 1 3 0V11"/><path d="M14 10.5V6a1.5 1.5 0 0 1 3 0v8c0 4-2.5 7-6.5 7-3 0-4.5-1.8-6-4.5L3 13.6a1.5 1.5 0 0 1 2.6-1.5L8 15"/>',
  lupe: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/><path d="M8 10.5h5M10.5 8v5"/>',
  gruppe: '<rect x="3" y="3" width="11" height="11"/><rect x="10" y="10" width="11" height="11"/>',
  bild: '<rect x="3" y="5" width="18" height="14"/><path d="M4 17l5-6 4 4 3-3 4 5"/>'
};
const WZ = [   // Buchstaben wie in Inkscape
  {id: 'auswahl', name: 'Auswählen', taste: 'S', hilfe: 'Klick wählt, Ziehen verschiebt, <kbd>Alt</kbd>+Ziehen kopiert. Die Griffe ändern die Größe, der runde dreht. Ein zweiter Klick zeigt Drehgriffe an den Ecken. Doppelklick öffnet Gruppe oder Text.<br><kbd>Strg</kbd> Seitenverhältnis bleibt, gerade verschieben, 15°-Schritte<br><kbd>Umschalt</kbd> mehrere wählen, um die Mitte skalieren, ohne Hilfslinien verschieben'},
  {id: 'knoten', name: 'Knoten bearbeiten', taste: 'N', hilfe: 'Ein Pfad besteht aus Knoten. Ziehe Knoten oder ihre Hebel, um die Form zu ändern. Doppelklick auf die Linie setzt einen neuen Knoten, <kbd>Entf</kbd> löscht ihn.<br><kbd>Strg</kbd> Knoten waagrecht oder senkrecht, Hebel in 15°-Schritten'},
  {id: 'rechteck', name: 'Rechteck', taste: 'R', hilfe: 'Ziehen für ein Rechteck.<br><kbd>Strg</kbd> Quadrat<br><kbd>Umschalt</kbd> von der Mitte aus'},
  {id: 'ellipse', name: 'Ellipse', taste: 'E', hilfe: 'Ziehen für eine Ellipse.<br><kbd>Strg</kbd> Kreis<br><kbd>Umschalt</kbd> von der Mitte aus'},
  {id: 'linie', name: 'Linie und Pfeil', taste: 'L', hilfe: 'Ziehen für eine Linie. Pfeilspitzen stehen rechts bei „Füllung und Kontur“.<br><kbd>Strg</kbd> 15°-Schritte<br><kbd>Umschalt</kbd> ohne Einrasten'},
  {id: 'vieleck', name: 'Vieleck und Stern', taste: '*', hilfe: 'Von der Mitte nach außen ziehen.<br><kbd>Strg</kbd> 15°-Schritte<br><kbd>Umschalt</kbd> ohne Einrasten'},
  {id: 'pfad', name: 'Pfad', taste: 'B', hilfe: 'Klicken setzt eine Ecke, Klicken und Ziehen eine Kurve. Klick auf den ersten Punkt schließt die Form, Doppelklick oder <kbd>Enter</kbd> beendet die Linie. <kbd>Rücktaste</kbd> nimmt den letzten Punkt weg.<br><kbd>Strg</kbd> 15°-Schritte<br><kbd>Umschalt</kbd> ohne Einrasten'},
  {id: 'freihand', name: 'Freihand', taste: 'P', hilfe: 'Zeichnen wie mit einem Stift. Daraus wird ein Pfad mit wenigen Knoten.'},
  {id: 'text', name: 'Text', taste: 'T', hilfe: 'Klicken und losschreiben. Klick auf einen vorhandenen Text ändert ihn. <kbd>Esc</kbd> beendet.'},
  {id: 'pipette', name: 'Pipette', taste: 'D', hilfe: 'Klick nimmt die Farbe eines Objekts als Füllung, <kbd>Umschalt</kbd>+Klick oder rechte Maustaste als Kontur. Ausgewählte Objekte bekommen diese Farbe.'},
  {id: 'hand', name: 'Ansicht verschieben', taste: 'H', hilfe: 'Zieht die Ansicht. Geht auch mit gedrückter <kbd>Leertaste</kbd> oder der mittleren Maustaste.'},
  {id: 'lupe', name: 'Lupe', taste: 'Z', hilfe: 'Klick: vergrößern, <kbd>Umschalt</kbd>+Klick oder rechte Maustaste: verkleinern. Mausrad zoomt immer.'}
];
const TYP = {rechteck: 'Rechteck', ellipse: 'Ellipse', linie: 'Linie', vieleck: 'Vieleck', pfad: 'Pfad', text: 'Text', bild: 'Bild', gruppe: 'Gruppe'};
const icon = id => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICON[id] + '</svg>';

/* ---------- Paletten ---------- */
const PALETTEN = {
  'Grundfarben': ['#000000','#404040','#808080','#c0c0c0','#ffffff','#6e2a1e','#b03a2e','#e8483b','#f2884b','#f7c548','#fbee70','#a6d75b','#45a64f','#1f6e4f','#2b8f9c','#5ec8e3','#3c6fd9','#283480','#6d3fa3','#b25dcc','#f27cc2','#f5c6a2','#c48b5c'],
  'Graustufen': ['#000000','#1f1f1f','#3f3f3f','#5f5f5f','#7f7f7f','#9f9f9f','#bfbfbf','#dfdfdf','#ffffff'],
  'Natur': ['#0f2f1f','#1d5a32','#2f8a3f','#5cb84a','#9ad85c','#d8f08c','#4a3220','#7a5434','#a87c4c','#d4b07a','#1b3a6b','#2f6fb5','#66aee3','#b8e2f8','#f0f4f8','#f6d55c'],
  'Nord': ['#2e3440','#3b4252','#434c5e','#4c566a','#d8dee9','#e5e9f0','#eceff4','#8fbcbb','#88c0d0','#81a1c1','#5e81ac','#bf616a','#d08770','#ebcb8b','#a3be8c','#b48ead'],
  'Im Bild verwendet': null,
  'Eigene Farben': null
};
let eigene = []; try { eigene = JSON.parse(ls.get('vektor-farben') || '[]').filter(f => FARBE.test(f)); } catch (e) {}

/* ---------- Zustand ---------- */
let doc = null, sel = [], offen = null, clip = null, versatz = 0;
let wz = 'auswahl', ziel = 'fuellung';
const STIL = {fuellung: '#88c0d0', kontur: '#2e3440', konturbreite: 2, strich: '', enden: 'rund', ecken: 'spitz', pfeilAnfang: false, pfeilEnde: false};
const opt = {stern: 'nein', zacken: 5, glaetten: 5, schrift: '', groesse: 32, einheit: 'px', bezug: 'auswahl', modell: 'rgb',
  raster: true, einrasten: false, hilfslinien: true, pfadHilfen: false, behalten: false, umriss: false, palette: 'Grundfarben', stil: {...STIL}};
try { const o = JSON.parse(ls.get('vektor-opt') || '{}'); for (const k in opt) if (o[k] != null && typeof o[k] === typeof opt[k]) opt[k] = o[k]; opt.stil = {...STIL, ...opt.stil}; } catch (e) {}
const stil = opt.stil;
const optSpeichern = () => ls.set('vektor-opt', JSON.stringify(opt));
const view = {zoom: 1, x: 0, y: 0, eingepasst: true};
const dock = {breite: null, hoehe: {}, zu: {ausrichten: true, svgcode: true, farben: innerHeight < 800}};   // Fenster rechts; ohne Angabe gilt die Standardgröße
try { const d = JSON.parse(ls.get('vektor-dock') || '{}'); dock.breite = +d.breite || null; Object.assign(dock.hoehe, d.hoehe); Object.assign(dock.zu, d.zu); } catch (e) {}
const buehne = $('#buehne'), ansicht = $('#ansicht'), bildG = $('#bild'), griffeG = $('#griffe');

const ebene = () => doc.ebenen[doc.aktiv];
// Nachschlagen über ein Verzeichnis, damit auch 1000 Objekte flüssig bleiben; indexWeg() nach jeder Änderung am Aufbau
let index = null;
const indexWeg = () => { index = null; };
function verzeichnis() {
  index = new Map(); const geh = (liste, eltern, ebene) => liste.forEach((o, i) => { index.set(o.id, {liste, index: i, eltern, ebene}); if (o.kinder) geh(o.kinder, o, ebene); });
  for (const e of doc.ebenen) geh(e.objekte, null, e);
}
function finden(id) {
  for (let versuch = 0; versuch < 2; versuch++) {
    if (!index) verzeichnis(); const f = index.get(id), o = f && f.liste[f.index]; if (o && o.id === id) return {...f, obj: o}; index = null;
  }
  return null;
}
function weltM(id) { let m = null; for (const o of kette(id)) m = m ? M.mal(o.m, m) : o.m; return m || ID; }   // Geometrie → Blatt
function elternM(id) { let m = null; for (const o of kette(id).slice(1)) m = m ? M.mal(o.m, m) : o.m; return m; }   // null: liegt direkt in der Ebene
const obj = id => finden(id)?.obj || null;
const gewaehlt = () => sel.map(obj).filter(Boolean);
function kette(id) {   // vom Objekt aufwärts: [Objekt, Gruppe, … äußerste Gruppe]
  const k = []; for (let f = finden(id); f; f = f.eltern ? finden(f.eltern.id) : null) k.push(f.obj);
  return k;
}
const elternId = id => kette(id)[1]?.id || null;
const oberstes = id => { const k = kette(id); return k.length ? k[k.length - 1].id : null; };
function blaetter(objs, liste = []) { for (const o of objs) if (o.typ === 'gruppe') blaetter(o.kinder, liste); else liste.push(o); return liste; }
const gesperrt = id => { const f = finden(id); return !f || f.ebene.gesperrt || !f.ebene.sichtbar || kette(id).some(o => o.gesperrt); };
const kn = new Set();   // gewählte Knoten „teil/nummer“
let dreh = '';   // Auswahl (ids), die nach dem zweiten Klick Drehgriffe zeigt
function waehlen(ids, gruppe = offen) { dreh = ''; sel = [...new Set(ids)]; offen = gruppe; kn.clear(); if (stand) { stand.sel = [...sel]; stand.offen = offen; } auswahlNeu(); }

/* ---------- Rückgängig ---------- */
let undo = [], redo = [], stand = null, standVon = new WeakMap();
function tief(v) { if (Array.isArray(v)) return v.map(tief); if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = tief(v[k]); return o; } return v; }
function gleich(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a); return ka.length === Object.keys(b).length && ka.every(k => k in b && gleich(a[k], b[k]));
}
function abbild() {   // unveränderte Objekte: dieselbe Kopie wie im letzten Stand
  const alt = new Map(); if (stand) for (const e of stand.ebenen) for (const o of e.objekte) alt.set(o.id, o);
  return {b: doc.b, h: doc.h, hintergrund: doc.hintergrund, aktiv: doc.aktiv, sel: [...sel], offen,
    ebenen: doc.ebenen.map(e => ({...e, objekte: e.objekte.map(o => {
      const a = standVon.get(o) || alt.get(o.id), k = a && gleich(a, o) ? a : tief(o);
      standVon.set(o, k); return k; })}))};
}
function verschieden(a, b) {
  return a.b !== b.b || a.h !== b.h || a.hintergrund !== b.hintergrund || a.ebenen.length !== b.ebenen.length || a.ebenen.some((e, i) => { const f = b.ebenen[i];
    return e.id !== f.id || e.name !== f.name || e.sichtbar !== f.sichtbar || e.gesperrt !== f.gesperrt || e.deckkraft !== f.deckkraft ||
      e.objekte.length !== f.objekte.length || e.objekte.some((o, j) => o !== f.objekte[j]); });
}
function fertig() {   // nach jeder abgeschlossenen Änderung
  indexWeg(); versetzt.clear(); const neu = abbild();
  if (stand && verschieden(stand, neu)) { undo.push(stand); redo = []; if (undo.length > 100) undo.shift(); }
  stand = neu; allesZeigen(); speichernSpaeter();
}
function zurueck(s) {   // doc auf einen Stand bringen; gleiche Objekte bleiben, damit sie nicht neu gezeichnet werden
  const da = new Map(); for (const e of doc.ebenen) for (const o of e.objekte) da.set(o.id, o);
  doc = {...doc, b: s.b, h: s.h, hintergrund: s.hintergrund, aktiv: s.aktiv, ebenen: s.ebenen.map(e => ({...e, objekte: e.objekte.map(k => {
    const o = da.get(k.id); if (o && standVon.get(o) === k && gleich(o, k)) { schmutz.add(o.id); return o; }
    const n = tief(k); standVon.set(n, k); return n; })}))};
  indexWeg(); versetzt.clear(); stand = s; sel = s.sel.filter(obj); offen = s.offen && obj(s.offen) ? s.offen : null; kn.clear();
  allesZeigen(); speichernSpaeter();
}
const blattKey = () => doc.b + 'x' + doc.h;
function zeitreise(von, nach) {
  if (zug) return; textEnde(); if (pf) return pfadZurueck();
  fertig(); if (!von.length) return; const g = blattKey(); nach.push(stand); zurueck(von.pop()); if (g !== blattKey()) einpassen();
}
const rueck = () => zeitreise(undo, redo), vor = () => zeitreise(redo, undo);

/* ---------- Zeichnen ---------- */
const E = (name, attr, eltern) => { const e = document.createElementNS(NS, name); for (const k in attr) if (attr[k] != null) e.setAttribute(k, attr[k]); if (eltern) eltern.append(e); return e; };
const gemalt = new Map(), ebenenG = new Map(), schmutz = new Set(), versetzt = new Map(), bildUrl = new Map(), parser = new DOMParser();
function bildAdresse(daten) {   // eingebettete Bilder als Blob-Adresse, damit beim Ziehen nicht jedes Mal der ganze Text gelesen wird
  if (!bildUrl.has(daten)) {
    let url = daten;
    try { const [kopf, inhalt] = daten.split(','), bin = atob(inhalt), a = new Uint8Array(bin.length); for (let i = 0; i < a.length; i++) a[i] = bin.charCodeAt(i);
      url = URL.createObjectURL(new Blob([a], {type: /^data:([^;]+)/.exec(kopf)[1]})); } catch (e) {}
    bildUrl.set(daten, url);
  }
  return bildUrl.get(daten);
}
const LEERBILD = 'data:image/png;base64,AAAA';
function gemaltes(o) {   // Objekt → SVG-Knoten, über DOMParser statt innerHTML
  const leicht = q => q.typ === 'gruppe' ? {...q, kinder: q.kinder.map(leicht)} : q.typ === 'bild' ? {...q, daten: LEERBILD} : q;
  const d = parser.parseFromString('<svg xmlns="' + NS + '">' + K.objektSvg({...leicht(o), sichtbar: true}) + '</svg>', 'image/svg+xml'), g = document.createElementNS(NS, 'g');
  if (d.querySelector('parsererror')) return g;
  for (const n of [...d.documentElement.childNodes]) if (n.nodeType === 1) g.append(document.importNode(n, true));
  return bilderRein(g, blaetter([o]).filter(q => q.typ === 'bild'));
}
function bilderRein(g, bilder) {
  const el = [...g.querySelectorAll('image')]; if (el.length === bilder.length) el.forEach((b, i) => b.setAttribute('href', bildAdresse(bilder[i].daten)));
  return g;
}
function angleichen(alt, neu) {   // gleicher Aufbau: nur Attribute übernehmen (Bilder flackern dann nicht)
  const a = alt.childNodes, n = neu.childNodes;
  if (a.length !== n.length || [...a].some((c, i) => c.nodeName !== n[i].nodeName)) { alt.replaceChildren(...n); }
  else for (let i = 0; i < a.length; i++) if (a[i].nodeType === 1) angleichen(a[i], n[i]); else if (a[i].data !== n[i].data) a[i].data = n[i].data;
  for (const t of [...alt.attributes]) if (!neu.hasAttribute(t.name)) alt.removeAttribute(t.name);
  for (const t of neu.attributes) if (alt.getAttribute(t.name) !== t.value) alt.setAttribute(t.name, t.value);
}
function abgleichen() {   // #bild auf den Stand von doc bringen
  const da = new Set(), ebDa = new Set();
  doc.ebenen.forEach((e, i) => {
    ebDa.add(e.id); let g = ebenenG.get(e.id); if (!g) ebenenG.set(e.id, g = document.createElementNS(NS, 'g'));
    if (bildG.childNodes[i] !== g) bildG.insertBefore(g, bildG.childNodes[i] || null);
    g.style.display = e.sichtbar ? '' : 'none'; g.style.opacity = e.deckkraft < 1 ? e.deckkraft : '';
    e.objekte.forEach((o, j) => {
      da.add(o.id); let m = gemalt.get(o.id); const ref = standVon.get(o);
      const v = versetzt.get(o.id);   // wird nur verschoben: das fertige Bild rücken statt neu zeichnen
      if (!m) gemalt.set(o.id, m = {el: gemaltes(v ? v.o : o), ref});
      else if (v) { if (schmutz.has(o.id)) angleichen(m.el, gemaltes(v.o)); }
      else if (m.schub || schmutz.has(o.id) || !ref || m.ref !== ref) { const s = m.el.style.display; angleichen(m.el, gemaltes(o)); m.el.style.display = s; m.ref = ref; }
      m.schub = !!v; if (v) m.el.setAttribute('transform', `translate(${v.x} ${v.y})`);
      if (g.childNodes[j] !== m.el) g.insertBefore(m.el, g.childNodes[j] || null);
      m.el.style.display = o.sichtbar ? '' : 'none';
    });
  });
  for (const [id, m] of gemalt) if (!da.has(id)) { m.el.remove(); gemalt.delete(id); }
  for (const [id, g] of ebenenG) if (!ebDa.has(id)) { g.remove(); ebenenG.delete(id); }
  schmutz.clear();
}
let plan = false, bildAlt = false;
function zeichnen(inhalt) { bildAlt = bildAlt || inhalt === true; if (!plan) { plan = true; requestAnimationFrame(zeichnenJetzt); } }
const geaendert = id => { const t = oberstes(id); if (t) schmutz.add(t); zeichnen(true); };
const schritt = () => opt.einheit === 'mm' ? 5 * MM : 10;   // Abstand des Rasters
const masz = v => opt.einheit === 'mm' ? rund(v / MM, 1) : rund(v, 1);
const laenge = v => masz(v).toLocaleString('de-DE') + ' ' + opt.einheit, paar = (b, h) => masz(b).toLocaleString('de-DE') + ' × ' + laenge(h);
function zeichnenJetzt() {
  plan = false; if (!doc) return;
  if (bildAlt) { bildAlt = false; abgleichen(); }
  const {zoom: z, x, y} = view, b = doc.b * z, h = doc.h * z, flaeche = {x, y, width: b, height: h};
  const setz = (e, a) => { for (const k in a) e.setAttribute(k, a[k]); };
  setz(bildG, {transform: `translate(${x} ${y}) scale(${z})`}); bildG.classList.toggle('umriss', opt.umriss);
  setz($('#papier'), {...flaeche, fill: doc.hintergrund || 'url(#mKaro)'}); setz($('#blattrand'), flaeche);
  setz($('#mKaro'), {patternTransform: `translate(${x} ${y})`});
  const gr = buehne.getBoundingClientRect();
  setz($('#aussen'), {d: `M-9-9H${gr.width + 9}V${gr.height + 9}H-9ZM${x} ${y}h${b}v${h}h${-b}Z`});
  let s = schritt() * z; while (s < 7) s *= 5;
  for (const [id, w, r] of [['#mRaster', s, '#rasterA'], ['#mRaster5', s * 5, '#rasterB']]) {
    setz($(r), flaeche); $(r).style.display = opt.raster ? '' : 'none';
    setz($(id), {width: w, height: w, patternTransform: `translate(${x} ${y})`}); $(id).firstElementChild.setAttribute('d', `M0 0H${w}M0 0V${w}`);
  }
  griffeMalen(); if (tx) textLage();
  $('#stGroesse').textContent = paar(doc.b, doc.h); $('#stZoom').textContent = Math.round(z * 100) + ' %';
}
function einpassen() {
  const r = buehne.getBoundingClientRect(); if (!r.width || !doc) return;
  view.zoom = grenze(Math.min((r.width - 48) / doc.b, (r.height - 48) / doc.h), .02, 8);
  view.x = Math.round((r.width - doc.b * view.zoom) / 2); view.y = Math.round((r.height - doc.h * view.zoom) / 2); view.eingepasst = true; zeichnen();
}
function zoomen(faktor, cx, cy) {
  const r = buehne.getBoundingClientRect(); if (cx == null) { cx = r.width / 2; cy = r.height / 2; }
  const z = grenze(view.zoom * faktor, .02, 64), f = z / view.zoom;
  view.x = cx - (cx - view.x) * f; view.y = cy - (cy - view.y) * f; view.zoom = z; view.eingepasst = false; zeichnen();
}
const schirm = (x, y) => ({x: x * view.zoom + view.x, y: y * view.zoom + view.y});

/* ---------- Auswahlrahmen und Griffe ---------- */
const punkt = (m, x, y) => { const p = M.punkt(m, x, y); return Array.isArray(p) ? {x: p[0], y: p[1]} : p; };
const eckenVon = r => [[r.x, r.y], [r.x + r.b, r.y], [r.x + r.b, r.y + r.h], [r.x, r.y + r.h]].map(([x, y]) => punkt(r.m, x, y));
const rahmenVon = o => { const r = K.rahmen(o), e = elternM(o.id); return e ? {...r, m: M.mal(e, r.m)} : r; };   // mitgedreht
function kastenWelt(objs) {   // achsenparallel auf dem Blatt
  const e = objs.flatMap(o => { const k = K.kasten(o); return k ? eckenVon({m: elternM(o.id) || ID, ...k}) : []; }); if (!e.length) return {x: 0, y: 0, b: 0, h: 0};
  const xs = e.map(p => p.x), ys = e.map(p => p.y), x = Math.min(...xs), y = Math.min(...ys); return {x, y, b: Math.max(...xs) - x, h: Math.max(...ys) - y};
}
function rahmen() { const o = gewaehlt(); return !o.length ? null : o.length === 1 ? rahmenVon(o[0]) : {m: ID, ...kastenWelt(o)}; }
const ZEIGER = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'];
const zeigerFuer = (x, y) => ZEIGER[((Math.round(Math.atan2(y, x) / Math.PI * 4) % 4) + 4) % 4];
function griff(p, daten, zeiger, rundlich, an) {
  const a = {class: 'g' + (an ? ' an' : ''), 'data-griff': daten, style: 'cursor:' + zeiger};
  return rundlich ? E('circle', {...a, cx: p.x, cy: p.y, r: 5}, griffeG) : E('rect', {...a, x: p.x - 4.5, y: p.y - 4.5, width: 9, height: 9}, griffeG);
}
const viereck = (ecken, klasse) => E('path', {class: klasse, d: 'M' + ecken.map(p => p.x + ' ' + p.y).join('L') + 'Z'}, griffeG);
const strecke = (a, b) => E('path', {class: 'hebel', d: `M${a.x} ${a.y}L${b.x} ${b.y}`}, griffeG);
const aufSchirm = r => eckenVon(r).map(p => schirm(p.x, p.y));
function griffLage(r) {   // Lage der acht Griffe auf dem Bildschirm, etwas außerhalb des Objekts
  const e = aufSchirm(r), v = (a, b) => { const l = Math.hypot(b.x - a.x, b.y - a.y); return l < .01 ? null : {x: (b.x - a.x) / l, y: (b.y - a.y) / l, l}; };
  let u = v(e[0], e[1]), w = v(e[0], e[3]);
  if (!u && !w) { u = {x: 1, y: 0, l: 0}; w = {x: 0, y: 1, l: 0}; } else if (!u) u = {x: w.y, y: -w.x, l: 0}; else if (!w) w = {x: -u.y, y: u.x, l: 0};
  const pu = Math.max(5, (26 - u.l) / 2), pw = Math.max(5, (26 - w.l) / 2), mx = (e[0].x + e[2].x) / 2, my = (e[0].y + e[2].y) / 2;
  return {u, w, bei: (hx, hy, plus = 0) => ({x: mx + u.x * hx * (u.l / 2 + pu) + w.x * hy * (w.l / 2 + pw + plus), y: my + u.y * hx * (u.l / 2 + pu) + w.y * hy * (w.l / 2 + pw + plus)})};
}
function pfadD(teile, f) {
  const s = (p, q) => { const r = f(p, q); return rund(r.x) + ' ' + rund(r.y); }; let d = '';
  const kante = (a, b) => a.aus || b.ein ? 'C' + s(...(a.aus || [a.x, a.y])) + ' ' + s(...(b.ein || [b.x, b.y])) + ' ' + s(b.x, b.y) : 'L' + s(b.x, b.y);
  for (const t of teile) { const p = t.punkte; if (!p.length) continue; d += 'M' + s(p[0].x, p[0].y);
    for (let i = 1; i < p.length; i++) d += kante(p[i - 1], p[i]);
    if (t.zu) d += kante(p[p.length - 1], p[0]) + 'Z'; }
  return d;
}
function drehGriff(l, hx, hy) {   // runder Pfeil an der Ecke
  const r = {x: l.u.x * hx + l.w.x * hy, y: l.u.y * hx + l.w.y * hy}, n = Math.hypot(r.x, r.y) || 1, e = l.bei(hx, hy), p = {x: e.x + r.x / n * 5, y: e.y + r.y / n * 5}, g = griff(p, 'drehen:' + hx + ':' + hy, 'grab', true);
  g.setAttribute('r', 10); g.append(titel('Drehen')); E('path', {class: 'drehpfeil', d: 'M-1.5-5.5A6.5 6.5 0 0 1-1.5 5.5M-2.5-2.3L-2-5.6L1.3-5.3M-2.5 2.3L-2 5.6L1.3 5.3', transform: `translate(${p.x} ${p.y}) rotate(${Math.atan2(r.y, r.x) * 180 / Math.PI})`}, griffeG);
}
function kastenGriffe(r) {
  const l = griffLage(r);
  if (dreh === sel.join()) return [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([hx, hy]) => drehGriff(l, hx, hy));
  const d = l.bei(0, -1, 24); strecke(l.bei(0, -1), d); griff(d, 'drehen:0:-1', 'grab', true).append(titel('Drehen'));
  for (const [hx, hy] of [[0, -1], [1, 0], [0, 1], [-1, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    if (hx * hy === 0 && (hx ? l.w.l : l.u.l) < 30) continue;
    griff(l.bei(hx, hy), 'kasten:' + hx + ':' + hy, zeigerFuer(l.u.x * hx + l.w.x * hy, l.u.y * hx + l.w.y * hy));
  }
}
let tip = null;   // Maße neben dem Mauszeiger
function griffeMalen() {
  griffeG.replaceChildren();
  if (offen && obj(offen)) viereck(aufSchirm(rahmenVon(obj(offen))), 'rahmen gruppe');
  const objs = gewaehlt();
  if (!tx && objs.length) {
    const o = objs.length === 1 ? objs[0] : null;
    if (!o) for (const q of objs.slice(0, 200)) viereck(aufSchirm(rahmenVon(q)), 'rahmen einzeln');
    if (o && o.typ === 'linie') {
      const m = weltM(o.id), e = [punkt(m, o.x1, o.y1), punkt(m, o.x2, o.y2)];
      E('path', {class: 'entwurf', d: pfadD([{punkte: e}], schirm), style: 'opacity:.6;stroke-width:1'}, griffeG);
      if (['auswahl', 'knoten'].includes(wz) && !gesperrt(o.id)) e.forEach((p, i) => griff(schirm(p.x, p.y), 'ende:' + i, 'move', true));
    } else if (o && o.typ === 'pfad' && wz === 'knoten') knotenMalen(o);
    else {
      const r = rahmen(); viereck(aufSchirm(r), 'rahmen');
      if (wz === 'auswahl' && !objs.every(q => gesperrt(q.id)) && !(zug && zug.art === 'verschieben' && zug.bewegt)) kastenGriffe(r);
    }
  }
  if (zug && zug.band) { const a = schirm(zug.band.x, zug.band.y); E('rect', {class: 'band', x: a.x, y: a.y, width: zug.band.b * view.zoom, height: zug.band.h * view.zoom}, griffeG); }
  if (zug && zug.art === 'freihand') E('path', {d: 'M' + zug.punkte.map(p => { const s = schirm(p.x, p.y); return s.x + ' ' + s.y; }).join('L'), fill: 'none', stroke: farbwert(stilNeu('pfad', true).kontur), 'stroke-width': Math.max(1, stil.konturbreite * view.zoom), 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}, griffeG);
  const linien = zug ? zug.hilfen : wz === 'pfad' && maus && opt.pfadHilfen ? pfadZiel(bildPunkt(maus), maus).hilfen : null;
  for (const l of linien || []) { const a = l.achse === 'x' ? schirm(l.w, l.a) : schirm(l.a, l.w), b = l.achse === 'x' ? schirm(l.w, l.b) : schirm(l.b, l.w); E('path', {class: 'hilfe', d: `M${a.x} ${a.y}L${b.x} ${b.y}`}, griffeG); }
  if (pf) pfadEntwurf();
  if (tip) { const g = E('g', {class: 'mass'}, griffeG); E('rect', {x: tip.x + 15, y: tip.y + 17, width: tip.text.length * 7.2 + 14, height: 22, rx: 5}, g); E('text', {x: tip.x + 22, y: tip.y + 32}, g).textContent = tip.text; }
}
const titel = t => { const e = E('title', {}); e.textContent = t; return e; };
const farbwert = f => f && typeof f === 'object' ? f.von : f;

/* ---------- Maus und Stift ---------- */
let zug = null, leertaste = false, maus = null, zugPlan = false, keinDoppel = 0;
function bildPunkt(ev) { const r = ansicht.getBoundingClientRect(), sx = ev.clientX - r.left, sy = ev.clientY - r.top; return {x: (sx - view.x) / view.zoom, y: (sy - view.y) / view.zoom, sx, sy}; }
/* Strg beschränkt (Quadrat, Seitenverhältnis, Winkel, eine Richtung), Umschalt schaltet das Einrasten aus (aus) oder geht von der Mitte aus. */
function raste(p, aus) { if (!opt.einrasten || aus) return {x: p.x, y: p.y}; const s = schritt(); return {x: Math.round(p.x / s) * s, y: Math.round(p.y / s) * s}; }
function aufStrahl(z, e, u, aus, a, mitte, um) {   // e nur in Richtung u verschieben, bis es einrastet → {x, y, t}; a, mitte, um: wie bei fangePunkt
  z.hilfen = null; if (aus) return {...e, t: 0};
  const lang = Math.hypot(u.x, u.y), f = {}; let t = null;
  for (const c of ['x', 'y']) { if (Math.abs(u[c]) < 1e-6) continue; const g = fange(z.ziele, c, mitte ? [[e[c], 'p'], [(a[c] + e[c]) / 2, 'm', 2]] : [[e[c], 'p']]); if (!g) continue;
    const w = g.d / u[c]; if (Math.abs(w) * lang > 12 / view.zoom) continue; f[c] = {...g, w}; if (t === null || Math.abs(w) < Math.abs(t)) t = w; }
  if (t === null) { const c = Math.abs(u.x) >= Math.abs(u.y) ? 'x' : 'y', s = schritt(); t = opt.einrasten && u[c] ? (Math.round(e[c] / s) * s - e[c]) / u[c] : 0; }
  const q = {x: e.x + u.x * t, y: e.y + u.y * t, t}, passt = g => g && Math.abs(g.w - t) * lang < .01 && g;
  z.hilfen = hilfen(passt(f.x), passt(f.y), zwischen(um ? {x: 2 * a.x - q.x, y: 2 * a.y - q.y} : a, q)); return q;
}
function linienPunkt(z, p, ev, a) {   // zweites Ende einer Strecke ab a, mit Strg in 15°-Schritten
  if (!ev.ctrlKey) return fangePunkt(z, p, ev.shiftKey, a);
  const w = Math.round(Math.atan2(p.y - a.y, p.x - a.x) / (Math.PI / 12)) * Math.PI / 12, u = {x: Math.cos(w), y: Math.sin(w)}, l = (p.x - a.x) * u.x + (p.y - a.y) * u.y;
  return aufStrahl(z, {x: a.x + u.x * l, y: a.y + u.y * l}, u, ev.shiftKey, a);
}
function gerade(a, q, ev) {   // Strg: nur waagrecht oder senkrecht von a aus; Umschalt: ohne Raster
  const r = raste(q, ev.shiftKey); if (!ev.ctrlKey) return r; return Math.abs(q.x - a.x) >= Math.abs(q.y - a.y) ? {x: r.x, y: a.y} : {x: a.x, y: r.y};
}
/* Hilfslinien: Mitte (m) und Kanten (k) des Blatts und der sichtbaren Objekte. Gesammelt wird einmal am Anfang des Ziehens. */
function fangZiele(ohne = [], an = opt.hilfslinien) {
  const ziele = {x: [], y: [], an}; if (!ziele.an) return ziele;
  const raus = new Set([...ohne.flatMap(id => kette(id).map(q => q.id)), ...kette(offen).map(q => q.id)]), r = buehne.getBoundingClientRect(), l = -view.x / view.zoom, o = -view.y / view.zoom, rechts = l + r.width / view.zoom, unten = o + r.height / view.zoom;
  const dazu = (k, blatt) => { const x = [k.y, k.y + k.h, blatt], y = [k.x, k.x + k.b, blatt];
    ziele.x.push([k.x + k.b / 2, 'm', ...x], [k.x, 'k', ...x], [k.x + k.b, 'k', ...x]); ziele.y.push([k.y + k.h / 2, 'm', ...y], [k.y, 'k', ...y], [k.y + k.h, 'k', ...y]); };
  dazu({x: 0, y: 0, b: doc.b, h: doc.h}, true);
  const nimm = liste => { for (const q of liste) { if (!q.sichtbar || raus.has(q.id)) continue; const k = kastenWelt([q]); if (k.x + k.b >= l && k.x <= rechts && k.y + k.h >= o && k.y <= unten) dazu(k, false); } };
  for (const e of doc.ebenen) if (e.sichtbar) nimm(e.objekte); if (offen && obj(offen)) nimm(obj(offen).kinder);
  return ziele;
}
// werte: [Stelle, Art 'm' | 'k' | 'p' (Punkt, passt zu allem), Gewicht (2: die Maus muss doppelt so weit wandern)] → {d, ziel} oder null
function fange(ziele, achse, werte, aus) {
  if (!ziele || !ziele.an || aus) return null; let gut = null, note = 6 / view.zoom;
  for (const [w, art, f = 1] of werte) for (const z of ziele[achse]) {
    if (!(art === 'p' || art === z[1] || art === 'k' && z[4] && z[1] === 'm')) continue;
    const d = (z[0] - w) * f, n = Math.abs(d); if (n > 6 / view.zoom) continue; const wert = z[1] === 'm' ? n - 1.5 / view.zoom : n;   // Mitte geht knapp vor Kante
    if (!gut || wert < note) { gut = {d, ziel: z}; note = wert; }
  }
  return gut;
}
function hilfen(fx, fy, k) {   // Linien über das Ziel und das gezogene Objekt (k) hinweg
  return [[fx, 'x', k.y, k.y + k.h], [fy, 'y', k.x, k.x + k.b]].filter(h => h[0]).map(([f, achse, a, b]) => ({achse, w: f.ziel[0], a: Math.min(a, f.ziel[2]), b: Math.max(b, f.ziel[3])}));
}
const zwischen = (a, q) => ({x: Math.min(a.x, q.x), y: Math.min(a.y, q.y), b: Math.abs(q.x - a.x), h: Math.abs(q.y - a.y)});
function fangePunkt(z, p, aus, a, mitte, um) {   // Punkt an Hilfslinien, sonst am Raster; a: Gegenecke, mitte: auch die Mitte dazwischen einrasten, um: a ist die Mitte
  const r = raste(p, aus), wx = [[p.x, 'p']], wy = [[p.y, 'p']]; if (mitte) { wx.push([(a.x + p.x) / 2, 'm', 2]); wy.push([(a.y + p.y) / 2, 'm', 2]); }
  const fx = fange(z.ziele, 'x', wx, aus), fy = fange(z.ziele, 'y', wy, aus), q = {x: fx ? p.x + fx.d : r.x, y: fy ? p.y + fy.d : r.y};
  z.hilfen = hilfen(fx, fy, zwischen(um ? {x: 2 * a.x - q.x, y: 2 * a.y - q.y} : a || q, q)); return q;
}
function trefferBei(p) {   // Objekt unter der Maus, in einer geöffneten Gruppe deren Kind
  const tol = 5 / view.zoom;
  const t = offen && K.treffer(doc, p.x, p.y, tol, {in: offen}); if (t) return t;
  return K.treffer(doc, p.x, p.y, tol);
}
function zeichenbar() {
  const e = ebene(); if (e.sichtbar && !e.gesperrt) return true;
  meldung('Die Ebene „' + e.name + '“ ist ' + (e.sichtbar ? 'gesperrt.' : 'ausgeblendet.'), true); return false;
}
const merkeOrig = ids => ids.filter(id => !gesperrt(id)).map(id => { const f = finden(id); return {id, o: tief(f.obj), p: elternM(id), liste: f.liste, index: f.index, oben: oberstes(id)}; });
function verwandeln(orig, T) {   // alle gemerkten Objekte vom Ausgangszustand aus mit T (Blattkoordinaten) verändern
  const schub = T[0] === 1 && T[1] === 0 && T[2] === 0 && T[3] === 1; versetzt.clear();
  for (const q of orig) {
    const n = tief(q.o); K.transformieren(n, q.p ? M.mal(M.invers(q.p), M.mal(T, q.p)) : T);
    q.liste[q.index] = n; if (schub && !q.p) versetzt.set(q.id, {o: q.o, x: T[4], y: T[5]}); else schmutz.add(q.oben); if (n.kinder) indexWeg();
  }
  zeichnen(true); objektWerte();
}
const zeigerSetzen = c => { ansicht.style.cursor = c; };
function zeigerNormal() { zeigerSetzen({auswahl: 'default', knoten: 'default', hand: 'grab', lupe: 'zoom-in', pipette: 'copy', text: 'text'}[wz] || 'crosshair'); }

ansicht.addEventListener('contextmenu', e => e.preventDefault());
ansicht.addEventListener('pointerdown', ev => {
  if (zug || !doc) return;
  ev.preventDefault(); schliesseMenues(); maus = ev;
  const textWar = !!tx, p = bildPunkt(ev), rechts = ev.button === 2, g = ev.target.dataset ? ev.target.dataset.griff : null;
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();   // offenes Feld übernehmen
  textEnde(); ansicht.setPointerCapture(ev.pointerId);
  if (ev.button === 1 || leertaste || wz === 'hand') { zug = {art: 'pan', sx: ev.clientX, sy: ev.clientY, vx: view.x, vy: view.y}; buehne.classList.add('zieht'); return; }
  if (wz === 'lupe') return zoomen(rechts || ev.shiftKey ? 1 / 1.5 : 1.5, p.sx, p.sy);
  if (wz === 'pipette') return pipette(p, rechts || ev.shiftKey);
  if (rechts) return;
  if (wz === 'pfad') return pfadKlick(p, ev);
  if (g) return griffStart(g, p, ev);
  if (wz === 'knoten') return knotenStart(p, ev);
  if (wz === 'auswahl') return auswahlStart(p, ev);
  if (wz === 'text') {
    const t = K.treffer(doc, p.x, p.y, 4 / view.zoom, {tief: true}), o = t && obj(t);
    if (o && o.typ === 'text' && !gesperrt(t)) { waehlen([t], elternId(t)); return textStart(o); }
    if (textWar) return nachZeichnen();   // Klick daneben beendet nur das Schreiben
    if (!zeichenbar()) return;
    const q = raste(p, ev.shiftKey), n = K.neuesObjekt('text', {x: rund(q.x), y: rund(q.y), text: '', groesse: opt.groesse, schrift: opt.schrift, fuellung: stil.kontur || farbwert(stil.fuellung) || '#000000', kontur: null});
    ebene().objekte.push(n); sel = [n.id]; offen = null; zeichnen(true); textStart(n, true); auswahlNeu(); return;
  }
  if (!zeichenbar()) return;
  if (wz === 'freihand') { zug = {art: 'freihand', punkte: [{x: p.x, y: p.y}]}; return zeichnen(); }
  zug = {art: 'form', typ: wz, ziele: fangZiele(), id: null, sx: p.sx, sy: p.sy}; zug.a = fangePunkt(zug, p, ev.shiftKey && (wz === 'linie' || wz === 'vieleck')); zug.start = zug.hilfen; zug.hilfen = null;
});
ansicht.addEventListener('pointermove', ev => {
  if (zug && zug.art === 'freihand') for (const q of ev.getCoalescedEvents ? ev.getCoalescedEvents() : []) ZUEGE.freihand(zug, bildPunkt(q));   // auch schnelle Striche genau
  maus = ev; if (!zugPlan) { zugPlan = true; requestAnimationFrame(() => { zugPlan = false; if (maus) bewegung(maus); }); }
});
function bewegung(ev) {
  const p = bildPunkt(ev);
  $('#stPos').textContent = 'x ' + masz(p.x).toLocaleString('de-DE') + ', y ' + masz(p.y).toLocaleString('de-DE');
  if (!zug) { if (pf) { pf.maus = p; pf.ev = ev; } if (pf || wz === 'pfad' && opt.pfadHilfen) zeichnen(); return; }
  const z = zug;
  if (z.art === 'pan') { view.x = z.vx + ev.clientX - z.sx; view.y = z.vy + ev.clientY - z.sy; view.eingepasst = false; return zeichnen(); }
  if (!z.bewegt && z.sx != null && Math.hypot(p.sx - z.sx, p.sy - z.sy) < 3) return;
  const erstes = !z.bewegt; z.bewegt = true; ZUEGE[z.art](z, p, ev, erstes); zeichnen();
}
function ende(ev) {
  if (!zug) return;
  if (ev.type === 'pointerup') bewegung(ev);   // letzte Lage nicht verlieren
  const z = zug; zug = null; tip = null; buehne.classList.remove('zieht'); zeigerNormal(); zeichnen();
  if (z.art === 'pan') return;
  if (ev.type !== 'pointerup') return pf ? null : zurueck(stand);
  (ENDEN[z.art] || fertig)(z, ev);
}
for (const art of ['keydown', 'keyup']) document.addEventListener(art, e => {   // Strg und Umschalt wirken sofort, auch ohne Mausbewegung
  const k = {Control: 'ctrlKey', Shift: 'shiftKey', Alt: 'altKey'}[e.key]; if (!k || e.repeat || !maus || !zug && wz !== 'pfad') return;
  if (zug && k === 'altKey') e.preventDefault();
  maus = {clientX: maus.clientX, clientY: maus.clientY, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, [k]: art === 'keydown'}; bewegung(maus);
});
ansicht.addEventListener('pointerup', ende);
ansicht.addEventListener('pointercancel', ende);
ansicht.addEventListener('pointerleave', () => { if (!zug) { maus = null; $('#stPos').textContent = '–'; if (wz === 'pfad') zeichnen(); } });
buehne.addEventListener('wheel', ev => { ev.preventDefault(); if (zug) return; const p = bildPunkt(ev), d = ev.deltaMode ? ev.deltaY * 33 : ev.deltaY;
  zoomen(Math.exp(-grenze(d, -120, 120) * (ev.ctrlKey ? .008 : .002)), p.sx, p.sy); }, {passive: false});
ansicht.addEventListener('dblclick', ev => {
  const p = bildPunkt(ev); if (performance.now() < keinDoppel || ev.button) return;
  if (wz === 'knoten') return knotenNeu(p);
  if (wz !== 'auswahl') return;
  const id = trefferBei(p), o = id && obj(id); if (!o) return; dreh = '';   // der zweite Klick hat auf Drehgriffe umgeschaltet
  if (o.typ === 'gruppe') { offen = id; const k = trefferBei(p); waehlen(k && k !== id ? [k] : [], id); meldung('Gruppe geöffnet. Esc oder ein Klick daneben schließt sie.'); }
  else if (o.typ === 'text' && !gesperrt(id)) { waehlen([id]); textStart(o); }
  else if (o.typ === 'pfad') { waehlen([id]); werkzeug('knoten'); }
});

/* Auswählen, Verschieben, Skalieren, Drehen */
function imRahmenPunkt(p) { const r = rahmen(); if (!r || !r.b || !r.h) return false; const q = punkt(M.invers(r.m), p.x, p.y); return q.x >= r.x && q.y >= r.y && q.x <= r.x + r.b && q.y <= r.y + r.h; }
function auswahlStart(p, ev) {
  const id = trefferBei(p), dazu = ev.shiftKey, start = {sx: p.sx, sy: p.sy, a: p, kopie: ev.altKey, dazu, id};
  if (!id && !dazu && sel.length && imRahmenPunkt(p)) { zug = {art: 'verschieben', ...start, klick: 'leer'}; return; }   // leere Formen lassen sich auch innen anfassen
  if (!id) { zug = {art: 'band', ...start, dazu: dazu ? [...sel] : []}; return; }
  if (ev.ctrlKey) { zug = {art: 'verschieben', ...start, klick: 'tief', tief: K.treffer(doc, p.x, p.y, 5 / view.zoom, {tief: true}) || id}; return; }   // erst beim Loslassen steht fest, ob geklickt oder gezogen wird
  const war = sel.includes(id); zug = {art: 'verschieben', ...start, klick: !war ? null : dazu ? 'raus' : 'wechsel'};
  if (!war) objektWaehlen(id, dazu);
}
function objektWaehlen(id, dazu, tiefer) {   // dazu: Auswahl ergänzen, nie eine Gruppe zusammen mit ihrem Inhalt
  const g = tiefer ? elternId(id) : offen && kette(id).some(o => o.id === offen) ? offen : null, mit = (a, b) => kette(a).some(o => o.id === b);
  waehlen(dazu ? [...sel.filter(s => !mit(id, s) && !mit(s, id)), id] : [id], g); ebeneVon(id);
}
function ebeneVon(id) { const f = finden(id), i = f ? doc.ebenen.indexOf(f.ebene) : -1; if (i >= 0 && i !== doc.aktiv) { doc.aktiv = i; if (stand) stand.aktiv = i; ebenenListe(); } }
function griffStart(g, p, ev) {
  const [art, a, b] = g.split(':'), r = rahmen(), basis = {a: p, sx: p.sx, sy: p.sy, r, orig: merkeOrig(sel)};
  zeigerSetzen(ev.target.style.cursor);
  if (art === 'kasten') {
    const hx = +a, hy = +b, ecke = punkt(r.m, r.x + r.b * (hx + 1) / 2, r.y + r.h * (hy + 1) / 2);
    zug = {...basis, art: 'skalieren', ziele: fangZiele(sel), hx, hy, dx: ecke.x - p.x, dy: ecke.y - p.y, inv: M.invers(r.m)};
  } else if (art === 'drehen') { zeigerSetzen('grabbing'); zug = {...basis, art: 'drehen', mitte: punkt(r.m, r.x + r.b / 2, r.y + r.h / 2), gegen: punkt(r.m, r.x + r.b * (1 - a) / 2, r.y + r.h * (1 - b) / 2), grund: sel.length === 1 ? drehung(obj(sel[0])) : 0}; }
  else if (art === 'ende') zug = {...basis, art: 'ende', ziele: fangZiele(sel), nr: +a, id: sel[0]};
  else knotenGriff(art, a, b, p, ev);
}
const ZUEGE = {
  verschieben(z, p, ev, erstes) {
    if (erstes) {
      if (z.klick === 'tief' && !kette(z.tief).some(o => sel.includes(o.id))) objektWaehlen(z.id, z.dazu);
      z.orig = merkeOrig(sel); if (!z.orig.length) return meldung('Das Objekt ist gesperrt.', true);
      if (z.kopie) { kopienEinsetzen(z.orig.map(q => q.id)); z.orig = merkeOrig(sel); }
      z.r = kastenWelt(z.orig.map(q => obj(q.id))); z.ziele = fangZiele(sel); zeigerSetzen(z.kopie ? 'copy' : 'move');
    }
    if (!z.r) return;
    let dx = p.x - z.a.x, dy = p.y - z.a.y;
    const aus = ev.shiftKey, nurX = ev.ctrlKey && Math.abs(dx) >= Math.abs(dy), nurY = ev.ctrlKey && !nurX; if (nurX) dy = 0; if (nurY) dx = 0;
    const k = {x: z.r.x + dx, y: z.r.y + dy, b: z.r.b, h: z.r.h}, q = raste(k, aus);
    const fx = !nurY && fange(z.ziele, 'x', [[k.x + k.b / 2, 'm'], [k.x, 'k'], [k.x + k.b, 'k']], aus), fy = !nurX && fange(z.ziele, 'y', [[k.y + k.h / 2, 'm'], [k.y, 'k'], [k.y + k.h, 'k']], aus);
    if (!nurY) dx = fx ? dx + fx.d : q.x - z.r.x; if (!nurX) dy = fy ? dy + fy.d : q.y - z.r.y; z.hilfen = hilfen(fx, fy, {...k, x: z.r.x + dx, y: z.r.y + dy});
    verwandeln(z.orig, M.verschieben(rund(dx, 2), rund(dy, 2)));
  },
  skalieren(z, p, ev) {   // (ax, ay) bleibt liegen: gegenüber oder mit Umschalt die Mitte
    const r = z.r, um = ev.shiftKey, hx = um ? 0 : z.hx, hy = um ? 0 : z.hy, q0 = {x: p.x + z.dx, y: p.y + z.dy}, ax = r.x + r.b * (1 - hx) / 2, ay = r.y + r.h * (1 - hy) / 2, lx = r.b * z.hx / (um ? 2 : 1), ly = r.h * z.hy / (um ? 2 : 1);
    const nichtGedreht = Math.abs(r.m[1]) < 1e-6 && Math.abs(r.m[2]) < 1e-6, fest = punkt(r.m, ax, ay), innen = c => punkt(z.inv, c.x, c.y); let sx, sy; z.hilfen = null;
    const mind = (s, l) => l && Math.abs(s * l) < 1 ? (s < 0 ? -1 : 1) / Math.abs(l) : s;   // nie ganz zusammendrücken
    if (!ev.ctrlKey) {
      let c = raste(q0);
      if (nichtGedreht) { const werte = a => um ? [[q0[a], 'p']] : [[q0[a], 'p'], [(q0[a] + fest[a]) / 2, 'm', 2]], fx = z.hx && fange(z.ziele, 'x', werte('x')), fy = z.hy && fange(z.ziele, 'y', werte('y'));
        c = {x: fx ? q0.x + fx.d : c.x, y: fy ? q0.y + fy.d : c.y}; const m = punkt(r.m, r.x + r.b / 2, r.y + r.h / 2), ecke = punkt(r.m, r.x, r.y), andere = (a, h) => um || !h ? 2 * m[a] - (h ? c[a] : ecke[a]) : fest[a];
        z.hilfen = hilfen(fx, fy, zwischen({x: andere('x', z.hx), y: andere('y', z.hy)}, {x: z.hx ? c.x : ecke.x, y: z.hy ? c.y : ecke.y})); }
      const q = innen(c); sx = mind(lx ? (q.x - ax) / lx : 1, r.b); sy = mind(ly ? (q.y - ay) / ly : 1, r.h);
    } else {   // Seitenverhältnis bleibt: Hilfslinien gelten nur für eine Richtung, die andere folgt
      const q = innen(q0), n = lx * lx + ly * ly, s = n ? ((q.x - ax) * lx + (q.y - ay) * ly) / n : 1, bei = f => punkt(r.m, ax + lx * f, ay + ly * f), e1 = bei(1);
      sx = sy = mind(s + (n ? aufStrahl(nichtGedreht ? z : {}, bei(s), {x: e1.x - fest.x, y: e1.y - fest.y}, false, fest, !um, um).t : 0), Math.max(r.b, r.h));
    }
    verwandeln(z.orig, M.mal(r.m, M.mal(M.skalieren(sx, sy, ax, ay), z.inv)));
    const e = eckenVon({...r, b: r.b * sx, h: r.h * sy}); tip = {x: p.sx, y: p.sy, text: paar(Math.hypot(e[1].x - e[0].x, e[1].y - e[0].y), Math.hypot(e[3].x - e[0].x, e[3].y - e[0].y))};
  },
  drehen(z, p, ev) {
    const c = ev.shiftKey ? z.gegen : z.mitte, s = ev.ctrlKey ? 15 : 1, w = Math.round((z.grund + (Math.atan2(p.y - c.y, p.x - c.x) - Math.atan2(z.a.y - c.y, z.a.x - c.x)) * 180 / Math.PI) / s) * s;
    verwandeln(z.orig, M.drehen(w - z.grund, c.x, c.y)); tip = {x: p.sx, y: p.sy, text: ((w % 360) + 360) % 360 + '°'};
  },
  ende(z, p, ev) {
    const o = obj(z.id), m = weltM(z.id), fest = z.nr ? punkt(m, o.x1, o.y1) : punkt(m, o.x2, o.y2);
    const q = linienPunkt(z, p, ev, fest);
    linienEnde(o, z.nr, q); geaendert(z.id); objektWerte(); tip = {x: p.sx, y: p.sy, text: laenge(Math.hypot(q.x - fest.x, q.y - fest.y))};
  },
  band(z, p) { z.band = {x: Math.min(z.a.x, p.x), y: Math.min(z.a.y, p.y), b: Math.abs(p.x - z.a.x), h: Math.abs(p.y - z.a.y)}; },
  form(z, p, ev) {
    const a = z.a, kasten = z.typ === 'rechteck' || z.typ === 'ellipse', um = kasten && ev.shiftKey; let g, text, q;
    if (z.typ === 'linie') q = linienPunkt(z, p, ev, a);
    else if (z.typ === 'vieleck') { q = raste(p, ev.shiftKey); z.hilfen = z.start; }
    else if (!ev.ctrlKey) q = fangePunkt(z, p, false, a, !um, um);
    else { const u = {x: p.x < a.x ? -1 : 1, y: p.y < a.y ? -1 : 1}, m = Math.max(Math.abs(p.x - a.x), Math.abs(p.y - a.y)); q = aufStrahl(z, {x: a.x + u.x * m, y: a.y + u.y * m}, u, false, a, !um, um); }
    const l = Math.hypot(q.x - a.x, q.y - a.y), mal = um ? 2 : 1, b = Math.max(.5, Math.abs(q.x - a.x) * mal), h = kasten && ev.ctrlKey ? b : Math.max(.5, Math.abs(q.y - a.y) * mal), x = um ? a.x - b / 2 : Math.min(a.x, q.x), y = um ? a.y - h / 2 : Math.min(a.y, q.y);
    if (z.typ === 'rechteck') { g = {x, y, b, h}; text = paar(b, h); }
    else if (z.typ === 'ellipse') { g = {cx: x + b / 2, cy: y + h / 2, rx: b / 2, ry: h / 2}; text = paar(b, h); }
    else if (z.typ === 'linie') { g = {x1: a.x, y1: a.y, x2: q.x, y2: q.y}; text = laenge(l); }
    else { const s = ev.ctrlKey ? 15 : 1, w = Math.round((Math.atan2(q.y - a.y, q.x - a.x) * 180 / Math.PI + 90) / s) * s;
      g = {cx: a.x, cy: a.y, radius: Math.max(.5, l), zacken: opt.zacken, stern: opt.stern === 'ja', innen: .45, winkel: ((w % 360) + 360) % 360}; text = 'Radius ' + laenge(l); }
    for (const k in g) if (typeof g[k] === 'number') g[k] = rund(g[k], 2);
    if (!z.id) { const n = K.neuesObjekt(z.typ, {...stilNeu(z.typ), ...g}); ebene().objekte.push(n); z.id = n.id; offen = null; sel = [n.id]; kn.clear(); }
    else Object.assign(obj(z.id), g);
    geaendert(z.id); tip = {x: p.sx, y: p.sy, text};
  },
  freihand(z, p) { const l = z.punkte[z.punkte.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) * view.zoom >= 1.5) z.punkte.push({x: p.x, y: p.y}); }
};
function linienEnde(o, nr, welt) { const q = punkt(M.invers(weltM(o.id)), welt.x, welt.y); if (nr) { o.x2 = rund(q.x, 2); o.y2 = rund(q.y, 2); } else { o.x1 = rund(q.x, 2); o.y1 = rund(q.y, 2); } }
const ENDEN = {
  verschieben(z) {
    if (z.bewegt) return fertig();
    if (z.klick === 'leer') waehlen([], null);
    else if (z.klick === 'raus' || z.klick === 'tief' && z.dazu && sel.includes(z.tief)) { const id = z.klick === 'raus' ? z.id : z.tief; waehlen(sel.filter(s => s !== id)); }
    else if (z.klick === 'tief') objektWaehlen(z.tief, z.dazu, true);
    else if (z.klick === 'wechsel') { dreh = dreh ? '' : sel.join(); zeichnen(); }
  },
  band(z) {
    if (!z.bewegt) { if (!z.dazu.length) waehlen([], null); return; }
    const r = z.band, drin = o => { const k = kastenWelt([o]); return k.x >= r.x && k.y >= r.y && k.x + k.b <= r.x + r.b && k.y + k.h <= r.y + r.h; };
    waehlen([...z.dazu, ...(offen ? obj(offen).kinder.filter(o => o.sichtbar && !o.gesperrt && drin(o)).map(o => o.id) : K.imRahmen(doc, r))]);
  },
  form(z) { if (!z.id) return meldung('Zum Zeichnen die Maustaste gedrückt halten und ziehen.'); fertig(); nachZeichnen(); },
  freihand(z) {
    if (z.punkte.length < 2) return;
    const a = z.punkte[0], b = z.punkte[z.punkte.length - 1], zu = z.punkte.length > 8 && Math.hypot(a.x - b.x, a.y - b.y) * view.zoom < 10;
    const teile = K.freihand(z.punkte, (.4 + opt.glaetten * .4) / view.zoom); if (zu && teile[0]) teile[0].zu = true;
    neuerPfad(teile, zu, {enden: 'rund', ecken: 'rund'});
  }
};
const nachZeichnen = () => { if (!opt.behalten) werkzeug('auswahl'); };
function neuerPfad(teile, zu, mehr) { const n = K.neuesObjekt('pfad', {...stilNeu('pfad', !zu), ...mehr, teile}); ebene().objekte.push(n); sel = [n.id]; offen = null; fertig(); }
function stilNeu(typ, offenerPfad) {   // Einstellungen für ein neues Objekt
  const s = tief(stil), linie = typ === 'linie' || offenerPfad; if (!linie) { delete s.pfeilAnfang; delete s.pfeilEnde; }
  if (linie) { s.kontur = s.kontur || farbwert(s.fuellung) || '#000000'; s.konturbreite = s.konturbreite || 1; s.fuellung = null; }
  return s;
}
function reihenfolge(ids) { const da = new Set(ids), aus = []; const geh = l => { for (const o of l) { if (da.has(o.id)) aus.push(o.id); if (o.kinder) geh(o.kinder); } }; for (const e of doc.ebenen) geh(e.objekte); return aus; }
function kopienEinsetzen(ids) {   // Kopien über den Originalen in derselben Liste, danach sind die Kopien gewählt
  ids = reihenfolge(ids); const ziele = new Map();
  for (const id of ids) { const f = finden(id); if (!ziele.has(f.liste)) ziele.set(f.liste, []); ziele.get(f.liste).push(K.kopie(f.obj)); }
  sel = []; for (const [liste, neu] of ziele) { liste.push(...neu); for (const n of neu) sel.push(n.id); }
  kn.clear(); for (const id of sel) geaendert(id);
}

/* ---------- Pfad zeichnen ---------- */
let pf = null;   // {punkte, maus}
let pfZiele = null;   // Hilfslinien für neue Punkte, gilt bis sich Zeichnung oder Ansicht ändert
function pfadZiel(p, ev) {   // wohin der nächste Punkt kommt → {x, y, hilfen}
  const letzter = pf && pf.punkte[pf.punkte.length - 1], z = {ziele: null};
  if (opt.pfadHilfen && !ev.shiftKey) {
    const key = [view.x, view.y, view.zoom, offen].join(); if (!pfZiele || pfZiele.stand !== stand || pfZiele.key !== key) pfZiele = {stand, key, ziele: fangZiele([], true)};
    z.ziele = {an: true, x: [...pfZiele.ziele.x], y: [...pfZiele.ziele.y]}; for (const q of pf ? pf.punkte : []) { z.ziele.x.push([q.x, 'k', q.y, q.y]); z.ziele.y.push([q.y, 'k', q.x, q.x]); }
  }
  const q = letzter ? linienPunkt(z, p, ev, letzter) : fangePunkt(z, p, ev.shiftKey);
  return letzter && Math.hypot(q.x - letzter.x, q.y - letzter.y) < .5 ? raste(p, ev.shiftKey) : {...q, hilfen: z.hilfen};   // nicht auf den letzten Punkt selbst
}
function pfadKlick(p, ev) {
  const nah = (a, d) => { const s = schirm(a.x, a.y); return Math.hypot(s.x - p.sx, s.y - p.sy) < d; };
  if (pf && pf.punkte.length > 1) {
    if (nah(pf.punkte[pf.punkte.length - 1], 5)) return pfadFertig(false);   // zweiter Klick eines Doppelklicks
    if (nah(pf.punkte[0], 9)) { zug = {art: 'pfadgriff', p: pf.punkte[0], schliessen: true, sx: p.sx, sy: p.sy}; return; }
  }
  if (!pf) { if (!zeichenbar()) return; waehlen([], null); pf = {punkte: [], maus: p}; }
  const q = pfadZiel(p, ev);
  const n = {x: rund(q.x, 2), y: rund(q.y, 2), ein: null, aus: null, art: 'eck'}; pf.punkte.push(n); zug = {art: 'pfadgriff', p: n, sx: p.sx, sy: p.sy}; zeichnen();
}
ZUEGE.pfadgriff = (z, p, ev) => { const q = linienPunkt({}, p, ev, z.p);
  z.p.art = 'glatt'; z.p.aus = [rund(q.x, 2), rund(q.y, 2)]; z.p.ein = [rund(2 * z.p.x - q.x, 2), rund(2 * z.p.y - q.y, 2)]; pf.maus = p; };
ENDEN.pfadgriff = z => { if (z.schliessen) pfadFertig(true); };
function pfadEntwurf() {
  const l = pf.punkte, m = pf.maus, letzter = l[l.length - 1]; E('path', {class: 'entwurf', d: pfadD([{punkte: l}], schirm)}, griffeG);
  if (m && letzter && !zug) { const q = pf.ev ? pfadZiel(m, pf.ev) : m; E('path', {class: 'entwurf', d: pfadD([{punkte: [letzter, q]}], schirm), 'stroke-dasharray': '4 4'}, griffeG); }
  if (letzter && letzter.aus) for (const h of [letzter.ein, letzter.aus]) { const b = schirm(...h); strecke(schirm(letzter.x, letzter.y), b); E('circle', {class: 'g', cx: b.x, cy: b.y, r: 4}, griffeG).style.pointerEvents = 'none'; }
  l.forEach((q, i) => { griff(schirm(q.x, q.y), '', 'crosshair', q.art === 'glatt', i === 0 && l.length > 1).style.pointerEvents = 'none'; });
}
function pfadFertig(zu, bleibt) {
  const p = pf; pf = null; zug = null; keinDoppel = performance.now() + 500; if (!p || p.punkte.length < 2) return zeichnen();
  neuerPfad([{zu, punkte: p.punkte}], zu); if (!bleibt) nachZeichnen();
}
function pfadZurueck() { pf.punkte.pop(); if (!pf.punkte.length) pf = null; zeichnen(); }

/* ---------- Knoten bearbeiten ---------- */
const knObj = () => { const o = sel.length === 1 && obj(sel[0]); return o && o.typ === 'pfad' ? o : null; };
const knTeil = k => k.split('/').map(Number);
function knotenMalen(o) {
  const m = weltM(o.id), s = (x, y) => { const p = punkt(m, x, y); return schirm(p.x, p.y); }, fest = gesperrt(o.id);
  E('path', {class: 'entwurf', d: pfadD(o.teile, s), style: 'opacity:.6'}, griffeG);
  const hebel = []; for (const k of kn) { const [t, i] = knTeil(k), q = o.teile[t]?.punkte[i]; if (q) for (const h of ['ein', 'aus']) if (q[h]) { const b = s(...q[h]); strecke(s(q.x, q.y), b); hebel.push([b, 'hebel:' + k + ':' + h]); } }
  o.teile.forEach((t, ti) => t.punkte.forEach((q, i) => { const g = griff(s(q.x, q.y), 'kn:' + ti + '/' + i, 'move', q.art === 'glatt', kn.has(ti + '/' + i)); if (fest) g.style.pointerEvents = 'none'; }));
  if (!fest) for (const [b, d] of hebel) griff(b, d, 'pointer', true).setAttribute('r', 4);
}
function knotenStart(p, ev) {
  const t = K.treffer(doc, p.x, p.y, 5 / view.zoom, {tief: true});
  if (t && !sel.includes(t)) { waehlen([t], elternId(t)); ebeneVon(t); return; }
  zug = {art: 'knband', a: p, sx: p.sx, sy: p.sy, dazu: ev.shiftKey ? [...kn] : [], treffer: t};
}
ZUEGE.knband = ZUEGE.band;
ENDEN.knband = z => {
  const o = knObj(); kn.clear();
  if (!z.bewegt || !o) { if (!z.treffer) waehlen([], null); }
  else { z.dazu.forEach(k => kn.add(k)); const m = weltM(o.id), r = z.band;
    o.teile.forEach((t, ti) => t.punkte.forEach((q, i) => { const p = punkt(m, q.x, q.y); if (p.x >= r.x && p.y >= r.y && p.x <= r.x + r.b && p.y <= r.y + r.h) kn.add(ti + '/' + i); })); }
  knotenKnoepfe(); zeichnen();
};
function knotenGriff(art, k, h, p, ev) {
  const o = knObj(); if (!o) return; const allein = !ev.shiftKey && k; let raus = null;
  if (art === 'kn') {
    raus = ev.shiftKey && kn.has(k) && k;   // abwählen erst beim Loslassen, so lässt sich auch ziehen
    if (!ev.shiftKey && !kn.has(k)) kn.clear(); kn.add(k); knotenKnoepfe();
  }
  const [t, i] = knTeil(k), q = o.teile[t].punkte[i];
  zug = {art: art === 'kn' ? 'knoten' : 'hebel', id: o.id, o: tief(o), t, i, h, a: p, sx: p.sx, sy: p.sy, m: weltM(o.id), start: {x: q.x, y: q.y}, allein, raus}; zeichnen();
}
ZUEGE.knoten = (z, p, ev) => {
  const o = obj(z.id), s = punkt(z.m, z.start.x, z.start.y); let q = {x: s.x + p.x - z.a.x, y: s.y + p.y - z.a.y};
  q = gerade(s, q, ev);
  const l = punkt(M.invers(z.m), q.x, q.y), dx = l.x - z.start.x, dy = l.y - z.start.y, v = g => g && [rund(g[0] + dx, 2), rund(g[1] + dy, 2)];
  for (const k of kn) { const [t, i] = knTeil(k), a = z.o.teile[t].punkte[i]; Object.assign(o.teile[t].punkte[i], {x: rund(a.x + dx, 2), y: rund(a.y + dy, 2), ein: v(a.ein), aus: v(a.aus)}); }
  geaendert(z.id); objektWerte();
};
ENDEN.knoten = z => { if (z.bewegt) return fertig(); if (z.raus) { kn.delete(z.raus); knotenKnoepfe(); zeichnen(); } if (z.allein) { kn.clear(); kn.add(z.allein); knotenKnoepfe(); zeichnen(); } };
ZUEGE.hebel = (z, p, ev) => {
  const q = obj(z.id).teile[z.t].punkte[z.i], w = linienPunkt({}, p, ev, punkt(z.m, q.x, q.y)), l = punkt(M.invers(z.m), w.x, w.y), alt = z.o.teile[z.t].punkte[z.i], g = z.h === 'ein' ? 'aus' : 'ein';
  q[z.h] = [rund(l.x, 2), rund(l.y, 2)];
  if (ev.altKey) { q.art = 'eck'; q[g] = alt[g]; }   // Alt: die beiden Seiten trennen
  else if (alt.art === 'glatt' && alt[g]) { q.art = 'glatt'; const len = Math.hypot(alt[g][0] - q.x, alt[g][1] - q.y), d = Math.hypot(l.x - q.x, l.y - q.y); if (d > .01) q[g] = [rund(q.x - (l.x - q.x) / d * len, 2), rund(q.y - (l.y - q.y) / d * len, 2)]; }
  geaendert(z.id);
};
function knotenNeu(p) {   // Doppelklick auf die Linie
  const o = knObj(); if (!o || gesperrt(o.id)) return; const e = elternM(o.id) || ID, l = punkt(M.invers(e), p.x, p.y), n = K.naechsteStelle(o, l.x, l.y); if (!n) return;
  const q = punkt(e, n.x, n.y), a = schirm(q.x, q.y), t = o.teile[n.teil], vorher = t.punkte.length; if (Math.hypot(a.x - p.sx, a.y - p.sy) > 9) return;
  K.knotenEinfuegen(o, n.teil, n.nach, n.t); if (t.punkte.length > vorher) { kn.clear(); kn.add(n.teil + '/' + (n.nach + 1)); } geaendert(o.id); fertig(); knotenKnoepfe();
}
const knListe = () => [...kn].map(knTeil).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
function knotenWeg() {
  const o = knObj(); if (!o || !kn.size || gesperrt(o.id)) return; for (const [t, i] of knListe()) if (o.teile[t]) K.knotenLoeschen(o, t, i);
  o.teile = o.teile.filter(t => t.punkte.length > 1); kn.clear(); if (!o.teile.length) { K.loeschen(doc, [o.id]); sel = []; } fertig(); knotenKnoepfe();
}
function knotenArt(art) { const o = knObj(); if (!o || !kn.size || gesperrt(o.id)) return; for (const [t, i] of knListe()) K.knotenArt(o, t, i, art); fertig(); }
function knotenKnoepfe() {
  if (wz !== 'knoten') return; const o = knObj(), q = sel.length === 1 && obj(sel[0]);
  $('#knPfad').hidden = !o; $('#knForm').hidden = !(q && umwandelbar(q));
  for (const b of $$('#knPfad .seg button,#knPfad [data-cmd="knMinus"]')) b.disabled = !kn.size;
  if (o) $('#knZu').textContent = o.teile.every(t => t.zu) ? 'Pfad öffnen' : 'Pfad schließen';
}
const umwandelbar = o => ['rechteck', 'ellipse', 'vieleck', 'linie'].includes(o.typ);

/* ---------- Text auf der Zeichenfläche ---------- */
const SCHRIFTEN = ['Arial, sans-serif', 'Verdana, sans-serif', 'Georgia, serif', 'Times New Roman, serif', 'Courier New, monospace', 'Comic Sans MS, cursive', 'Impact, sans-serif'];
// Das SVG zeigt den Text, darüber liegt ein durchsichtiges Textfeld mit Schreibmarke und Markierung.
let tx = null;   // {id, el}
const textName = t => 'Text' + (t.trim() ? ' „' + t.trim().split('\n')[0].slice(0, 20) + '“' : '');
function textSetzen(o, t) { if (!o.name || /^Text( |$)/.test(o.name)) o.name = textName(t); o.text = t; }
function textStart(o, neu) {
  textEnde(); const el = document.createElement('textarea'); el.id = 'textfeld'; el.value = o.text; el.spellcheck = false; el.wrap = 'off'; el.setAttribute('aria-label', 'Text bearbeiten');
  tx = {id: o.id, el}; buehne.append(el);
  el.oninput = () => { textSetzen(obj(tx.id), el.value); geaendert(tx.id); textLage(); const f = $('#objekt textarea'); if (f) f.value = el.value; };
  el.onkeydown = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); textEnde(); nachZeichnen(); } };
  el.onblur = () => setTimeout(() => { if (tx && tx.el === el && document.hasFocus() && document.activeElement !== el) textEnde(); });
  textLage(); el.focus(); if (!neu) el.select(); zeichnen();
}
function textEnde() {
  if (!tx) return; const t = tx; tx = null; t.el.remove(); const o = obj(t.id);
  if (o && !o.text.trim()) { K.loeschen(doc, [t.id]); sel = sel.filter(i => i !== t.id); }
  fertig();
}
function textLage() {
  const o = obj(tx.id); if (!o) return; const zeile = (o.zeilenabstand || 1.25) * o.groesse, k = K.textMessen({...o, text: o.text || ' '}), m = weltM(o.id), z = view.zoom, rand = o.groesse, s = tx.el.style;
  const links = o.anker === 'mitte' ? o.x - k.b / 2 - rand : o.anker === 'rechts' ? o.x - k.b - 2 * rand : o.x;
  s.font = `${o.kursiv ? 'italic ' : ''}${o.fett ? 'bold ' : ''}${o.groesse}px/${zeile}px ${o.schrift}`; s.width = k.b + 2 * rand + 'px'; s.height = o.text.split('\n').length * zeile + 'px';
  s.textAlign = {mitte: 'center', rechts: 'right'}[o.anker] || 'left';
  s.transform = `matrix(${m.slice(0, 4).map(v => v * z)},${m[4] * z + view.x},${m[5] * z + view.y}) translate(${links}px,${o.y - grundlinie(o, zeile)}px)`;
}
const messG = document.createElement('canvas').getContext('2d');
function grundlinie(o, zeile) {   // Abstand Oberkante der Zeile → Grundlinie, wie ihn das Textfeld setzt
  messG.font = `${o.kursiv ? 'italic ' : ''}${o.fett ? 'bold ' : ''}100px ${o.schrift}`; const t = messG.measureText('x');
  return zeile / 2 + (t.fontBoundingBoxAscent - t.fontBoundingBoxDescent) / 200 * o.groesse;
}

/* ---------- Füllung und Kontur ---------- */
const stilTeile = () => blaetter(gewaehlt()).filter(o => o.typ !== 'bild');
const nurLinien = () => { const t = stilTeile(); return sel.length ? t.length > 0 && t.every(o => o.typ === 'linie') : wz === 'linie'; };
const anzeige = () => { const t = stilTeile(); return t.find(o => o.typ !== 'linie') || t[0] || stil; };
function stilSetzen(aend, lebend) {   // gilt für die Auswahl und für neue Objekte; lebend: während des Ziehens an einem Regler
  const t = stilTeile(), frei = t.filter(o => !gesperrt(o.id));
  if (t.length && !frei.length) meldung('Das Objekt ist gesperrt.', true);
  for (const o of frei) {
    for (const k in aend) { if (k === 'fuellung' && o.typ === 'linie' || k.startsWith('pfeil') && !pfeilbar(o)) continue; o[k] = tief(aend[k]); }
    if (aend.kontur && !o.konturbreite) o.konturbreite = 1;
    geaendert(o.id);
  }
  Object.assign(stil, tief(aend)); if (aend.kontur && !stil.konturbreite) stil.konturbreite = 1;
  optSpeichern(); if (lebend) stilZeigen(); else fertig();
}
const pfeilbar = o => o.typ === 'linie' || o.typ === 'pfad' && o.teile.some(t => !t.zu);
const wirkZiel = () => ziel === 'fuellung' && nurLinien() ? 'kontur' : ziel;
function aktuelleFarbe() { const a = anzeige(), z = wirkZiel(); return z === 'kontur' ? a.kontur : z === 'nach' && a.fuellung && a.fuellung.art ? a.fuellung.nach : farbwert(a.fuellung); }
function farbeSetzen(z, f, lebend) {
  if (z === 'kontur') return stilSetzen({kontur: f}, lebend);
  const v = anzeige().fuellung; if (f && v && v.art) return stilSetzen({fuellung: {...v, [z === 'nach' ? 'nach' : 'von']: f}}, lebend);
  stilSetzen({fuellung: f}, lebend);
}
function zielSetzen(z) { ziel = z; stilZeigen(); }
function stilZeigen() {
  if (!doc) return; const a = anzeige(), f = a.fuellung, v = f && f.art ? f : null, t = stilTeile(), da = !sel.length || t.length;
  const dick = a.kontur ? a : t.find(o => o.kontur);   // erstes Objekt mit Kontur
  const linig = t.length ? t.some(pfeilbar) : ['linie', 'pfad', 'freihand'].includes(wz);
  const nimmt = {fuellung: !nurLinien(), winkel: !nurLinien() && v && v.art === 'linear', kontur: true, dicke: !!dick, strich: !!a.kontur, rund: !!a.kontur && (!t.length || t.some(o => o.typ !== 'text')), ecken: t.length ? t.some(o => !['linie', 'ellipse', 'text'].includes(o.typ)) : wz !== 'linie' && wz !== 'ellipse', enden: linig || !!a.strich, pfeil: linig, deck: sel.length > 0};
  for (const e of $$('[data-zeile]')) e.hidden = !(nimmt[e.dataset.zeile] && (da || e.dataset.zeile === 'deck'));
  for (const b of $$('#fuellArt button')) b.classList.toggle('an', b.dataset.v === (v ? v.art : f ? 'farbe' : 'keine'));
  for (const b of $$('#konturArt button')) b.classList.toggle('an', b.dataset.v === (a.kontur ? 'farbe' : 'keine'));
  const wert = (id, w) => { const e = $(id); if (document.activeElement !== e || e.type === 'range' || e.type === 'checkbox') e.value = w; };
  $('#fVon').hidden = !f; $('#fNach').hidden = !v; if (f) wert('#fVon', farbwert(f)); if (v) { wert('#fNach', v.nach); wert('#fWinkel', v.winkel || 0); $('#fWinkelZ').textContent = Math.round(v.winkel || 0) + '°'; }
  $('#kFarbe').hidden = !a.kontur; if (a.kontur) wert('#kFarbe', a.kontur); if (dick) { wert('#kBreite', rund(dick.konturbreite || 0, 2)); wert('#kRegler', dick.konturbreite || 0); } wert('#kStrich', a.strich || '');
  $('#kEcken').checked = a.ecken === 'rund'; $('#kEnden').checked = a.enden === 'rund';
  const p = t.find(pfeilbar) || stil; $('#pfeilAnfang').checked = !!p.pfeilAnfang; $('#pfeilEnde').checked = !!p.pfeilEnde;
  const o = gewaehlt()[0], d = Math.round((o ? o.deckkraft : 1) * 100); $('#oDeck').value = d; $('#oDeckZ').textContent = d + ' %';
  // Farbfelder im Werkzeugkasten
  const z = wirkZiel(), linie = nurLinien();
  for (const [id, c, n] of [['#swFuell', linie ? null : f, 'Füllung'], ['#swKontur', a.kontur, 'Kontur']]) { const e = $(id);
    e.style.background = c && c.art ? `linear-gradient(135deg,${c.von},${c.nach})` : c || ''; e.classList.toggle('keine', !c); e.classList.toggle('ziel', (z === 'kontur') === (n === 'Kontur')); e.title = n + (c ? '' : ': keine') + ' – klicken zum Ändern'; }
  const akt = aktuelleFarbe(); if (document.activeElement !== $('#hex')) $('#hex').value = akt || ''; $('#hex').placeholder = 'keine';
  $('#hex').title = (z === 'kontur' ? 'Kontur' : 'Füllung') + ' als Hex-Code'; $('#farbZiel').textContent = z === 'kontur' ? 'Kontur' : z === 'nach' && v ? 'Füllung, 2. Farbe' : 'Füllung';
  reglerZeigen(akt); paletteMarkieren(akt);
}
for (const [id, z] of [['Fuell', 'fuellung'], ['Kontur', 'kontur']]) {
  $('#sw' + id).onclick = () => { zielSetzen(z); const p = $('#pick' + id); p.value = aktuelleFarbe() || '#000000'; p.click(); };
  $('#pick' + id).oninput = e => farbeSetzen(wirkZiel(), e.target.value, true); $('#pick' + id).onchange = () => fertig();
}
for (const [id, z] of [['#fVon', 'fuellung'], ['#fNach', 'nach'], ['#kFarbe', 'kontur']]) {
  $(id).addEventListener('click', () => zielSetzen(z)); $(id).oninput = e => farbeSetzen(z, e.target.value, true); $(id).onchange = () => fertig();
}
$('#tausch').onclick = () => { const a = anzeige(); stilSetzen({fuellung: a.kontur, kontur: farbwert(a.fuellung)}); };
$('#std').onclick = () => stilSetzen({fuellung: '#ffffff', kontur: '#000000'});
$('#hex').oninput = e => { const c = vonHex(e.target.value); if (c && e.target.value.replace('#', '').length === 6) farbeSetzen(wirkZiel(), c, true); };
$('#hex').onchange = e => { const c = vonHex(e.target.value); if (c) farbeSetzen(wirkZiel(), c); e.target.value = aktuelleFarbe() || ''; };
$('#fuellArt').onclick = e => { const b = e.target.closest('button'); if (!b) return; const f = anzeige().fuellung, c = farbwert(f) || '#88c0d0', w = b.dataset.v; ziel = 'fuellung';
  stilSetzen({fuellung: w === 'keine' ? null : w === 'farbe' ? c : {art: w, von: c, nach: f && f.nach || '#ffffff', winkel: f && f.winkel || 0}}); };
$('#konturArt').onclick = e => { const b = e.target.closest('button'); if (!b) return; ziel = 'kontur'; stilSetzen({kontur: b.dataset.v === 'keine' ? null : anzeige().kontur || '#2e3440'}); };
$('#fWinkel').oninput = e => { const f = anzeige().fuellung; if (f && f.art) stilSetzen({fuellung: {...f, winkel: +e.target.value}}, true); };
$('#fWinkel').onchange = () => fertig();
$('#kBreite').oninput = e => { const v = parseFloat(e.target.value); if (v >= 0) stilSetzen({konturbreite: Math.min(200, v)}, true); };
$('#kBreite').onchange = e => { fertig(); stilZeigen(); };
$('#kRegler').oninput = e => stilSetzen({konturbreite: +e.target.value}, true);
$('#kRegler').onchange = () => fertig();
$('#kStrich').onchange = e => stilSetzen({strich: e.target.value});
$('#kEcken').onchange = e => stilSetzen({ecken: e.target.checked ? 'rund' : 'spitz'});
$('#kEnden').onchange = e => stilSetzen({enden: e.target.checked ? 'rund' : 'stumpf'});
for (const k of ['pfeilAnfang', 'pfeilEnde']) $('#' + k).onchange = e => stilSetzen({[k]: e.target.checked});
$('#oDeck').oninput = e => { for (const o of gewaehlt()) if (!gesperrt(o.id)) { o.deckkraft = e.target.value / 100; geaendert(o.id); } $('#oDeckZ').textContent = e.target.value + ' %'; };
$('#oDeck').onchange = () => fertig();

/* ---------- Farben: Farbmodell und Paletten ---------- */
const MODELL = {rgb: {namen: ['R', 'G', 'B'], lang: ['Rot', 'Grün', 'Blau'], max: 255, info: '0 bis 255'}, cmyk: {namen: ['C', 'M', 'Y', 'K'], lang: ['Cyan', 'Magenta', 'Gelb (Yellow)', 'Schwarz (Key)'], max: 100, info: 'in %, Näherung'}};
let cmyk = null;   // eingestellte CMYK-Werte; mehrere ergeben dieselbe RGB-Farbe, deshalb gemerkt
const hexVon = (modell, w) => W.farbe.rgbZuHex(modell === 'rgb' ? w : W.farbe.cmykZuRgb(w));
function reglerBauen() {
  const m = MODELL[opt.modell], r = $('#regler'); r.replaceChildren(); $('#modellInfo').textContent = m.info;
  m.namen.forEach((n, i) => {
    const l = document.createElement('label'); l.textContent = n; l.title = m.lang[i]; r.append(l);
    for (const typ of ['range', 'number']) { const e = document.createElement('input'); e.type = typ; e.min = 0; e.max = m.max; e.dataset.i = i; e.setAttribute('aria-label', m.lang[i]); if (typ === 'number') e.className = 'feld';
      e.oninput = () => { if (e.value === '') return; const w = m.namen.map((_, j) => grenze(Math.round(+$(`#regler input[type=${j === i ? typ : 'number'}][data-i="${j}"]`).value) || 0, 0, m.max)); if (opt.modell === 'cmyk') cmyk = w; farbeSetzen(wirkZiel(), hexVon(opt.modell, w), true); };
      e.onchange = () => { fertig(); }; r.append(e); }
  });
}
function reglerZeigen(farbe) {
  const rgb = W.farbe.hexZuRgb(farbe || '#000000'); let w = rgb;
  if (opt.modell === 'cmyk') { if (!cmyk || hexVon('cmyk', cmyk) !== (farbe || '#000000')) cmyk = W.farbe.rgbZuCmyk(rgb).map(Math.round); w = cmyk; }
  for (const e of $$('#regler input')) if (document.activeElement !== e) e.value = Math.round(w[e.dataset.i]);
}
function bildFarben() { const m = new Set(); for (const o of blaetter(doc.ebenen.flatMap(e => e.objekte))) for (const f of [o.fuellung, o.kontur]) if (f && f.art) { m.add(f.von); m.add(f.nach); } else if (f) m.add(f); return [...m].sort(); }
let palKey = '';
function paletteZeigen() {
  const w = opt.palette in PALETTEN ? opt.palette : 'Grundfarben', liste = w === 'Im Bild verwendet' ? bildFarben() : w === 'Eigene Farben' ? eigene : PALETTEN[w], key = w + liste.join(); if (key === palKey) return; palKey = key;
  $('#palMinus').hidden = w !== 'Eigene Farben'; const p = $('#palette'); p.replaceChildren();
  for (const f of [null, ...liste]) { const b = document.createElement('button'); b.type = 'button'; if (f) b.style.background = b.dataset.f = f; else b.className = 'keine';
    b.title = (f || 'keine Farbe') + ' (Klick: Füllung, Umschalt+Klick: Kontur)'; p.append(b); }
  if (!liste.length) { const d = document.createElement('div'); d.className = 'leer'; d.textContent = w === 'Eigene Farben' ? 'Noch keine. Mit + die aktuelle Farbe aufnehmen.' : 'Noch keine Farben im Bild.'; p.append(d); }
  paletteMarkieren(aktuelleFarbe());
}
function paletteMarkieren(f) { for (const b of $$('#palette button')) b.classList.toggle('fg', (b.dataset.f || null) === (f || null)); }
$('#palette').addEventListener('contextmenu', e => e.preventDefault());
$('#palette').addEventListener('pointerdown', e => {   // Klick: Füllung, Umschalt+Klick oder rechts: Kontur
  const b = e.target.closest('button'); if (!b || e.button === 1) return; const kontur = e.shiftKey || e.button === 2;
  if (kontur || ziel === 'kontur') ziel = kontur ? 'kontur' : 'fuellung'; farbeSetzen(wirkZiel(), b.dataset.f || null);
});
for (const n in PALETTEN) $('#palWahl').append(new Option(n, n));
$('#palWahl').value = opt.palette in PALETTEN ? opt.palette : 'Grundfarben';
$('#palWahl').onchange = e => { opt.palette = e.target.value; optSpeichern(); paletteZeigen(); };
$('#palMinus').onclick = () => { const f = aktuelleFarbe(); if (!eigene.includes(f)) return meldung('Die aktuelle Farbe ist nicht dabei.'); eigene = eigene.filter(x => x !== f); ls.set('vektor-farben', JSON.stringify(eigene)); paletteZeigen(); };
$('#palPlus').onclick = () => { const f = aktuelleFarbe(); if (!f) return; if (!eigene.includes(f)) eigene.push(f); ls.set('vektor-farben', JSON.stringify(eigene)); $('#palWahl').value = opt.palette = 'Eigene Farben'; optSpeichern(); paletteZeigen(); };
function pipette(p, kontur) {
  const t = K.treffer(doc, p.x, p.y, 4 / view.zoom, {tief: true}), o = t && obj(t); if (!o) return meldung('Hier ist kein Objekt.');
  if (o.typ === 'bild') return meldung('Ein Pixelbild hat keine Füllung und keine Kontur.');
  const f = farbwert(o.fuellung) || o.kontur; if (!f) return; ziel = kontur ? 'kontur' : 'fuellung'; farbeSetzen(wirkZiel(), f); meldung('Farbe ' + f + ' übernommen.');
}

/* ---------- Werkzeugkasten ---------- */
for (const w of WZ) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'wz'; b.dataset.wz = w.id; b.title = w.name + ' (' + w.taste + ')'; b.setAttribute('aria-label', w.name);
  b.innerHTML = icon(w.id); b.onclick = () => werkzeug(w.id); $('#werkzeuge').append(b);
}
function werkzeug(id) {
  textEnde(); if (pf && id !== 'pfad') pfadFertig(false, true); if (id !== wz) kn.clear(); wz = id; const w = WZ.find(x => x.id === id);
  for (const b of $$('.wz')) b.classList.toggle('an', b.dataset.wz === id);
  $('#wzTitel').textContent = w.name; $('#wzHilfe').innerHTML = w.hilfe;
  for (const z of $$('[data-fuer]')) z.hidden = !z.dataset.fuer.split(' ').includes(id);
  buehne.classList.toggle('ziehen', id === 'hand'); zeigerNormal(); knotenKnoepfe(); stilZeigen(); zeichnen();
}
for (const e of $$('[data-opt]')) {
  const k = e.dataset.opt, zahl = typeof opt[k] === 'number', haken = e.type === 'checkbox', alle = () => { for (const x of $$(`[data-opt="${k}"]`)) if (haken) x.checked = opt[k]; else x.value = opt[k]; };
  if (k === 'schrift') { for (const s of SCHRIFTEN) e.append(new Option(s.split(',')[0].replace(/['"]/g, ''), s)); if (!SCHRIFTEN.includes(opt.schrift)) opt.schrift = SCHRIFTEN[0]; }
  e.addEventListener(e.type === 'number' ? 'change' : 'input', () => { opt[k] = zahl ? grenze(Math.round(+e.value) || 0, +e.min, +e.max) : haken ? e.checked : e.value; alle(); optSpeichern(); }); alle();
}
for (const s of $$('[data-seg]')) {
  const k = s.dataset.seg, zeigen = () => { for (const b of s.querySelectorAll('button')) b.classList.toggle('an', b.dataset.v === opt[k]); };
  s.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; opt[k] = b.dataset.v; zeigen(); optSpeichern();
    if (k === 'einheit') { objektFenster(true); zeichnen(); } if (k === 'modell') { reglerBauen(); stilZeigen(); } });
  zeigen();
}

/* ---------- Fenster rechts: einklappen, Höhe und Breite ---------- */
const dockEl = $('.dock.rechts'), fenster = n => $(`[data-fenster="${n}"]`);
function dockZeigen() {
  dockEl.style.width = dock.breite ? dock.breite + 'px' : '';
  for (const f of $$('[data-fenster]')) {
    const n = f.dataset.fenster, inhalt = f.querySelector('.inhalt');
    f.classList.toggle('zu', !!dock.zu[n]); f.querySelector('.klapp').setAttribute('aria-expanded', !dock.zu[n]);
    if (inhalt) { inhalt.style.height = dock.hoehe[n] ? dock.hoehe[n] + 'px' : ''; inhalt.classList.toggle('fest', !!dock.hoehe[n]); }
  }
  zeichnen();
}
function dockSpeichern() { ls.set('vektor-dock', JSON.stringify(dock)); }
for (const b of $$('.klapp')) {
  b.onclick = () => { const n = b.closest('[data-fenster]').dataset.fenster; dock.zu[n] = !dock.zu[n]; dockZeigen(); dockSpeichern(); codeZeigen(); };
  b.onkeydown = ev => { if (ev.key === ' ' || ev.key === 'Enter') ev.stopPropagation(); };
}
// messen(): Ausgangswert und Grenzen, setzen(null) = Standardgröße, richtung: Vorzeichen der Mausbewegung
function zieher(el, achse, richtung, messen, setzen) {
  let start = null;
  const auf = (m, d) => { setzen(Math.round(Math.max(m.min, Math.min(Math.max(m.min, m.max), m.wert + d * richtung)))); dockZeigen(); };
  el.addEventListener('pointerdown', ev => { if (ev.button) return; ev.preventDefault(); el.setPointerCapture(ev.pointerId); start = {pos: ev[achse], m: messen()}; el.classList.add('an'); });
  el.addEventListener('pointermove', ev => { if (start && ev[achse] !== start.pos || start?.bewegt) { start.bewegt = true; auf(start.m, ev[achse] - start.pos); } });
  el.addEventListener('lostpointercapture', () => { if (start?.bewegt) dockSpeichern(); start = null; el.classList.remove('an'); });
  el.addEventListener('dblclick', () => { setzen(null); dockZeigen(); dockSpeichern(); });
  el.addEventListener('keydown', ev => {
    const d = (achse === 'clientY' ? {ArrowUp: -10, ArrowDown: 10} : {ArrowLeft: -10, ArrowRight: 10})[ev.key];
    if (d) { ev.preventDefault(); ev.stopPropagation(); auf(messen(), d); dockSpeichern(); }
  });
}
for (const el of $$('[data-hoch]')) { const n = el.dataset.hoch; zieher(el, 'clientY', 1, () => ({wert: fenster(n).querySelector('.inhalt').offsetHeight, min: 44, max: 600}), v => { dock.hoehe[n] = v; }); }
zieher($('#dockBreite'), 'clientX', -1, () => ({wert: dockEl.offsetWidth, min: 210, max: Math.min(600, innerWidth / 2)}), v => { dock.breite = v; });

/* ---------- Fenster Objekt: Geometrie ---------- */
const lang = v => masz(v), kurz = v => opt.einheit === 'mm' ? v * MM : v;   // Anzeige ↔ px
const skala = o => { const m = weltM(o.id), x = Math.hypot(m[0], m[1]) || 1; return {x, y: Math.abs(m[0] * m[3] - m[1] * m[2]) / x || 1}; };
function lage(r) { const c = punkt(r.m, r.x + r.b / 2, r.y + r.h / 2), e = eckenVon(r), b = Math.hypot(e[1].x - e[0].x, e[1].y - e[0].y), h = Math.hypot(e[3].x - e[0].x, e[3].y - e[0].y); return {x: c.x - b / 2, y: c.y - h / 2, b, h, c}; }   // wie vor dem Drehen
function schieben(dx, dy) { if (dx || dy) verwandeln(merkeOrig(sel), M.verschieben(dx, dy)); }
function mitLage(fn) { const a = lage(rahmen()); fn(); const b = lage(rahmen()); schieben(a.x - b.x, a.y - b.y); }   // linke obere Ecke bleibt
function strecken(b, h) { const r = rahmen(), l = lage(r), sx = b && l.b ? Math.max(.1, b) / l.b : 1, sy = h && l.h ? Math.max(.1, h) / l.h : 1; mitLage(() => verwandeln(merkeOrig(sel), M.mal(r.m, M.mal(M.skalieren(sx, sy, r.x, r.y), M.invers(r.m))))); }
function geoFelder() {   // [Beschriftung, Hilfe, lesen(), schreiben(px)] – Längen werden in px oder mm gezeigt
  const o = sel.length === 1 ? obj(sel[0]) : null, ich = () => obj(sel[0]), W0 = (x, y) => punkt(weltM(sel[0]), x, y);
  const ort = (bx, by) => [[bx[0], bx[1], () => W0(ich()[bx[2]], ich()[by[2]]).x, v => schieben(v - W0(ich()[bx[2]], ich()[by[2]]).x, 0)], [by[0], by[1], () => W0(ich()[bx[2]], ich()[by[2]]).y, v => schieben(0, v - W0(ich()[bx[2]], ich()[by[2]]).y)]];
  const eck = [['x', 'Abstand vom linken Rand', () => lage(rahmen()).x, v => schieben(v - lage(rahmen()).x, 0)], ['y', 'Abstand vom oberen Rand', () => lage(rahmen()).y, v => schieben(0, v - lage(rahmen()).y)]];
  const groesse = (setB, setH) => [['B', 'Breite', () => lage(rahmen()).b, setB || (v => strecken(v, 0)), .1], ['H', 'Höhe', () => lage(rahmen()).h, setH || (v => strecken(0, v)), .1]];
  const masse = (k, s, min = .1) => [() => ich()[k] * skala(ich())[s], v => { K.setzen(ich(), {[k]: rund(v / skala(ich())[s])}); geaendert(sel[0]); }, min];
  if (!o) return [...eck, ...groesse()];
  if (o.typ === 'rechteck') return [...eck, ...groesse(v => mitLage(() => { K.setzen(ich(), {b: rund(v / skala(ich()).x)}); geaendert(sel[0]); }), v => mitLage(() => { K.setzen(ich(), {h: rund(v / skala(ich()).y)}); geaendert(sel[0]); })), ['r', 'Radius der abgerundeten Ecken', ...masse('r', 'x', 0)]];
  if (o.typ === 'ellipse') return [...ort(['mx', 'Mittelpunkt x', 'cx'], ['my', 'Mittelpunkt y', 'cy']), ['rx', 'Radius waagrecht', ...masse('rx', 'x')], ['ry', 'Radius senkrecht', ...masse('ry', 'y')]];
  if (o.typ === 'vieleck') return [...ort(['mx', 'Mittelpunkt x', 'cx'], ['my', 'Mittelpunkt y', 'cy']), ['r', 'Radius', ...masse('radius', 'x')]];
  if (o.typ === 'text') return ort(['x', 'Anfang der Grundlinie, x', 'x'], ['y', 'Grundlinie, y', 'y']);
  if (o.typ === 'linie') return [0, 1].flatMap(i => { const n = i + 1, w = () => W0(ich()['x' + n], ich()['y' + n]);
    return [['x' + n, (i ? 'Ende' : 'Anfang') + ', x', () => w().x, v => { linienEnde(ich(), i, {x: v, y: w().y}); geaendert(sel[0]); }], ['y' + n, (i ? 'Ende' : 'Anfang') + ', y', () => w().y, v => { linienEnde(ich(), i, {x: w().x, y: v}); geaendert(sel[0]); }]]; });
  return [...eck, ...groesse()];
}
const drehung = o => (((K.drehwinkel(o) + (o.typ === 'vieleck' ? o.winkel : 0)) % 360) + 360) % 360;
let objKey = null, objWerte = [];
const el = (name, attr = {}, ...kinder) => { const e = document.createElement(name); for (const k in attr) if (k in e) e[k] = attr[k]; else e.setAttribute(k, attr[k]); e.append(...kinder); return e; };
function objektFenster(neu) {
  const o = gewaehlt(), q = o.length === 1 ? o[0] : null, key = o.map(x => x.id + x.typ + (x.stern ? 1 : 0)).join() + opt.einheit + o.map(x => gesperrt(x.id)).join();
  $('#objTyp').textContent = ''; if (!neu && key === objKey) return objektWerte(); objKey = key; objWerte = [];
  const box = $('#objekt'); box.replaceChildren();
  if (!o.length) return box.append(el('div', {className: 'leerhinweis'}, 'Nichts ausgewählt. Klicke ein Objekt an, um seine Lage und Größe zu sehen und zu ändern.'));
  const g = el('div', {className: 'geo'}), fest = o.every(x => gesperrt(x.id)); box.append(g);
  const feld = (name, hilfe, lesen, schreiben, min, grad) => {   // ein Zahlenfeld, lesen und schreiben in px
    const i = el('input', {type: 'number', className: 'feld', step: 'any', title: hilfe, disabled: fest}); i.setAttribute('aria-label', hilfe); if (min != null && !grad) i.min = 0;
    i.onkeydown = ev => { if (ev.key === 'Enter') i.blur(); else if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') { ev.preventDefault(); i.value = rund((+i.value || 0) + (ev.key === 'ArrowUp' ? 1 : -1) * (ev.shiftKey ? 10 : 1), 2); i.onchange(); } };
    i.onchange = () => { let v = parseFloat(i.value); if (isFinite(v)) { v = grenze(grad ? v : kurz(v), -1e5, 1e5); if (min != null) v = Math.max(min, v); schreiben(v); fertig(); } objektWerte(true); };
    objWerte.push([i, () => grad ? rund(lesen(), 1) : lang(lesen())]); return el('label', {title: hilfe}, el('span', {}, name), i);
  };
  if (q && q.typ === 'text') {
    const t = el('textarea', {className: 'feld breit', rows: 2, disabled: fest}); t.setAttribute('aria-label', 'Text'); t.oninput = () => { textSetzen(obj(q.id), t.value); geaendert(q.id); }; t.onchange = () => { if (!t.value.trim()) textSetzen(obj(q.id), 'Text'); fertig(); };
    objWerte.push([t, () => obj(q.id).text]); g.append(t);
    const s = el('select', {className: 'feld breit', disabled: fest}); s.setAttribute('aria-label', 'Schriftart'); for (const f of new Set([...SCHRIFTEN, q.schrift])) s.append(new Option(f.split(',')[0].replace(/['"]/g, ''), f));
    s.onchange = () => { obj(q.id).schrift = s.value; fertig(); }; objWerte.push([s, () => obj(q.id).schrift]); g.append(s);
    const haken = (k, zeichen, name) => { const b = el('button', {type: 'button', title: name, disabled: fest}); b.innerHTML = zeichen; b.onclick = () => { const x = obj(q.id); x[k] = !x[k]; fertig(); }; objWerte.push([b, () => obj(q.id)[k]]); return b; };
    const anker = (v, zeichen, name) => { const b = el('button', {type: 'button', title: name, disabled: fest}, zeichen); b.onclick = () => { const x = obj(q.id), a = K.kasten({...x, m: ID}); x.anker = v; const n = K.kasten({...x, m: ID}); x.x = rund(x.x + a.x - n.x, 2); fertig(); }; objWerte.push([b, () => (obj(q.id).anker || 'links') === v]); return b; };
    g.append(feld('Größe', 'Schriftgröße', () => obj(q.id).groesse * skala(obj(q.id)).y, v => { obj(q.id).groesse = rund(v / skala(obj(q.id)).y, 2); geaendert(q.id); }, 1),
      el('span', {className: 'seg'}, haken('fett', '<b>F</b>', 'Fett'), haken('kursiv', '<i>K</i>', 'Kursiv')),
      el('div', {className: 'mini breit'}, el('span', {className: 'seg'}, anker('links', 'links', 'linksbündig'), anker('mitte', 'Mitte', 'zentriert'), anker('rechts', 'rechts', 'rechtsbündig'))));
  }
  for (const f of geoFelder()) g.append(feld(...f));
  if (q && q.typ === 'vieleck') {
    const z = feld(q.stern ? 'Zacken' : 'Ecken', 'Anzahl', () => obj(q.id).zacken, v => { obj(q.id).zacken = grenze(Math.round(v), 3, 60); geaendert(q.id); }, 3, true); g.append(z);
    if (q.stern) { const i = el('input', {type: 'range', min: 5, max: 95, disabled: fest}); i.setAttribute('aria-label', 'Tiefe der Zacken'); i.style.cssText = 'flex:1;min-width:0;accent-color:var(--accent)';
      i.oninput = () => { obj(q.id).innen = 1 - i.value / 100; geaendert(q.id); }; i.onchange = () => fertig(); objWerte.push([i, () => Math.round(100 - obj(q.id).innen * 100)]); g.append(el('label', {className: 'breit', title: 'Wie tief die Zacken eingeschnitten sind'}, el('span', {}, 'Tiefe'), i)); }
  }
  if (q && q.typ !== 'linie' && q.typ !== 'gruppe') g.append(feld('∠', 'Drehung in Grad', () => drehung(obj(q.id)), v => { const c = lage(rahmen()).c; verwandeln(merkeOrig(sel), M.drehen(v - drehung(obj(q.id)), c.x, c.y)); }, null, true));
  if (q && q.typ === 'pfad') { const s = el('span', {className: 'leerhinweis breit'}); objWerte.push([s, () => obj(q.id).teile.reduce((n, t) => n + t.punkte.length, 0) + ' Knoten']); g.append(s); }
  objektWerte(true);
}
function objektWerte(auchAktives) {
  if (!gewaehlt().length) return;
  for (const [e, lesen] of objWerte) { if (e === document.activeElement && !auchAktives) continue; const v = lesen(); if (e.tagName === 'BUTTON') e.classList.toggle('an', !!v); else if (e.tagName === 'SPAN') e.textContent = v; else if (e.value !== String(v)) e.value = v; }
}

/* ---------- Fenster Ebenen: Ebenen mit ihren Objekten ---------- */
const sinn = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
const AUGE = sinn('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>');
const SCHLOSS = sinn('<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'), SCHLOSS_AUF = sinn('<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>');
const auf = new Set(), zuEb = new Set();   // aufgeklappte Gruppen, zugeklappte Ebenen
let ziehId = null, ebKey = '';
function ebenenListe() {
  const zeilen = [], geh = (o, t, e) => { zeilen.push({o, t, e}); if (o.typ === 'gruppe' && auf.has(o.id)) for (let i = o.kinder.length - 1; i >= 0; i--) geh(o.kinder[i], t + 1, e); };
  for (let i = doc.ebenen.length - 1; i >= 0; i--) { const e = doc.ebenen[i]; zeilen.push({e}); if (!zuEb.has(e.id)) for (let j = e.objekte.length - 1; j >= 0; j--) geh(e.objekte[j], 0, e); }
  const key = zeilen.map(z => { const x = z.o || z.e; return [x.id, x.name, x.sichtbar, x.gesperrt, z.t, auf.has(x.id), zuEb.has(x.id), z.o ? z.o.typ : z.e.objekte.length > 0].join('|'); }).join('\n');
  if (key !== ebKey && !$('#ebenen .nm input')) {
    ebKey = key; const ul = $('#ebenen'), oben = ul.scrollTop; ul.replaceChildren(...zeilen.slice(0, 500).map(zeileBauen));
    if (zeilen.length > 500) ul.append(el('li', {className: 'mehr'}, '… und ' + (zeilen.length - 500) + ' weitere Objekte')); ul.scrollTop = oben;
  }
  ebenenMarkieren();
}
function zeileBauen({o, t, e}) {
  const x = o || e, li = el('li', {className: o ? 'objekt' : 'ebene', draggable: true}); li.dataset.id = x.id; if (t) li.style.setProperty('--tief', t);
  const klapp = o ? o.typ === 'gruppe' : e.objekte.length > 0, istAuf = o ? auf.has(o.id) : !zuEb.has(e.id);
  const pfeil = el('button', {type: 'button', className: 'pfeil', title: istAuf ? 'Einklappen' : 'Aufklappen', disabled: !klapp}, klapp ? (istAuf ? '▼' : '▶') : '');
  pfeil.onclick = ev => { ev.stopPropagation(); const s = o ? auf : zuEb; if (s.has(x.id)) s.delete(x.id); else s.add(x.id); ebenenListe(); };
  const schalter = (klasse, bild, hilfe, k) => { const b = el('button', {type: 'button', className: 'auge ' + klasse, title: hilfe}); b.innerHTML = bild; b.onclick = ev => { ev.stopPropagation(); textEnde(); if (pf) pfadFertig(false, true); const y = ebObj(x.id); if (!y) return; y[k] = !y[k]; fertig(); objektFenster(true); }; return b; };
  li.append(pfeil, schalter(x.sichtbar ? '' : 'aus', AUGE, 'Ein-/ausblenden', 'sichtbar'), schalter('schloss' + (x.gesperrt ? ' zu' : ''), x.gesperrt ? SCHLOSS : SCHLOSS_AUF, x.gesperrt ? 'Entsperren' : 'Sperren', 'gesperrt'));
  if (o) { const s = el('span', {className: 'typ'}); s.innerHTML = icon(o.typ); li.append(s); }
  const nm = el('span', {className: 'nm', title: 'Doppelklick: umbenennen'}, x.name || TYP[x.typ]); li.append(nm);
  nm.ondblclick = ev => { ev.stopPropagation(); umbenennen(nm, x.id); };
  li.onclick = ev => {
    if (ev.target.closest('input')) return; if (!o && ev.detail > 1) return; textEnde(); if (!ebObj(x.id)) return;
    if (!o) { doc.aktiv = doc.ebenen.findIndex(q => q.id === e.id); stand.aktiv = doc.aktiv; waehlen([], null); speichernSpaeter(); return; }
    const eltern = elternId(o.id), dazu = (ev.shiftKey || ev.ctrlKey) && eltern === offen;
    waehlen(!dazu ? [o.id] : sel.includes(o.id) ? sel.filter(s => s !== o.id) : [...sel, o.id], eltern); ebeneVon(o.id); if (!['auswahl', 'knoten'].includes(wz)) werkzeug('auswahl');
  };
  li.ondragstart = ev => { ziehId = x.id; li.classList.add('zieht'); ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', 'objekt'); };
  li.ondragend = () => { ziehId = null; marken(); $$('#ebenen li.zieht').forEach(l => l.classList.remove('zieht')); };
  const wohin = ev => {   // davor = darüber in der Liste, danach = darunter, hinein = in Gruppe oder Ebene
    const r = li.getBoundingClientRect(), a = (ev.clientY - r.top) / r.height;
    if (doc.ebenen.some(q => q.id === ziehId)) return o ? null : a < .5 ? 'davor' : 'danach';
    return !o || o.typ === 'gruppe' && a > .3 && a < .7 ? 'hinein' : a < .5 ? 'davor' : 'danach';
  };
  li.ondragover = ev => { if (!ziehId) return; const w = wohin(ev); marken(); if (!w) return; ev.preventDefault(); li.classList.add(w); };
  li.ondrop = ev => { if (!ziehId) return; ev.preventDefault(); const w = wohin(ev), id = ziehId; ziehId = null; marken(); if (w && x.id !== id) umhaengen(id, x.id, w); };
  return li;
}
const marken = () => $$('#ebenen li').forEach(l => l.classList.remove('davor', 'danach', 'hinein'));
const ebObj = id => doc.ebenen.find(e => e.id === id) || obj(id);
function umhaengen(id, zielId, w) {
  const ei = doc.ebenen.findIndex(e => e.id === id);
  if (ei >= 0) { const akt = ebene(), [e] = doc.ebenen.splice(ei, 1), z = doc.ebenen.findIndex(q => q.id === zielId); doc.ebenen.splice(w === 'davor' ? z + 1 : z, 0, e); doc.aktiv = doc.ebenen.indexOf(akt); return fertig(); }
  const zEb = doc.ebenen.find(e => e.id === zielId), ueber = zEb ? [] : kette(zielId).map(o => o.id); if (ueber.includes(id)) return;   // nicht in sich selbst
  const zielEb = zEb || finden(zielId).ebene, ids = sel.includes(id) && !sel.some(s => ueber.includes(s)) ? reihenfolge(sel) : [id];
  if (zielEb.gesperrt || ids.some(gesperrt)) return meldung('Gesperrte Ebenen und Objekte lassen sich nicht verschieben.', true);
  const eltern = zEb ? null : w === 'hinein' ? zielId : elternId(zielId), nach = eltern ? weltM(eltern) : null, teile = [];
  for (const i of ids) { const f = finden(i), von = elternM(i); if (von || nach) K.transformieren(f.obj, M.mal(nach ? M.invers(nach) : ID, von || ID)); teile.push(f.obj); f.liste.splice(f.index, 1); indexWeg(); }
  if (w === 'hinein') (zEb ? zEb.objekte : obj(zielId).kinder).push(...teile); else { const f = finden(zielId); f.liste.splice(w === 'davor' ? f.index + 1 : f.index, 0, ...teile); }
  indexWeg(); leereGruppenWeg(); sel = ids; offen = eltern; kn.clear(); doc.aktiv = doc.ebenen.indexOf(zielEb); fertig();
}
function leereGruppenWeg() { const weg = l => { for (let i = l.length - 1; i >= 0; i--) if (l[i].kinder) { weg(l[i].kinder); if (!l[i].kinder.length) l.splice(i, 1); } }; for (const e of doc.ebenen) weg(e.objekte); indexWeg(); if (offen && !obj(offen)) offen = null; }
function ebenenMarkieren() {
  const akt = ebene(), s = new Set(sel); for (const li of $$('#ebenen li')) { li.classList.toggle('an', li.dataset.id === akt.id); li.classList.toggle('gewaehlt', s.has(li.dataset.id)); }
  $('#deckkraft').value = Math.round(akt.deckkraft * 100); $('#deckZahl').textContent = Math.round(akt.deckkraft * 100) + ' %';
}
function umbenennen(span, id) {
  const inp = el('input', {className: 'feld', value: ebObj(id).name || ''}); span.replaceChildren(inp); span.closest('li').draggable = false; inp.focus(); inp.select(); let schon = false;
  const ok = speichern => { if (schon) return; schon = true; const n = inp.value.trim(), y = ebObj(id); inp.remove(); ebKey = ''; if (speichern && n && y) y.name = n.slice(0, 60); fertig(); };
  inp.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter') ok(true); if (ev.key === 'Escape') ok(false); }; inp.onblur = () => ok(true); inp.ondblclick = ev => ev.stopPropagation();
}
$('#deckkraft').oninput = e => { ebene().deckkraft = e.target.value / 100; $('#deckZahl').textContent = e.target.value + ' %'; zeichnen(true); };
$('#deckkraft').onchange = () => fertig();
function neueEbeneRein(e) { if (doc.ebenen.length >= 50) return meldung('Höchstens 50 Ebenen.', true); doc.ebenen.splice(++doc.aktiv, 0, e); sel = []; offen = null; fertig(); }
const nameFrei = basis => { let n = basis; for (let k = 2; doc.ebenen.some(e => e.name === n); k++) n = basis + ' ' + k; return n; };

/* ---------- Ausrichten ---------- */
const AUSR = [['links', 'Linke Kanten', '<path d="M4 3v18"/><rect x="7" y="5" width="13" height="5"/><rect x="7" y="14" width="8" height="5"/>'], ['mitteX', 'Mitte waagrecht', '<path d="M12 3v18"/><rect x="5" y="5" width="14" height="5"/><rect x="8" y="14" width="8" height="5"/>'], ['rechts', 'Rechte Kanten', '<path d="M20 3v18"/><rect x="4" y="5" width="13" height="5"/><rect x="9" y="14" width="8" height="5"/>'],
  ['x', 'Abstände waagrecht gleich (ab 3 Objekten)', '<rect x="3" y="6" width="4" height="12"/><rect x="10" y="6" width="4" height="12"/><rect x="17" y="6" width="4" height="12"/>'],
  ['oben', 'Obere Kanten', '<path d="M3 4h18"/><rect x="5" y="7" width="5" height="13"/><rect x="14" y="7" width="5" height="8"/>'], ['mitteY', 'Mitte senkrecht', '<path d="M3 12h18"/><rect x="5" y="5" width="5" height="14"/><rect x="14" y="8" width="5" height="8"/>'], ['unten', 'Untere Kanten', '<path d="M3 20h18"/><rect x="5" y="4" width="5" height="13"/><rect x="14" y="9" width="5" height="8"/>'],
  ['y', 'Abstände senkrecht gleich (ab 3 Objekten)', '<rect x="6" y="3" width="12" height="4"/><rect x="6" y="10" width="12" height="4"/><rect x="6" y="17" width="12" height="4"/>']];
for (const [art, name, bild] of AUSR) {
  const b = el('button', {type: 'button', className: 'btn', title: name}); b.dataset.art = art; b.setAttribute('aria-label', name); b.innerHTML = sinn(bild); $('#ausr').append(b);
  b.onclick = () => { const ids = frei(); if (!ids.length) return; if (art === 'x' || art === 'y') K.verteilen(doc, ids, art); else K.ausrichten(doc, ids, art, ids.length < 2 ? 'blatt' : opt.bezug); fertig(); };
}

/* ---------- SVG-Code ---------- */
let codeTimer = 0;
function codeZeigen() {
  clearTimeout(codeTimer); if (dock.zu.svgcode || !doc) return;
  codeTimer = setTimeout(() => {
    const o = gewaehlt(); let t = o.length ? o.map(x => K.objektSvg(x, {kurz: true}).trim()).join('\n') : K.svg(ohneVorlage(doc).doc, {kurz: true}); if (t.length > 30000) t = t.slice(0, 30000) + '\n…';
    $('#svgInfo').textContent = o.length ? (o.length > 1 ? o.length + ' Objekte' : '') : 'ganze Zeichnung'; $('#svgCode').textContent = t;
  }, 80);
}

/* ---------- Anzeige auffrischen ---------- */
function auswahlNeu() {
  objektFenster(); stilZeigen(); ebenenMarkieren(); knotenKnoepfe(); knoepfe(); codeZeigen(); zeichnen();
  const o = gewaehlt(); $('#stAuswahl').textContent = o.length > 1 ? o.length + ' Objekte ausgewählt' : o.length ? o[0].name || TYP[o[0].typ] : '';
}
function allesZeigen() { zeichnen(true); ebenenListe(); auswahlNeu(); if (opt.palette === 'Im Bild verwendet') paletteZeigen(); }
function knoepfe() {
  for (const b of $$('[data-cmd="rueck"]')) b.disabled = !undo.length; for (const b of $$('[data-cmd="vor"]')) b.disabled = !redo.length;
  const o = gewaehlt(), ok = {1: o.length > 0, 2: o.length > 1, g: o.some(x => x.typ === 'gruppe'), p: o.some(umwandelbar)};
  for (const b of $$('[data-braucht]')) b.disabled = !ok[b.dataset.braucht];
  for (const b of $$('#ausr button')) b.disabled = o.length < (/^[xy]$/.test(b.dataset.art) ? 3 : 1);
  for (const b of $$('[data-haken]')) { let h = b.querySelector('.haken'); if (!h) { h = el('span', {className: 'haken'}); const s = el('span', {}, h, b.firstChild); b.prepend(s); } h.textContent = opt[b.dataset.haken] ? '✓' : ''; }
}
let meldTimer = 0;
function meldung(t, warn) { const m = $('#meldung'); m.textContent = t; m.classList.toggle('warn', !!warn); clearTimeout(meldTimer); meldTimer = setTimeout(() => { m.textContent = ''; }, 5000); }

/* ---------- Kopieren und Einfügen ---------- */
const KLEMME = 'application/x-vektor-editor';
function kopieren() {
  const ids = reihenfolge(sel); if (!ids.length) return null; versatz = 0;
  return clip = ids.map(id => { const o = tief(obj(id)), e = elternM(id); if (e) K.transformieren(o, e); return o; });
}
function objekteRein(liste) { if (!liste.length || !zeichenbar()) return false; const neu = liste.map(o => K.kopie(o)); ebene().objekte.push(...neu); sel = neu.map(o => o.id); offen = null; fertig(); if (wz !== 'auswahl') werkzeug('auswahl'); return true; }
function einfuegen(liste) { if (!liste || !liste.length) return meldung('Die Zwischenablage ist leer.'); versatz += 10; const k = tief(liste); for (const o of k) K.transformieren(o, M.verschieben(versatz, versatz)); objekteRein(k); }
const imFeld = t => t && t.closest && t.closest('input:not([type=range]):not([type=checkbox]):not([type=color]),textarea,select,[contenteditable]');
for (const art of ['copy', 'cut']) document.addEventListener(art, e => {
  if (imFeld(e.target) || $('dialog[open]') || !doc || zug || String(getSelection()) || !kopieren()) return; e.preventDefault();
  try { e.clipboardData.setData(KLEMME, JSON.stringify(clip)); e.clipboardData.setData('text/plain', K.svg(doc, {auswahl: sel})); } catch (err) {}
  if (art === 'cut') BEFEHLE.loeschen();
});
document.addEventListener('paste', e => {
  if (imFeld(e.target) || $('dialog[open]') || !doc || zug) return; e.preventDefault(); const d = e.clipboardData, eigen = d.getData(KLEMME);
  if (eigen) try { const o = JSON.parse(eigen); if (!clip || !gleich(o, clip)) { clip = K.docPruefen({...K.neuesDoc(10, 10), ebenen: [{...K.neueEbene('x'), objekte: o}]}).ebenen[0].objekte; versatz = 0; } return einfuegen(clip); } catch (err) { return meldung('Das lässt sich hier nicht einfügen.', true); }
  const bild = [...d.items].find(i => /^image\/(png|jpeg|gif|webp)$/.test(i.type)); if (bild) return bildEinfuegen(bild.getAsFile());
  const t = d.getData('text/plain'); if (/<svg[\s>]/i.test(t)) return svgEinfuegen(t);
  if (t.trim()) { const s = t.replace(/\r/g, '').trim().slice(0, 5000); return objekteRein([K.neuesObjekt('text', {name: textName(s), x: doc.b / 2, y: doc.h / 2, text: s, groesse: opt.groesse, schrift: opt.schrift, anker: 'mitte'})]); }
  einfuegen(clip);
});

/* ---------- Laden und Speichern ---------- */
function bildLaden(datei) { return new Promise((ok, nein) => { const b = new Image(), url = URL.createObjectURL(datei), weg = f => x => { URL.revokeObjectURL(url); f(f === ok ? b : x); }; b.onload = weg(ok); b.onerror = weg(nein); b.src = url; }); }
const alsText = datei => new Promise((ok, nein) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = nein; r.readAsDataURL(datei); });
async function bildLesen(datei) {   // → {name, daten, w, h, hinweis}
  const b = await bildLaden(datei), w = b.naturalWidth, h = b.naturalHeight, name = (datei.name || 'Bild').replace(/\.[^.]+$/, '').slice(0, 40) || 'Bild';
  if (datei.size < 6e5 && w * h < 9e6 && /^image\/(png|jpeg|gif|webp)$/.test(datei.type)) return {name, daten: await alsText(datei), w, h, hinweis: ''};
  const f = Math.min(1, 1600 / Math.max(w, h)), c = el('canvas', {width: Math.max(1, Math.round(w * f)), height: Math.max(1, Math.round(h * f))}); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);   // große Fotos verkleinern, sonst ist der Speicher im Browser schnell voll
  return {name, daten: datei.type === 'image/jpeg' ? c.toDataURL('image/jpeg', .85) : c.toDataURL('image/webp', .9), w, h, hinweis: f < 1 ? ' Es wurde auf ' + c.width + ' × ' + c.height + ' Pixel verkleinert.' : ''};
}
function bildObjekt(b, f) { const bb = rund(b.w * f, 1), hh = rund(b.h * f, 1); return K.neuesObjekt('bild', {name: b.name, x: rund((doc.b - bb) / 2, 1), y: rund((doc.h - hh) / 2, 1), b: bb, h: hh, daten: b.daten}); }
async function bildEinfuegen(datei) {
  if (!datei || !zeichenbar()) return;
  try { const b = await bildLesen(datei); if (objekteRein([bildObjekt(b, Math.min(1, doc.b * .8 / b.w, doc.h * .8 / b.h))])) meldung('Bild eingefügt.' + b.hinweis); } catch (err) { meldung('Das Bild ließ sich nicht laden.', true); }
}
async function vorlageEinfuegen(datei) {   // blass und gesperrt auf eigener unterster Ebene, gezeichnet wird auf einer normalen Ebene darüber
  try {
    const b = await bildLesen(datei); jetzt(); if (doc.ebenen.length >= 49) return meldung('Zu viele Ebenen für eine Vorlage.', true);
    const e = Object.assign(K.neueEbene(nameFrei('Vorlage')), {gesperrt: true, deckkraft: .4, objekte: [Object.assign(bildObjekt(b, Math.min(doc.b / b.w, doc.h / b.h)), {vorlage: true})]}), normal = q => q.sichtbar && !q.gesperrt;
    let ziel = normal(ebene()) ? ebene() : doc.ebenen.find(normal); doc.ebenen.unshift(e); if (!ziel) doc.ebenen.push(ziel = K.neueEbene(nameFrei('Ebene 1')));
    doc.aktiv = doc.ebenen.indexOf(ziel); sel = []; offen = null; kn.clear(); fertig(); meldung('Vorlage eingefügt. Sie wird nicht mitgespeichert, nur im Projekt. Ausblenden: rechts bei „Ebenen“.');
  } catch (err) { meldung('Das Bild ließ sich nicht laden.', true); }
}
function svgEinfuegen(text, name) {
  try { const l = K.svgLesen(text), teile = l.doc.ebenen.flatMap(e => e.objekte); if (!teile.length) return meldung('In der SVG-Datei sind keine Formen, die der Editor kennt.', true);
    if (objekteRein([teile.length > 1 ? K.neuesObjekt('gruppe', {name: name || 'SVG', kinder: teile}) : teile[0]])) hinweise(l.hinweise); } catch (err) { meldung('Das SVG ließ sich nicht lesen.', true); }
}
function hinweise(liste) { if (!liste || !liste.length) return; $('#hinweisListe').replaceChildren(...[...new Set(liste)].map(h => el('li', {}, h))); dialog('#dlgHinweis'); }
const leer = () => doc.ebenen.every(e => !e.objekte.length);
function docSetzen(d, name) {
  const erstes = !doc; d.name = name || d.name || 'zeichnung'; doc = d; doc.aktiv = grenze(doc.aktiv | 0, 0, doc.ebenen.length - 1); sel = []; offen = null; kn.clear(); auf.clear(); zuEb.clear();
  $('#docName').value = doc.name; fertig(); if (erstes) { undo = []; knoepfe(); } einpassen();
}
async function oeffnen(datei) {
  const name = datei.name.replace(/(\.vektor)?\.[^.]+$/i, '');
  try {
    const text = await datei.text(); jetzt();
    if (/\.json$/i.test(datei.name) || /^\s*\{/.test(text)) { if (/"format"\s*:\s*"pixel\//.test(text.slice(0, 300))) throw new Error('Das ist ein Projekt aus dem Pixel-Editor. Speichere es dort als PNG und füge es hier als Bild ein.'); docSetzen(K.docPruefen(text), name); meldung('Projekt geöffnet.'); }
    else { const l = K.svgLesen(text); docSetzen(l.doc, name); meldung('SVG geöffnet.'); hinweise(l.hinweise); }
  } catch (err) { meldung(err && err.constructor === Error ? err.message : 'Die Datei ließ sich nicht öffnen.', true); }
}
function herunterladen(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
const dateiname = () => ($('#docName').value.trim() || 'zeichnung').replace(/[\\/:*?"<>|]+/g, '-');
const jetzt = () => { textEnde(); if (pf) pfadFertig(false, true); doc.name = $('#docName').value.trim() || 'zeichnung'; return doc; };   // Angefangenes übernehmen
function ohneVorlage(d) {   // für SVG und Pixelbild: Bilder zum Nachzeichnen und dadurch leere Gruppen und Ebenen weglassen
  let weg = false; const sieb = l => l.filter(o => !o.vorlage || !(weg = true)).map(o => o.kinder ? {...o, kinder: sieb(o.kinder)} : o).filter(o => !o.kinder || o.kinder.length);
  const ebenen = d.ebenen.map(e => ({...e, objekte: sieb(e.objekte)})).filter((e, i) => e.objekte.length || !d.ebenen[i].objekte.length);
  return {doc: {...d, aktiv: 0, ebenen}, nurVorlage: weg && ebenen.every(e => !e.objekte.length)};
}
const NUR_VORLAGE = 'Die Zeichnung ist noch leer, die Vorlage wird nicht mitgespeichert.';
let speicherTimer = 0;
function speichern() {
  if (!speicherTimer) return; clearTimeout(speicherTimer); speicherTimer = 0; doc.name = $('#docName').value.trim() || 'zeichnung';
  if (!ls.set('vektor-doc', JSON.stringify({...doc, b: stand.b, h: stand.h, ebenen: stand.ebenen}))) meldung('Zwischenspeichern im Browser nicht möglich – bitte als Projekt speichern.', true);
}
function speichernSpaeter() { clearTimeout(speicherTimer); speicherTimer = setTimeout(speichern, 500); }
$('#docName').addEventListener('input', speichernSpaeter);
$('#docName').onkeydown = e => { if (e.key === 'Enter' || e.key === 'Escape') e.target.blur(); };
window.addEventListener('pagehide', () => { textEnde(); speichern(); });

/* ---------- Dialoge ---------- */
function dialog(id, vorbereiten) {
  const d = $(id); if (vorbereiten) vorbereiten(d);
  d.onkeydown = ev => { if (ev.key === 'Enter' && ev.target.matches('input,select')) { ev.preventDefault(); d.close('ok'); } };   // Enter = übernehmen
  return new Promise(ok => { d.returnValue = ''; d.onclose = () => ok(d.returnValue === 'ok'); if (!d.open) d.showModal(); });
}
const blattPx = {b: 800, h: 600};   // Maße im Dialog in px; die Felder zeigen px oder mm
const blattEinheit = () => $('#neuE').value === 'mm' ? MM : 1;
function blattFelder() { const f = blattEinheit(); $('#neuB').value = rund(blattPx.b / f, 1); $('#neuH').value = rund(blattPx.h / f, 1); }
for (const [id, k] of [['#neuB', 'b'], ['#neuH', 'h']]) $(id).oninput = e => { const v = parseFloat(e.target.value) * blattEinheit(); if (v > 0) blattPx[k] = rund(grenze(v, 1, 20000), 2); };
$('#neuE').onchange = blattFelder;
$('#neuHg').onchange = () => { $('#neuFarbe').hidden = !$('#neuHg').value; };
for (const [n, b, h, e] of [['800 × 600 px', 800, 600, 'px'], ['500 × 500 px', 500, 500, 'px'], ['A4 hoch', 210, 297, 'mm'], ['A4 quer', 297, 210, 'mm']]) {
  const k = el('button', {type: 'button', className: 'btn'}, n); k.onclick = () => { $('#neuE').value = e; const f = blattEinheit(); blattPx.b = rund(b * f, 2); blattPx.h = rund(h * f, 2); blattFelder(); }; $('#neuVorlagen').append(k); }
function blattAbfrage(titel, knopf, hinweis, hg) {
  return dialog('#dlgNeu', () => { $('#neuTitel').textContent = titel; $('#neuOk').textContent = knopf; $('#neuHinweis').textContent = hinweis; $('#neuE').value = opt.einheit; blattPx.b = doc.b; blattPx.h = doc.h; blattFelder();
    $('#neuHg').value = hg ? 'farbe' : ''; $('#neuFarbe').value = hg || '#ffffff'; $('#neuHg').onchange(); });
}
const blattGrund = () => $('#neuHg').value ? $('#neuFarbe').value : null;
async function neuDialog() {
  jetzt(); if (!await blattAbfrage('Neue Zeichnung', 'Erstellen', 'Die bisherige Zeichnung lässt sich mit Strg+Z zurückholen.', '#ffffff')) return;
  const d = K.neuesDoc(blattPx.b, blattPx.h); d.hintergrund = blattGrund(); d.name = 'zeichnung';
  $(`[data-seg="einheit"] [data-v="${$('#neuE').value}"]`).click(); docSetzen(d);
}
async function blattDialog() {
  jetzt(); if (!await blattAbfrage('Blattgröße und Hintergrund', 'Übernehmen', 'Die Objekte behalten Größe und Lage. Was über den Rand ragt, bleibt erhalten.', doc.hintergrund)) return;
  const g = blattKey(); doc.b = blattPx.b; doc.h = blattPx.h; doc.hintergrund = blattGrund(); fertig(); if (g !== blattKey()) einpassen();
}
function exportDialog() {
  const d = $('#dlgWerk'), box = $('#werkInhalt'); box.replaceChildren(); $('#werkTitel').textContent = 'Rendern als Pixelbild';
  const a = ohneVorlage(jetzt()), teil = W.exportDialog(box, a.doc, {name: dateiname(), herunterladen: (blob, name) => { herunterladen(blob, name); meldung(a.nurVorlage ? NUR_VORLAGE : 'Gespeichert: ' + name, a.nurVorlage); d.close(); }});
  $('#werkZu').onclick = () => d.close(); d.onclose = () => { if (!d.open) teil.aufraeumen(); }; d.showModal();   // „close“ kommt verzögert, der Dialog kann schon wieder offen sein
}
function tastenDialog() {
  const z = WZ.map(w => [`<kbd>${w.taste}</kbd>`, w.name]), t = (...k) => k.map(x => '<kbd>' + x + '</kbd>').join('+');
  const u = 'Umschalt';
  z.push([t('Strg') + ' beim Zeichnen', 'Quadrat, Kreis, Winkel in 15°-Schritten'], [t(u) + ' beim Zeichnen', 'Rechteck und Ellipse von der Mitte aus, sonst ohne Einrasten'],
    [t('Strg') + ' beim Ziehen', 'nur waagrecht oder senkrecht, Seitenverhältnis bleibt, 15°-Schritte'], [t(u) + ' beim Ziehen', 'ohne Einrasten verschieben, um die Mitte skalieren, um die Gegenecke drehen'], [t('Alt') + ' beim Ziehen', 'kopieren'],
    [t(u) + '+Klick', 'zur Auswahl dazu oder heraus'], [t('Strg') + '+Klick', 'Objekt in der Gruppe wählen'], ['zweiter Klick', 'Größen- oder Drehgriffe'], [t('Tab'), 'nächstes Objekt'],
    ['Pfeiltasten', '1 px verschieben, mit ' + t(u) + ' 10 px'], [t('Bild ↑') + ' / ' + t('Bild ↓'), 'eins nach vorn / hinten'], [t('Pos1') + ' / ' + t('Ende'), 'ganz nach vorn / hinten'],
    [t('Strg', 'G') + ' / ' + t('Strg', u, 'G'), 'gruppieren / Gruppe auflösen'], [t('Strg', 'D'), 'duplizieren'], [t('Strg', u, 'C'), 'in Pfad umwandeln'], [t('Entf'), 'Auswahl löschen'],
    [t('Enter') + ' / ' + t('Rücktaste'), 'Pfad beenden / letzten Punkt entfernen'], [t('X'), 'Füllung und Kontur tauschen'], ['Palette und Pipette', 'Klick: Füllung, ' + t(u) + '+Klick: Kontur'], ['Lupe', 'Klick: größer, ' + t(u) + '+Klick: kleiner'],
    [t('G') + ' / ' + t(u, 'G'), 'Raster / am Raster einrasten'], [t('U'), 'Umrissansicht'], [t('+') + ' ' + t('−') + ' ' + t('0'), 'zoomen, Blatt einpassen (auch Mausrad)'], [t('Leertaste'), 'gedrückt halten: Ansicht ziehen'],
    [t('Strg', 'Z') + ' / ' + t('Strg', 'Y'), 'rückgängig / wiederholen'], [t('Esc'), 'abbrechen, Auswahl aufheben']);
  const tabelle = l => '<table style="border-collapse:collapse">' + l.map(r => `<tr><td style="padding:2px 12px 2px 0;white-space:nowrap">${r[0]}</td><td>${r[1]}</td></tr>`).join('') + '</table>', halb = WZ.length + 5;
  $('#tastenListe').innerHTML = tabelle(z.slice(0, halb)) + tabelle(z.slice(halb)); dialog('#dlgTasten');
}

/* ---------- Befehle ---------- */
const frei = () => { const ids = sel.filter(id => !gesperrt(id)); if (sel.length && !ids.length) meldung('Das Objekt ist gesperrt.', true); return ids; };
function ordnen(art) { const ids = frei(); if (ids.length) { K.ordnen(doc, ids, art); fertig(); } }
function spiegeln(x, y) { const o = merkeOrig(frei()); if (!o.length) return; const k = kastenWelt(o.map(q => obj(q.id))); verwandeln(o, M.skalieren(x, y, k.x + k.b / 2, k.y + k.h / 2)); fertig(); }
const schalte = k => { opt[k] = !opt[k]; optSpeichern(); knoepfe(); zeichnen(); };
const BEFEHLE = {
  neu: neuDialog, oeffnen: () => $('#datei').click(), blatt: blattDialog, bildRein: () => $('#dateiBild').click(), vorlage: () => $('#dateiVorlage').click(), export: exportDialog, tasten: tastenDialog,
  svg: () => { const a = ohneVorlage(jetzt()); herunterladen(new Blob([K.svg(a.doc)], {type: 'image/svg+xml'}), dateiname() + '.svg'); meldung(a.nurVorlage ? NUR_VORLAGE : 'Als SVG gespeichert.', a.nurVorlage); },
  projekt: () => { herunterladen(new Blob([JSON.stringify(jetzt())], {type: 'application/json'}), dateiname() + '.vektor.json'); meldung('Projekt gespeichert.'); },
  rueck, vor,
  kopieren: () => { if (kopieren()) meldung('Kopiert.'); }, ausschneiden: () => { if (kopieren()) BEFEHLE.loeschen(); }, einfuegen: () => einfuegen(clip),
  duplizieren: () => { const ids = frei(); if (!ids.length) return; kopienEinsetzen(ids); verwandeln(merkeOrig(sel), M.verschieben(10, 10)); fertig(); },
  loeschen: () => { const ids = frei(); if (!ids.length) return; K.loeschen(doc, ids); leereGruppenWeg(); sel = []; fertig(); },
  alles: () => {
    const o = wz === 'knoten' && knObj(), da = l => l.filter(q => q.sichtbar && !q.gesperrt).map(q => q.id);
    if (o) { o.teile.forEach((t, i) => t.punkte.forEach((_, j) => kn.add(i + '/' + j))); knotenKnoepfe(); return zeichnen(); }
    waehlen(offen ? da(obj(offen).kinder) : doc.ebenen.filter(e => e.sichtbar && !e.gesperrt).flatMap(e => da(e.objekte))); if (wz !== 'auswahl') werkzeug('auswahl');
  },
  gruppieren: () => { const ids = frei(); if (ids.length < 2) return; sel = [K.gruppieren(doc, ids)]; fertig(); },
  aufloesen: () => { const neu = []; for (const id of frei()) if (obj(id).typ === 'gruppe') { neu.push(...K.aufloesen(doc, id)); indexWeg(); } else neu.push(id); sel = neu; fertig(); },
  vorn: () => ordnen('vorn'), hoch: () => ordnen('vor'), runter: () => ordnen('zurueck'), hinten: () => ordnen('hinten'),
  spiegelnH: () => spiegeln(-1, 1), spiegelnV: () => spiegeln(1, -1),
  ausrichten: () => { dock.zu.ausrichten = false; dockZeigen(); dockSpeichern(); fenster('ausrichten').scrollIntoView({block: 'nearest'}); },
  inPfad: () => { if (!sel.some(id => umwandelbar(obj(id)))) return meldung('Umwandeln lassen sich Rechteck, Ellipse, Linie und Vieleck.'); for (const id of frei()) { const f = finden(id); if (umwandelbar(f.obj)) f.liste[f.index] = K.inPfad(f.obj); } fertig(); werkzeug('knoten'); },
  knEck: () => knotenArt('eck'), knGlatt: () => knotenArt('glatt'), knMinus: knotenWeg,
  knZu: () => { const o = knObj(); if (!o || gesperrt(o.id)) return; const zu = !o.teile.every(t => t.zu); for (const t of o.teile) t.zu = zu; fertig(); },
  ebNeu: () => neueEbeneRein(K.neueEbene(nameFrei('Ebene ' + (doc.ebenen.length + 1)))),
  ebKopie: () => { const a = ebene(); neueEbeneRein(Object.assign(K.neueEbene(nameFrei(a.name + ' Kopie')), {sichtbar: a.sichtbar, deckkraft: a.deckkraft, objekte: a.objekte.map(o => K.kopie(o))})); },
  ebHoch: () => ebTausch(1), ebRunter: () => ebTausch(-1),
  ebLoeschen: () => { if (doc.ebenen.length < 2) return meldung('Die letzte Ebene bleibt. Ihre Objekte löschst du mit Entf.', true); doc.ebenen.splice(doc.aktiv, 1); doc.aktiv = Math.max(0, doc.aktiv - 1); sel = []; offen = null; fertig(); },
  raster: () => schalte('raster'), einrasten: () => { schalte('einrasten'); meldung(opt.einrasten ? 'Einrasten am Raster ist an.' : 'Einrasten am Raster ist aus.'); }, hilfslinien: () => schalte('hilfslinien'), behalten: () => schalte('behalten'), umriss: () => schalte('umriss'),
  zoomPlus: () => zoomen(1.25), zoomMinus: () => zoomen(.8), einpassen
};
function ebTausch(d) { const i = doc.aktiv, j = i + d; if (j < 0 || j >= doc.ebenen.length) return; [doc.ebenen[i], doc.ebenen[j]] = [doc.ebenen[j], doc.ebenen[i]]; doc.aktiv = j; fertig(); }
const BLEIBT = ['rueck', 'zoomPlus', 'zoomMinus', 'einpassen', 'raster', 'einrasten', 'hilfslinien', 'behalten', 'umriss'];   // stört einen angefangenen Pfad nicht
function befehl(name) { schliesseMenues(); const f = BEFEHLE[name]; if (!f || !doc || zug) return; textEnde(); if (pf && !BLEIBT.includes(name)) pfadFertig(false, true); f(); }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-cmd]'), m = e.target.closest('.mn>button'), k = e.target.closest('.app button');
  if (e.detail && k) k.blur();   // nach einem Mausklick gehören die Tasten wieder der Zeichnung
  if (b) return befehl(b.dataset.cmd);
  if (m) { const mn = m.parentElement, war = mn.classList.contains('offen'); schliesseMenues(); if (!war) mn.classList.add('offen'); return; }
  if (!e.target.closest('.mn')) schliesseMenues();
});
for (const m of $$('.mn')) m.addEventListener('mouseenter', () => { if ($('.mn.offen') && !m.classList.contains('offen')) { schliesseMenues(); m.classList.add('offen'); } });
function schliesseMenues() { $$('.mn.offen').forEach(m => m.classList.remove('offen')); }

/* ---------- Tastatur ---------- */
function abbrechen() {
  if ($('.mn.offen')) return schliesseMenues();
  if (zug) { const pfad = zug.art === 'pfadgriff'; zug = null; tip = null; buehne.classList.remove('zieht'); zeigerNormal(); if (!pfad) return zurueck(stand); }
  if (pf) { pf = null; return zeichnen(); }
  if (kn.size) { kn.clear(); knotenKnoepfe(); return zeichnen(); }
  if (offen) return waehlen([offen], elternId(offen));
  if (wz !== 'auswahl' && !sel.length) return werkzeug('auswahl');
  waehlen([], null);
}
let flaeche = false;   // Tab gehört nur nach einem Mausklick der Zeichnung, sonst wandert er wie üblich durch die Knöpfe (Umschalt+Tab immer)
document.addEventListener('focusin', () => { flaeche = false; });
document.addEventListener('click', e => { if (e.detail) flaeche = !!e.target.closest('.app') && !imFeld(document.activeElement); });
function naechstes() {   // nächstes Objekt von hinten nach vorn
  const da = l => l.filter(q => q.sichtbar && !q.gesperrt).map(q => q.id), l = offen ? da(obj(offen).kinder) : doc.ebenen.filter(e => e.sichtbar && !e.gesperrt).flatMap(e => da(e.objekte)); if (!l.length) return false;
  const id = l[(l.indexOf(sel[sel.length - 1]) + 1) % l.length]; textEnde(); if (!['auswahl', 'knoten'].includes(wz)) werkzeug('auswahl'); waehlen([id]); ebeneVon(id); return true;
}
document.addEventListener('keydown', e => {
  if (imFeld(e.target) || $('dialog[open]') || !doc) return;
  const strg = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), bedient = e.target.closest('input,button,[role=separator]');
  if (e.key === 'Escape') return abbrechen();
  if (strg) {
    const m = e.altKey ? {n: 'neu'}[k] : {z: e.shiftKey ? 'vor' : 'rueck', y: 'vor', a: 'alles', d: 'duplizieren', g: e.shiftKey ? 'aufloesen' : 'gruppieren', s: e.shiftKey ? 'svg' : 'projekt', o: 'oeffnen', e: 'export', c: e.shiftKey && 'inPfad'}[k];
    if (m) { e.preventDefault(); befehl(m); } return;   // Strg+C, X, V: siehe copy, cut, paste
  }
  if (e.altKey || bedient && /^(arrow|page|home|end|enter| )/.test(k)) return;   // Regler und Knöpfe mit der Tastatur bedienen
  if (k === 'tab') { if (!flaeche || bedient || e.shiftKey) return; if (zug || pf) return e.preventDefault(); if (naechstes()) e.preventDefault(); return; }
  if (k === ' ') { e.preventDefault(); if (!leertaste) { leertaste = true; buehne.classList.add('ziehen'); } return; }
  if (pf && (k === 'enter' || k === 'backspace')) { e.preventDefault(); return k === 'enter' ? pfadFertig(false) : pfadZurueck(); }
  if (k.startsWith('arrow')) {
    const n = e.shiftKey ? 10 : 1, dx = k === 'arrowleft' ? -n : k === 'arrowright' ? n : 0, dy = k === 'arrowup' ? -n : k === 'arrowdown' ? n : 0; if (!sel.length || zug) return; e.preventDefault();
    const o = wz === 'knoten' && kn.size && knObj();
    if (o) { if (gesperrt(o.id)) return; const inv = M.invers(weltM(o.id)), a = punkt(inv, 0, 0), b = punkt(inv, dx, dy); for (const q of kn) K.knotenVerschieben(o, ...knTeil(q), b.x - a.x, b.y - a.y); return fertig(); }
    const ids = frei(); if (ids.length) { verwandeln(merkeOrig(ids), M.verschieben(dx, dy)); fertig(); } return;
  }
  if (k === 'delete' || k === 'backspace') { e.preventDefault(); if (!pf) befehl(wz === 'knoten' && kn.size ? 'knMinus' : 'loeschen'); return; }
  const w = (!e.shiftKey || k === '*') && WZ.find(x => x.taste.toLowerCase() === k); if (w) { if (!zug) werkzeug(w.id); return; }
  const m = {x: () => $('#tausch').click(), g: () => befehl(e.shiftKey ? 'einrasten' : 'raster'), u: () => befehl('umriss'), '+': () => befehl('zoomPlus'), '=': () => befehl('zoomPlus'), '-': () => befehl('zoomMinus'), '0': () => befehl('einpassen'), pageup: () => befehl('hoch'), pagedown: () => befehl('runter'), home: () => befehl('vorn'), end: () => befehl('hinten')}[k];
  if (m) { e.preventDefault(); m(); }
});
const leerAus = () => { leertaste = false; buehne.classList.toggle('ziehen', wz === 'hand'); };
document.addEventListener('keyup', e => { if (e.key === ' ') leerAus(); });
window.addEventListener('blur', leerAus);

/* ---------- Dateien ablegen ---------- */
$('#datei').onchange = e => { const f = e.target.files[0]; if (f) oeffnen(f); e.target.value = ''; };
$('#dateiVorlage').onchange = e => { const f = e.target.files[0]; if (f) vorlageEinfuegen(f); e.target.value = ''; };
$('#dateiBild').onchange = e => { const f = e.target.files[0]; if (f) bildEinfuegen(f); e.target.value = ''; };
buehne.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); buehne.classList.add('datei-drueber'); } });
buehne.addEventListener('dragleave', () => buehne.classList.remove('datei-drueber'));
buehne.addEventListener('drop', async e => {
  buehne.classList.remove('datei-drueber'); const f = e.dataTransfer.files[0]; if (!f) return; e.preventDefault();
  if (/\.json$/i.test(f.name)) oeffnen(f); else if (/\.svg$/i.test(f.name) || f.type === 'image/svg+xml') { if (leer()) oeffnen(f); else svgEinfuegen(await f.text(), f.name.replace(/\.[^.]+$/, '')); } else bildEinfuegen(f);
});

/* ---------- Start ---------- */
reglerBauen();
try { const s = ls.get('vektor-doc'); if (s) docSetzen(K.docPruefen(s)); } catch (e) { doc = null; stand = null; undo = []; }
if (!doc) { const d = K.neuesDoc(800, 600); d.hintergrund = '#ffffff'; docSetzen(d, 'zeichnung'); }
werkzeug('auswahl'); paletteZeigen(); dockZeigen(); einpassen();
new ResizeObserver(() => { if (view.eingepasst) einpassen(); else zeichnen(); }).observe(buehne);
})();
