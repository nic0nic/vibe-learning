/*
  vektor-werk.js – Rendern als Pixelbild, Export-Dialog und Farbmodelle für den Vektorgrafik-Editor.
  Baut auf vektor-kern.js auf (window.VektorKern, vorher einbinden). Global: VektorWerk, in Node module.exports.

  farbe.hexZuRgb('#5e81ac') -> [94,129,172]       farbe.rgbZuHex([94,129,172]) -> '#5e81ac'
  farbe.rgbZuCmyk([r,g,b]) -> [c,m,y,k]           Prozent, ungerundet (erst beim Anzeigen runden)
  farbe.cmykZuRgb([c,m,y,k]) -> [r,g,b]           ganze Zahlen; einfache Umrechnung ohne Farbprofil, also nur eine Näherung

  rendern(doc, {breite, format, guete, hintergrund, auswahl, dpi}) -> Promise<{blob, breite, hoehe, bytes, farbtiefe}>
      breite in Pixeln (Standard: Breite des Blatts), die Höhe ergibt sich; format 'png' | 'jpg' | 'webp'; guete 0..1 (jpg, webp).
      hintergrund: weglassen = wie im Dokument, null = durchsichtig, '#rrggbb' = Farbe. JPG wird statt durchsichtig weiß.
      auswahl: [ids] = nur diese Objekte, auf ihre Größe zugeschnitten.
      dpi steht danach in der Datei (PNG: pHYs, JPG: JFIF), bei WebP nicht.
      farbtiefe (Bit je Pixel) ist aus der fertigen Datei gelesen. Fehler als Error mit deutschem Text.

  exportDialog(el, doc, {name, herunterladen(blob, dateiname)}) -> {aufraeumen()}
      baut seinen Inhalt samt Knopf „Speichern“ in das leere Element el. Überschrift und Abbrechen kommen von der Seite.
*/
(function (global) {
'use strict';
const kern = () => {
  const K = global.VektorKern || (typeof require === 'function' ? require('./vektor-kern.js') : null);
  if (!K) throw new Error('vektor-kern.js fehlt.');
  return K;
};

/* ---------- Farben und Zahlen ---------- */
const farbe = {
  hexZuRgb(hex) {
    let s = String(hex).replace('#', '');
    if (s.length === 3) s = s.replace(/./g, '$&$&');
    return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16));
  },
  rgbZuHex(rgb) { return '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); },
  rgbZuCmyk([r, g, b]) {
    const hell = Math.max(r, g, b) / 255;
    return hell ? [r, g, b].map(v => (1 - v / 255 / hell) * 100).concat((1 - hell) * 100) : [0, 0, 0, 100];
  },
  cmykZuRgb([c, m, y, k]) { return [c, m, y].map(v => Math.round(255 * (1 - v / 100) * (1 - k / 100))); }
};
const deutsch = (n, stellen = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: stellen });
// 1 KB = 1024 Byte, 1 MB = 1024 KB wie im Windows-Explorer; weg = Umrechnung zum Nachrechnen ausschreiben
function groesseText(bytes, weg) {
  const byte = deutsch(bytes) + ' Byte', mb = bytes >= 1024 * 1024, wert = bytes / (mb ? 1024 * 1024 : 1024);
  if (bytes < 1024) return byte;
  const kurz = deutsch(wert, 1) + (mb ? ' MB' : ' KB');
  return weg ? `${byte}\n${deutsch(bytes)} : 1024${mb ? ' : 1024' : ''} ${Number.isInteger(wert * 10) ? '=' : '≈'} ${kurz}` : `${byte} (${kurz})`;
}

/* ---------- Bilddateien: dpi eintragen, Farbtiefe lesen ---------- */
const u32 = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const kennung = (b, i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
function crc32(b) {
  let c = ~0;
  for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xEDB88320 : 0); }
  return ~c >>> 0;
}
function zusammen(...teile) {
  const aus = new Uint8Array(teile.reduce((s, t) => s + t.length, 0)); let i = 0;
  for (const t of teile) { aus.set(t, i); i += t.length; }
  return aus;
}
function pngMitDpi(b, dpi) {
  const block = new Uint8Array(21), sicht = new DataView(block.buffer), jeMeter = Math.round(dpi / 0.0254);
  sicht.setUint32(0, 9); block.set([0x70, 0x48, 0x59, 0x73], 4);   // „pHYs“
  sicht.setUint32(8, jeMeter); sicht.setUint32(12, jeMeter); block[16] = 1;
  sicht.setUint32(17, crc32(block.subarray(4, 17)));
  const teile = [b.subarray(0, 8)];
  for (let i = 8; i + 12 <= b.length;) {
    const ende = i + 12 + u32(b, i), art = kennung(b, i + 4);
    if (art !== 'pHYs') teile.push(b.subarray(i, ende));
    if (art === 'IHDR') teile.push(block);
    i = ende;
  }
  return zusammen(...teile);
}
function jpgMitDpi(b, dpi) {
  const d = Math.round(dpi), werte = [1, d >> 8, d & 255, d >> 8, d & 255];
  if (b[2] === 0xFF && b[3] === 0xE0 && kennung(b, 6) === 'JFIF') { const aus = b.slice(); aus.set(werte, 13); return aus; }
  return zusammen(b.subarray(0, 2), new Uint8Array([0xFF, 0xE0, 0, 16, 74, 70, 73, 70, 0, 1, 1, ...werte, 0, 0]), b.subarray(2));
}
function farbtiefe(b) {   // Bit je Pixel, wie es in der Datei steht; null = nicht erkannt
  if (b[0] === 0x89) return b[24] * { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[b[25]];
  if (b[0] === 0xFF) {
    for (let i = 2; i + 9 < b.length; i += 2 + (b[i + 2] << 8 | b[i + 3])) {
      if (b[i] !== 0xFF) return null;
      const m = b[i + 1];
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return b[i + 4] * b[i + 9];
    }
    return null;
  }
  if (kennung(b, 8) === 'WEBP') {
    const art = kennung(b, 12);
    return (art === 'VP8X' && b[20] & 16) || (art === 'VP8L' && b[24] & 16) ? 32 : 24;
  }
  return null;
}

/* ---------- Rendern ---------- */
const FORMATE = { png: ['image/png', 'PNG'], jpg: ['image/jpeg', 'JPG'], webp: ['image/webp', 'WebP'] };
const MAX_PIXEL = 40e6, MAX_SEITE = 16000, MAX_DPI = 2400;
function bildLaden(adresse) {
  return new Promise((ok, fehler) => {
    const bild = new Image();
    bild.onload = () => ok(bild);
    bild.onerror = () => fehler(new Error('Die Grafik ließ sich nicht rendern.'));
    bild.src = adresse;
  });
}
async function rendern(doc, o = {}) {
  const K = kern(), format = o.format || 'png';
  if (!FORMATE[format]) throw new Error('Unbekanntes Format: ' + format);
  const [mime, formatName] = FORMATE[format];
  let feld = { x: 0, y: 0, b: doc.b, h: doc.h };
  if (o.auswahl && o.auswahl.length) {
    feld = K.kastenWelt(doc, o.auswahl, { mitKontur: true });
    if (!feld || !(feld.b > 0 && feld.h > 0)) throw new Error('Die Auswahl hat keine Fläche und lässt sich nicht rendern.');
  }
  const breite = Math.round(o.breite || feld.b), hoehe = Math.max(1, Math.round(breite * feld.h / feld.b));
  if (!(breite >= 1)) throw new Error('Die Breite muss mindestens 1 Pixel sein.');
  if (breite * hoehe > MAX_PIXEL || Math.max(breite, hoehe) > MAX_SEITE)
    throw new Error(`${deutsch(breite)} × ${deutsch(hoehe)} Pixel sind zu viel für den Browser. Bitte weniger Pixel oder weniger dpi wählen (höchstens ${MAX_PIXEL / 1e6} Millionen Pixel).`);
  let hg = o.hintergrund === undefined ? doc.hintergrund : o.hintergrund;
  if (!hg && format === 'jpg') hg = '#ffffff';

  // Der Hintergrund kommt auf die Leinwand, das SVG bleibt durchsichtig. Data-URL statt Blob-URL: sonst sperrt file:// das Speichern.
  const svg = K.svg({ ...doc, hintergrund: null }, { auswahl: o.auswahl, ausschnitt: feld, breite, hoehe, einrueckung: false })
    .replace('<svg ', '<svg preserveAspectRatio="none" ');   // die gerundete Höhe ganz ausfüllen
  const bild = await bildLaden('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.toWellFormed ? svg.toWellFormed() : svg));
  const leinwand = document.createElement('canvas'); leinwand.width = breite; leinwand.height = hoehe;
  const g = leinwand.getContext('2d', { alpha: !hg });
  if (!g) throw new Error('Für dieses Bild reicht der Speicher nicht. Bitte weniger Pixel wählen.');
  if (hg) { g.fillStyle = hg; g.fillRect(0, 0, breite, hoehe); }
  g.drawImage(bild, 0, 0, breite, hoehe);
  const roh = await new Promise(ok => leinwand.toBlob(ok, mime, o.guete === undefined ? 0.9 : o.guete));
  leinwand.width = leinwand.height = 0;
  if (!roh) throw new Error('Für dieses Bild reicht der Speicher nicht. Bitte weniger Pixel wählen.');
  if (roh.type !== mime) throw new Error(`Dieser Browser kann nicht als ${formatName} speichern.`);   // toBlob liefert dann heimlich PNG
  let b = new Uint8Array(await roh.arrayBuffer());
  if (o.dpi && format === 'png') b = pngMitDpi(b, o.dpi);
  if (o.dpi && format === 'jpg') b = jpgMitDpi(b, o.dpi);
  return { blob: new Blob([b], { type: mime }), breite, hoehe, bytes: b.length, farbtiefe: farbtiefe(b) };
}

/* ---------- Export-Dialog ---------- */
const CSS = `
.vw-gitter{display:grid;grid-template-columns:auto 1fr;gap:8px 12px;align-items:center}
.vw-gitter>.vw-wert{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.vw{font-size:14px}
.vw .seg{justify-self:start}
.vw .feld{padding:5px 8px}
.vw .vw-zahl{width:84px}
.vw .vw-info{margin:12px 0 0;padding:8px 10px;background:var(--panel2);border:1px solid var(--border);border-radius:8px}
.vw .vw-info .vw-gitter{gap:3px 12px;align-items:baseline;white-space:pre-line}
.vw .vw-fehler{color:var(--err);margin:8px 0 0;min-height:1.4em}
.vw .vw-fuss{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}
.vw [hidden]{display:none!important}`;
function bauen(el, kinder) {
  if (!document.getElementById('vw-stil')) { const st = document.createElement('style'); st.id = 'vw-stil'; st.textContent = CSS; document.head.append(st); }
  const huelle = neu('div', { class: 'vw' }, kinder); el.replaceChildren(huelle); return huelle;
}
function neu(tag, eigenschaften = {}, kinder = []) {   // Texte immer als Textknoten, nie als HTML
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(eigenschaften)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== null && v !== false) e.setAttribute(k, v === true ? '' : v);
  e.append(...[].concat(kinder)); return e;
}
function umschalter(name, eintraege, wert, geaendert) {   // Knopfreihe wie im Pixel-Editor
  const reihe = neu('span', { class: 'seg', role: 'group', 'aria-label': name });
  const zeigen = () => { for (const k of reihe.children) { k.classList.toggle('an', k.dataset.v === wert); k.setAttribute('aria-pressed', k.dataset.v === wert); } };
  for (const [v, t] of Object.entries(eintraege)) reihe.append(neu('button', { type: 'button', 'data-v': v, onclick: () => { wert = v; zeigen(); geaendert(v); } }, t));
  zeigen(); return reihe;
}

function exportDialog(el, doc, { name = 'grafik', herunterladen }) {
  let format = 'png', uhr = 0, lauf = 0, ergebnis = null, zu = false;
  const feld = (wert, min, max, label) => neu('input', { class: 'feld vw-zahl', type: 'number', min, max, step: 1, value: wert, 'aria-label': label });
  const breite = feld(Math.round(doc.b), 1, MAX_SEITE, 'Breite in Pixeln'), hoehe = feld(Math.round(doc.h), 1, MAX_SEITE, 'Höhe in Pixeln'), dpi = feld(96, 1, MAX_DPI, 'Auflösung in dpi');
  const guete = neu('input', { type: 'range', min: 10, max: 100, step: 5, value: 90, 'aria-label': 'Qualität' }), gueteText = neu('span', { class: 'klein' });
  const durchsichtig = neu('input', { type: 'checkbox', checked: !doc.hintergrund });
  const durchZeile = neu('label', { class: 'klein' }, [durchsichtig, 'durchsichtiger Hintergrund']);
  const info = neu('div', { class: 'vw-gitter' }), fehler = neu('p', { class: 'vw-fehler', role: 'alert' });
  const speichern = neu('button', { type: 'button', class: 'btn haupt', disabled: true, onclick: () => { if (ergebnis) herunterladen(ergebnis.blob, name + '.' + format); } }, '⬇ Speichern');
  const gueteName = neu('span', {}, 'Qualität'), gueteFeld = neu('span', { class: 'vw-wert' }, [guete, gueteText]);
  const huelle = bauen(el, [
    neu('div', { class: 'vw-gitter' }, [
      'Format', umschalter('Format', { png: 'PNG', jpg: 'JPG', webp: 'WebP' }, format, f => { format = f; neuRechnen(0); }),
      'Auflösung', neu('span', { class: 'vw-wert' }, [dpi, 'dpi']),
      'Bildgröße', neu('span', { class: 'vw-wert' }, [breite, '×', hoehe, 'Pixel']),
      gueteName, gueteFeld, '', durchZeile].map(k => typeof k === 'string' ? neu('span', {}, k) : k)),
    neu('div', { class: 'vw-info', 'aria-live': 'polite' }, info), fehler, neu('div', { class: 'vw-fuss' }, speichern)]);
  const zeile = (n, w) => [neu('span', { class: 'klein' }, n), neu('span', {}, w)];
  let zoll = doc.b / 96;   // Druckbreite; bleibt gleich, wenn die dpi geändert werden
  const hoeheSetzen = () => { hoehe.value = !breite.value ? '' : Math.max(1, Math.round(+breite.value * doc.h / doc.b)); };
  const zollSetzen = () => { if (+dpi.value >= 1) zoll = +breite.value / +dpi.value; neuRechnen(); };
  breite.addEventListener('input', () => { hoeheSetzen(); zollSetzen(); });
  hoehe.addEventListener('input', () => { breite.value = !hoehe.value ? '' : Math.max(1, Math.round(+hoehe.value * doc.b / doc.h)); zollSetzen(); });
  dpi.addEventListener('input', () => {   // mehr dpi = mehr Pixel, die Druckgröße bleibt
    if (+dpi.value >= 1) { breite.value = Math.max(1, Math.round(zoll * +dpi.value)); hoeheSetzen(); }
    neuRechnen();
  });
  guete.addEventListener('input', () => neuRechnen()); durchsichtig.addEventListener('change', () => neuRechnen(0));
  huelle.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.stopPropagation(); speichern.click(); } });
  function neuRechnen(warten = 350) {
    gueteName.hidden = gueteFeld.hidden = format === 'png'; durchZeile.hidden = format === 'jpg'; gueteText.textContent = guete.value + ' %';
    clearTimeout(uhr); lauf++; ergebnis = null; speichern.disabled = true; fehler.textContent = ''; uhr = setTimeout(rechnen, warten);
  }
  async function rechnen() {
    const nr = lauf, d = +dpi.value;
    try {
      if (!(d >= 1 && d <= MAX_DPI)) throw new Error(`Bitte als Auflösung 1 bis ${MAX_DPI} dpi eingeben.`);
      if (!(+breite.value >= 1)) throw new Error('Bitte die Bildgröße als Zahl ab 1 eingeben.');
      const e = await rendern(doc, { breite: +breite.value, format, guete: guete.value / 100, dpi: d, hintergrund: durchsichtig.checked ? null : doc.hintergrund || '#ffffff' });
      if (nr !== lauf || zu) return;
      ergebnis = e; speichern.disabled = false;
      if (document.activeElement !== hoehe) hoehe.value = e.hoehe;
      const alpha = e.farbtiefe === 32, cm = p => deutsch(p / d * 2.54, 1);
      info.replaceChildren(
        ...zeile('Dateigröße', groesseText(e.bytes)),
        ...zeile('ohne Kompression', `${deutsch(e.breite)} × ${deutsch(e.hoehe)} Pixel × ${e.farbtiefe} Bit : 8\n= ${groesseText(e.breite * e.hoehe * e.farbtiefe / 8, true)}`),
        ...zeile('Farbtiefe', `${e.farbtiefe} Bit je Pixel: ${deutsch(2 ** 24)} Farben` + (alpha ? ' und 256 Stufen Durchsichtigkeit' : '')),
        ...zeile('Druckgröße', `${cm(e.breite)} × ${cm(e.hoehe)} cm` + (format === 'webp' ? ' (WebP speichert die dpi nicht mit)' : '')));
    } catch (f) { if (nr === lauf && !zu) { info.replaceChildren(...zeile('Dateigröße', '–')); fehler.textContent = f.message; } }
  }
  neuRechnen(0);
  return { aufraeumen() { zu = true; clearTimeout(uhr); ergebnis = null; el.replaceChildren(); } };
}

const VektorWerk = { farbe, rendern, exportDialog };
global.VektorWerk = VektorWerk;
if (typeof module !== 'undefined' && module.exports) module.exports = VektorWerk;
})(typeof window !== 'undefined' ? window : globalThis);
