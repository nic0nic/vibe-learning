/*
  bild.js – Nachtschicht: alles, was man sieht (Räume, Figuren, Licht, Filter)

  const B = NachtBild.erzeugen(canvas)
    B.ruhig = true              weniger Bewegung: kein Wackeln, kein Rauschen, kein Blitz, kein Flackern
    B.blut = false              ohne Blut (Pflaster und Verband bleiben)
    B.frei = {x, y, w, h}       sichtbarer Bereich des Canvas in CSS-Punkten (neben dem Editor); Kamera fährt dorthin
    B.raum('lobby' | 'flur')    Raum wählen
    B.zeige(W, dt)              ein Bild der Welt W (welt.js) zeichnen; Kinder-Stockwerke (W.kind, kind.js) zeichnet kindbild.js
                                isometrisch, Licht, Teilchen, Wörter und Filter sind gemeinsam
    B.ereignis(typ, daten)      Ereignisse der Welt: Druckwellen, Staub, Geräuschwörter
    B.wort(text, x, y, farbe, gross)   Geräuschwort in die Bühne
    B.ort(x, y)                 Bühnenpunkt → CSS-Punkt im Canvas (für Sprechblasen)
    B.neuerKampf()              Teilchen und Flecken zurücksetzen

  TEXTUREN (Platzhalter): Jede Textur ist ein Eintrag {b, h, mal(c, b, h)}. Für ein fertiges Bild
    NachtBild.TEXTUREN.teppich_lobby.src = 'nachtschicht/bilder/teppich.png'   (Größe b × h oder ein Vielfaches)
  eintragen. Geladen wird beim ersten Zeichnen, bis dahin steht der Platzhalter. In Einzeldateien und ByCS-Paketen
  werden Bilder nur mitgenommen, wenn src eine data:-Adresse ist.

  Aufbau eines Bildes: Raum (fertig vorgemalt) → Zonen am Boden → Figuren → Möbel vorne → Licht (multiplizieren)
  → Leuchten (addieren) → Geräuschwörter → Filter in WebGL (Farbstimmung, Schimmer, Körnung, Randabdunklung,
  Druckwellen, Farbsaum). Ohne WebGL erscheint dasselbe Bild ohne Filter.
*/
(function () {
  'use strict';
  const BW = 760, BH = 440, R = {x: 124, y: 60, w: 512, h: 320, wand: 88};
  const BODEN = R.y + R.wand, UNTEN = R.y + R.h, RECHTS = R.x + R.w;
  const TAU = Math.PI * 2;
  const leinwand = (b, h) => { const c = document.createElement('canvas'); c.width = b; c.height = h; return c; };
  const klemme = (v, a, b) => Math.max(a, Math.min(b, v));
  // fester Zufall, damit der Raum immer gleich aussieht
  const wuerfel = s => () => { s = (s * 16807) % 2147483647; return (s & 0xffff) / 0xffff; };

  /* ---------- Malhilfen ---------- */
  function re(c, f, x, y, b, h) { c.fillStyle = f; c.fillRect(x, y, b, h); }
  function ell(c, f, x, y, rx, ry) { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); }
  function form(c, f, p, zu = true) { c.fillStyle = f; c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); if (zu) c.closePath(); c.fill(); }
  function linie(c, f, w, p) { c.strokeStyle = f; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke(); }
  // Kasten schräg von oben: Deckfläche und Vorderseite
  function kasten(c, x, y, b, h, oben, o, v) { re(c, v, x, y + oben, b, h - oben); re(c, o, x, y, b, oben); re(c, 'rgba(255,240,200,.18)', x, y, b, 1); re(c, 'rgba(0,0,0,.35)', x, y + oben, b, 1); re(c, 'rgba(0,0,0,.4)', x, y + h - 2, b, 2); }

  function glanz(k, x, y, r, farbe, st) { const g = k.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${farbe},${st})`); g.addColorStop(.45, `rgba(${farbe},${st * .42})`); g.addColorStop(1, `rgba(${farbe},0)`); k.fillStyle = g; k.fillRect(x - r, y - r, 2 * r, 2 * r); }

  /* ---------- Texturen (Platzhalter) ---------- */
  const TEXTUREN = {
    teppich_lobby: {b: 48, h: 36, mal(c, b, h) {
      re(c, '#6b1f2a', 0, 0, b, h);
      for (const [x, y] of [[0, 0], [b, 0], [0, h], [b, h], [b / 2, h / 2]]) {
        form(c, '#8a2c30', [[x - 22, y], [x, y - 16], [x + 22, y], [x, y + 16]]);
        form(c, '#c08a3e', [[x - 14, y], [x, y - 10], [x + 14, y], [x, y + 10]]);
        form(c, '#3c1420', [[x - 10, y], [x, y - 7], [x + 10, y], [x, y + 7]]);
        ell(c, '#c08a3e', x, y, 3, 2);
      }
    }},
    teppich_flur: {b: 40, h: 40, mal(c, b, h) {
      re(c, '#b4481f', 0, 0, b, h);
      for (const [x, y] of [[0, 0], [20, 20], [40, 0], [0, 40], [40, 40]]) {
        for (const [r, f] of [[19, '#5d1a1c'], [14, '#d9822b'], [9, '#5d1a1c'], [4, '#e7b45a']]) { c.fillStyle = f; c.beginPath(); c.arc(x, y + 6, r, Math.PI, 0); c.lineTo(x + r, y + 10); c.lineTo(x - r, y + 10); c.fill(); }
      }
    }},
    tapete_lobby: {b: 24, h: 32, mal(c, b, h) {
      re(c, '#5f6b4a', 0, 0, b, h); re(c, '#56613f', 0, 0, 12, h);
      for (const [x, y] of [[6, 8], [18, 24]]) { ell(c, '#93905a', x, y, 2, 4); ell(c, '#93905a', x - 4, y + 3, 2, 3); ell(c, '#93905a', x + 4, y + 3, 2, 3); re(c, '#93905a', x - .5, y + 3, 1, 7); }
    }},
    tapete_flur: {b: 20, h: 40, mal(c, b, h) {
      re(c, '#a98c55', 0, 0, b, h); re(c, '#9a7c48', 0, 0, 3, h); re(c, '#b99c66', 10, 0, 1, h);
      ell(c, '#80603a', 10, 10, 4, 6); ell(c, '#a98c55', 10, 10, 2, 4); ell(c, '#80603a', 0, 30, 4, 6); ell(c, '#80603a', 20, 30, 4, 6);
    }},
    holz: {b: 32, h: 30, mal(c, b, h) {
      re(c, '#4a2c1c', 0, 0, b, h); re(c, '#6d4329', 0, 0, b, 3); re(c, '#2e1a10', 0, 3, b, 1);
      re(c, '#3a2115', 4, 8, b - 8, h - 15); re(c, '#5a3622', 5, 9, b - 10, 1); re(c, '#5a3622', 5, 9, 1, h - 17); re(c, '#2b180f', 0, h - 4, b, 4);
    }},
    tuer: {b: 38, h: 66, mal(c, b, h) {
      re(c, '#2a170f', 0, 0, b, h); re(c, '#6a3f26', 3, 3, b - 6, h - 3);
      for (const y of [8, 36]) { re(c, '#4c2b1a', 8, y, b - 16, 22); re(c, '#7d4d30', 9, y + 1, b - 18, 1); }
      ell(c, '#e0b04c', b - 8, 36, 2, 2);
    }},
    aufzug: {b: 62, h: 74, mal(c, b, h) {
      re(c, '#8a6a34', 0, 0, b, h); re(c, '#c79f52', 2, 2, b - 4, 2); re(c, '#3d2d1a', 5, 14, b - 10, h - 14);
      for (let x = 8; x < b - 6; x += 5) { re(c, '#b08a45', x, 15, 2, h - 15); }
      re(c, '#1c130b', b / 2 - .5, 14, 1, h - 14); c.strokeStyle = '#e8c877'; c.lineWidth = 1.5; c.beginPath(); c.arc(b / 2, 12, 8, Math.PI, 0); c.stroke(); linie(c, '#b3312c', 1.5, [[b / 2, 12], [b / 2 - 5, 7]]);
    }},
    fenster: {b: 50, h: 62, mal(c, b, h) {
      re(c, '#3a2417', 0, 0, b, h); const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1d3558'); g.addColorStop(1, '#5d86a8'); c.fillStyle = g; c.fillRect(4, 4, b - 8, h - 9);
      re(c, '#3a2417', b / 2 - 1, 4, 2, h - 8); re(c, '#3a2417', 4, 26, b - 8, 2); re(c, '#5e3b25', -2, h - 5, b + 4, 5);
    }},
    vorhang: {b: 14, h: 70, mal(c, b, h) { for (let x = 0; x < b; x += 4) { re(c, '#7a1f2b', x, 0, 4, h); re(c, '#51131d', x + 2, 0, 2, h); } re(c, '#c99a45', 0, 46, b, 3); }},
    gemaelde: {b: 40, h: 34, mal(c, b, h) {
      re(c, '#b98a3a', 0, 0, b, h); re(c, '#7c5820', 2, 2, b - 4, h - 4); re(c, '#2c3a33', 4, 4, b - 8, h - 8);
      form(c, '#3c2b25', [[9, h - 4], [13, 20], [27, 20], [31, h - 4]]); ell(c, '#c9a184', 20, 14, 6, 7.5); re(c, '#4a3a30', 14, 5, 12, 4); re(c, '#4a3a30', 16, 19, 8, 2);
    }},
    tresen: {b: 150, h: 46, mal(c, b, h) { kasten(c, 0, 0, b, h, 15, '#7b4c2e', '#4d2d1c'); for (let x = 6; x < b - 20; x += 29) { re(c, '#3a2014', x, 21, 23, 19); re(c, '#65402a', x, 21, 23, 1); } re(c, '#c79f52', 0, 15, b, 1); }},
    schluesselwand: {b: 92, h: 44, mal(c, b, h) {
      re(c, '#3d2416', 0, 0, b, h); for (let z = 0; z < 4; z++) for (let s = 0; s < 9; s++) { re(c, '#22130b', 3 + s * 10, 3 + z * 10, 8, 8); if ((s * 7 + z * 5) % 4) { re(c, '#d8ad55', 6 + s * 10, 5 + z * 10, 1, 4); re(c, '#b3312c', 5 + s * 10, 8 + z * 10, 3, 3); } }
    }},
    standuhr: {b: 26, h: 84, mal(c, b, h) { re(c, '#3a2014', 2, 8, b - 4, h - 8); form(c, '#5a3520', [[0, 10], [b / 2, 0], [b, 10]]); re(c, '#5a3520', 4, 12, b - 8, 20); ell(c, '#efe3c2', b / 2, 22, 8, 8); re(c, '#1c0f08', 7, 37, b - 14, 32); re(c, '#5a3520', 0, h - 8, b, 8); }},
    sessel: {b: 44, h: 42, mal(c, b, h) { re(c, '#2b4a45', 3, 0, b - 6, 22); re(c, '#3c655e', 5, 1, b - 10, 3); re(c, '#3c655e', 8, 18, b - 16, 12); re(c, '#20383a', 8, 30, b - 16, 8); for (const x of [0, b - 9]) { re(c, '#3c655e', x, 14, 9, 6); re(c, '#23403d', x, 20, 9, 18); } re(c, '#1b0f08', 2, h - 4, 4, 4); re(c, '#1b0f08', b - 6, h - 4, 4, 4); }},
    palme: {b: 44, h: 66, mal(c, b, h) {
      form(c, '#8a4a2c', [[14, h - 18], [30, h - 18], [27, h], [17, h]]); re(c, '#a65d38', 13, h - 20, 18, 4);
      for (let i = 0; i < 9; i++) { const w = -Math.PI + i * Math.PI / 8, x = 22 + Math.cos(w) * 20, y = 30 + Math.sin(w) * 26; c.strokeStyle = i % 2 ? '#3f6b3b' : '#2d4f31'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(22, h - 20); c.quadraticCurveTo(22 + Math.cos(w) * 8, y - 4, x, y + 6); c.stroke(); }
    }},
    kofferwagen: {b: 60, h: 62, mal(c, b, h) {
      c.strokeStyle = '#d4a94f'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(4, h - 8); c.lineTo(4, 18); c.quadraticCurveTo(30, -10, b - 4, 18); c.lineTo(b - 4, h - 8); c.stroke();
      kasten(c, 8, 30, 30, 22, 6, '#7d5a3a', '#5b3c25'); kasten(c, 30, 24, 22, 28, 6, '#4a5f6d', '#33444f'); kasten(c, 14, 16, 24, 16, 5, '#93423a', '#6e2d28'); re(c, '#8a2c30', 2, h - 12, b - 4, 6); ell(c, '#111', 9, h - 3, 3, 3); ell(c, '#111', b - 9, h - 3, 3, 3);
    }},
    koffer: {b: 30, h: 24, mal(c, b, h) { kasten(c, 0, 4, b, h - 4, 6, '#a2683a', '#7a4826'); re(c, '#d8ad55', 6, 11, 3, 4); re(c, '#d8ad55', b - 9, 11, 3, 4); re(c, '#3a2014', 11, 1, 8, 3); re(c, '#5b86a0', 12, 14, 7, 5); }},
    automat: {b: 42, h: 74, mal(c, b, h) {
      kasten(c, 0, 0, b, h, 8, '#39566b', '#22384a'); re(c, '#9fe4ee', 4, 13, 26, 40); for (let z = 0; z < 4; z++) for (let s = 0; s < 4; s++) re(c, ['#c94f4f', '#e0a33c', '#4b9b62', '#7a5fa8'][(z + s) % 4], 6 + s * 6, 16 + z * 9, 4, 6);
      re(c, '#0f1b24', 32, 16, 7, 14); re(c, '#0f1b24', 6, 58, 24, 8);
    }},
    bausteinkiste: {b: 40, h: 28, mal(c, b, h) { kasten(c, 0, 8, b, h - 8, 4, '#3d6fb0', '#2a4f82'); re(c, '#e9e2d0', 6, 14, b - 12, 7); c.fillStyle = '#2a4f82'; c.font = 'bold 7px sans-serif'; c.fillText('BAU', 12, 20); [['#d8342c', 4, 3], ['#f2c230', 14, 1], ['#3aa05a', 24, 4], ['#2e6fd8', 30, 2]].forEach(([f, x, y]) => { re(c, f, x, y, 9, 6); re(c, f, x + 1, y - 2, 2, 2); re(c, f, x + 5, y - 2, 2, 2); }); }},
    dreirad: {b: 34, h: 30, mal(c, b, h) { ell(c, '#16110f', 25, 21, 8, 8); ell(c, '#777', 25, 21, 5, 5); ell(c, '#16110f', 7, 24, 5, 5); linie(c, '#b3312c', 3, [[7, 22], [18, 14], [25, 21]]); linie(c, '#d8d2c4', 2, [[25, 20], [22, 5], [16, 4]]); linie(c, '#d8d2c4', 2, [[22, 5], [28, 4]]); re(c, '#222', 9, 12, 9, 3); }},
    servierwagen: {b: 46, h: 44, mal(c, b, h) { kasten(c, 2, 8, b - 4, 12, 9, '#ded6c4', '#b9ae97'); re(c, '#8c8270', 4, 20, 2, 18); re(c, '#8c8270', b - 6, 20, 2, 18); re(c, '#a89d88', 4, 32, b - 8, 3); ell(c, '#111', 6, h - 4, 3, 3); ell(c, '#111', b - 6, h - 4, 3, 3); c.fillStyle = '#c9ced2'; c.beginPath(); c.arc(17, 12, 9, Math.PI, 0); c.fill(); ell(c, '#eef2f4', 17, 2, 2, 2); re(c, '#6e1b26', 32, 0, 5, 13); re(c, '#2a4a35', 33, -4, 3, 6); }},
    lampe: {b: 22, h: 30, mal(c, b, h) { re(c, '#b98a3a', 10, 12, 2, 14); ell(c, '#8a6527', 11, 27, 6, 2.5); form(c, '#f2d48c', [[6, 0], [16, 0], [21, 14], [1, 14]]); }},
    wandlampe: {b: 16, h: 22, mal(c, b, h) { re(c, '#b98a3a', 7, 10, 2, 10); ell(c, '#b98a3a', 8, 19, 4, 2.5); form(c, '#ffe3a0', [[4, 0], [12, 0], [15, 11], [1, 11]]); }},
    heizung: {b: 46, h: 22, mal(c, b, h) { for (let x = 0; x < b; x += 6) { re(c, '#b7aa92', x, 0, 5, h - 2); re(c, '#7f745f', x + 4, 0, 1, h - 2); } }}
  };
  const fertig = {};
  function T(name) {
    const e = TEXTUREN[name];
    if (!fertig[name]) { const l = leinwand(e.b, e.h); e.mal(l.getContext('2d'), e.b, e.h); fertig[name] = l; }
    if (e.src && !e.laedt) { e.laedt = true; const i = new Image(); i.onload = () => { fertig[name] = i; Object.keys(raeume).forEach(k => delete raeume[k]); }; i.src = e.src; }
    return fertig[name];
  }
  const setz = (c, name, x, y) => c.drawImage(T(name), x, y, TEXTUREN[name].b, TEXTUREN[name].h);
  function flaeche(c, name, x, y, b, h) {
    const e = TEXTUREN[name], i = T(name);
    c.save(); c.beginPath(); c.rect(x, y, b, h); c.clip();
    for (let yy = y; yy < y + h; yy += e.h) for (let xx = x; xx < x + b; xx += e.b) c.drawImage(i, xx, yy, e.b, e.h);
    c.restore();
  }

  /* ---------- Räume ---------- */
  // dinge: [Textur, x, y (Oberkante), Schatten?]; vorne wird über die Figuren gemalt; licht: [x, y, Radius, Farbe, Stärke, Unruhe]
  const WARM = '255,176,92', KALT = '120,165,225';
  const RAEUME = {
    lobby: {
      teppich: 'teppich_lobby', tapete: 'tapete_lobby', grund: [84, 84, 124],
      wand: [['vorhang', 138, 62], ['fenster', 150, 66], ['vorhang', 198, 62], ['gemaelde', 222, 76], ['schluesselwand', 280, 70], ['gemaelde', 388, 76], ['aufzug', 446, 74], ['vorhang', 520, 62], ['fenster', 532, 66], ['vorhang', 580, 62]],
      dinge: [['tresen', 250, 122, 1], ['standuhr', 600, 70, 1], ['lampe', 262, 104], ['palme', 126, 112, 1], ['heizung', 534, 128]],
      vorne: [['sessel', 128, 336, 1], ['palme', 592, 318, 1], ['kofferwagen', 184, 330, 1], ['sessel', 544, 338, 1]],
      licht: [[273, 110, 120, WARM, 1, .04], [380, 235, 235, WARM, .62, .02], [477, 84, 70, WARM, .7, .02], [612, 100, 70, WARM, .4, .05], [150, 330, 95, WARM, .5, .03], [612, 330, 85, WARM, .4, .03]],
      fenster: [[175, 148], [557, 148]], augen: [[222, 76], [388, 76]], uhr: [613, 92]
    },
    flur: {
      teppich: 'teppich_flur', tapete: 'tapete_flur', grund: [80, 74, 110],
      wand: [['tuer', 146, 82], ['wandlampe', 196, 88], ['tuer', 224, 82], ['gemaelde', 274, 78], ['wandlampe', 326, 88], ['tuer', 352, 82], ['wandlampe', 402, 88], ['vorhang', 424, 62], ['fenster', 438, 66], ['vorhang', 488, 62], ['tuer', 518, 82]],
      dinge: [['automat', 588, 88, 1], ['heizung', 440, 128], ['dreirad', 130, 152, 1]],
      vorne: [['servierwagen', 130, 338, 1], ['palme', 594, 318, 1], ['koffer', 540, 360, 1]],
      licht: [[204, 96, 115, WARM, .95, .03], [334, 96, 115, WARM, .95, .09], [410, 96, 115, WARM, .95, .03], [380, 255, 225, WARM, .5, .02], [608, 130, 120, '130,225,240', .85, .03], [150, 345, 80, WARM, .4, .03]],
      fenster: [[463, 148]], augen: [[274, 78]], nummern: [[165, '234'], [243, '235'], [371, '236'], [537, '238']]
    }
  };
  const raeume = {};
  function male(name) {
    if (raeume[name]) return raeume[name];
    const D = RAEUME[name], hinten = leinwand(BW, BH), vorne = leinwand(BW, BH), c = hinten.getContext('2d', {willReadFrequently: true}), v = vorne.getContext('2d', {willReadFrequently: true}), z = wuerfel(77);
    re(c, '#07060b', 0, 0, BW, BH);
    re(c, '#1b1213', R.x - 12, R.y - 12, R.w + 24, R.h + 24); re(c, '#3a2719', R.x - 12, R.y - 12, R.w + 24, 2); re(c, '#2a1b13', R.x - 3, R.y - 3, R.w + 6, R.h + 6);
    flaeche(c, D.teppich, R.x, BODEN, R.w, R.h - R.wand);
    // Teppichrand
    c.strokeStyle = 'rgba(224,176,76,.5)'; c.lineWidth = 2; c.strokeRect(R.x + 14, BODEN + 10, R.w - 28, UNTEN - BODEN - 20);
    c.strokeStyle = 'rgba(20,8,10,.6)'; c.lineWidth = 3; c.strokeRect(R.x + 18, BODEN + 14, R.w - 36, UNTEN - BODEN - 28);
    flaeche(c, D.tapete, R.x, R.y, R.w, R.wand - 30); flaeche(c, 'holz', R.x, BODEN - 30, R.w, 30); re(c, '#2a170f', R.x, R.y, R.w, 5); re(c, '#7a5230', R.x, R.y + 5, R.w, 1);
    D.wand.forEach(([t, x, y]) => { re(c, 'rgba(0,0,0,.28)', x + 2, y + 2, TEXTUREN[t].b, Math.min(TEXTUREN[t].h, BODEN - y)); setz(c, t, x, y); });
    (D.nummern || []).forEach(([x, n]) => { re(c, '#e0b04c', x - 9, 88, 18, 9); c.fillStyle = '#2a170f'; c.font = 'bold 8px sans-serif'; c.textAlign = 'center'; c.fillText(n, x, 95); });
    // Schatten der Wand auf dem Boden, Rundum-Verdunklung
    let g = c.createLinearGradient(0, BODEN, 0, BODEN + 34); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(R.x, BODEN, R.w, 34);
    for (const [x0, x1] of [[R.x, R.x + 30], [RECHTS, RECHTS - 30]]) { g = c.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(Math.min(x0, x1), R.y, 30, R.h); }
    const stell = (k, [t, x, y, s]) => { const e = TEXTUREN[t]; if (s) { ell(k, 'rgba(0,0,0,.28)', x + e.b / 2 + 4, y + e.h - 2, e.b * .62, 9); ell(k, 'rgba(0,0,0,.35)', x + e.b / 2, y + e.h - 2, e.b * .5, 5); } setz(k, t, x, y); };
    D.dinge.forEach(d => stell(c, d));
    if (name === 'lobby') { ell(c, '#d8ad55', 330, 127, 6, 2); c.fillStyle = '#e8c877'; c.beginPath(); c.arc(330, 126, 5, Math.PI, 0); c.fill(); re(c, '#efe3c2', 352, 124, 18, 8); re(c, '#b3312c', 360, 124, 1, 8); }
    // Gebrauchsspuren und Korn gegen glatte Flächen
    for (let i = 0; i < 4200; i++) re(c, z() < .5 ? 'rgba(0,0,0,.13)' : 'rgba(255,235,190,.06)', R.x + z() * R.w, R.y + z() * R.h, 1 + z() * 2, 1);
    for (let i = 0; i < 9; i++) ell(c, 'rgba(20,6,8,.12)', R.x + z() * R.w, BODEN + 20 + z() * 200, 8 + z() * 22, 4 + z() * 9);
    D.vorne.forEach(d => stell(v, d));
    // vordere Wand als dunkle Kante mit Türöffnung
    re(v, '#0c090d', R.x - 12, UNTEN, R.w + 24, 14); re(v, '#4a3020', R.x - 12, UNTEN, R.w + 24, 2); re(v, '#1d1311', 350, UNTEN, 60, 14); re(v, '#7a5230', 347, UNTEN - 2, 3, 14); re(v, '#7a5230', 410, UNTEN - 2, 3, 14);
    // Schein um die Lampen, wird später addiert
    const schein = leinwand(BW, BH), sc = schein.getContext('2d', {willReadFrequently: true}); re(sc, '#000', 0, 0, BW, BH); sc.globalCompositeOperation = 'lighter';
    D.licht.forEach(([x, y, r, f, st]) => glanz(sc, x, y, r * .55, f, st * .13));
    return raeume[name] = {hinten, vorne, schein, D};
  }

  /* ---------- Figuren ---------- */
  const GLUT = '120,240,215';
  // h: Herzen (5 heil … 1 fast hinüber), n: Nerven, pose: steht | liegt | heult | starr, blut: Nasenbluten zeigen
  // o.lampe: Taschenlampe statt Staubsauger (Kinder-Stockwerke), o.mitte: x, ab dem er nach rechts umfällt
  function maleAzubi(c, p, t, h, n, pose, blut, o = {}) {
    const boden = pose === 'liegt' || pose === 'heult', laeuft = !boden && Math.hypot(p.vx, p.vy) > 14, takt = laeuft ? p.weg * .16 : 0, s = Math.sin(takt);
    const humpelt = h <= 2 && laeuft, hoch = laeuft ? Math.abs(s) * 1.6 + (humpelt && s > 0 ? 2.5 : 0) : Math.sin(t * 2.2) * .5, zittern = pose === 'starr' ? Math.sin(t * 70) * 1.1 : n < 40 && !boden ? Math.sin(t * 55) * .6 : 0;
    const blick = boden || pose === 'starr' ? Math.PI / 2 : p.blick, bx = Math.cos(blick), by = Math.sin(blick), hinten = by < -.6, r = bx >= 0 ? 1 : -1;
    const haut = n < 40 ? '#d9b9a2' : '#e2b08c', jacke = h > 2 ? '#a8242d' : '#e8e3d6', hose = h > 1 ? '#2b2431' : '#f2ede2', gold = h > 2 ? '#e0b04c' : '#d8d2c4';
    c.save(); c.translate(p.x + zittern, p.y - (boden ? 0 : hoch));
    const kippt = p.x >= (o.mitte || 380) ? 1 : -1;
    if (pose === 'liegt') { c.translate(0, -5); c.rotate(kippt * 1.45); c.translate(0, 16); }
    if (pose === 'heult') { c.translate(Math.sin(t * 5) * .8, 9); c.rotate(Math.sin(t * 5) * .05); }
    // Beine
    if (pose === 'heult') { c.fillStyle = hose; c.beginPath(); c.roundRect(-10, -19, 20, 9, 4); c.fill(); re(c, '#14100f', -10, -12, 7, 3); re(c, '#14100f', 3, -12, 7, 3); }
    else for (const k of [-1, 1]) { const f = k * s * 3.5; re(c, hose, k * 4 - 2.5, -11 + Math.max(0, f), 5, 9 - Math.max(0, f)); if (h <= 1) { re(c, haut, k * 4 - 2, -7, 4, 6); ell(c, '#c94f6a', k * 4, -10, 1, 1); } re(c, '#14100f', k * 4 - 3, -3 + Math.min(0, -f * .4), 6, 3); }
    const rucksack = () => { if (o.lampe) return; c.fillStyle = '#51606b'; c.beginPath(); c.roundRect(-9, -33, 18, 20, 4); c.fill(); re(c, '#8fa3ad', -7, -31, 4, 15); re(c, '#e0a33c', -9, -21, 18, 2); ell(c, p.saugt ? '#7dffc9' : '#b3312c', 5, -28, 1.8, 1.8); };
    const duese = () => {
      if (boden) return;
      if (o.lampe) {                                        // Arm mit Taschenlampe in Blickrichtung
        const hx = bx * 10, hy = -19 + by * 6, lx = bx * 17, ly = -19 + by * 10, zit = pose === 'starr' ? Math.sin(t * 60) * 1.2 : 0;
        linie(c, jacke, 3.6, [[-r * 6, -24], [hx, hy + zit]]); ell(c, haut, hx, hy + zit, 2.6, 2.6);
        linie(c, '#2b2b30', 4, [[hx, hy + zit], [lx, ly + zit]]); ell(c, '#fff4c8', lx, ly + zit, 2.4, 2.4); return;
      }
      const hx = bx * 13, hy = -18 + by * 8, dx = bx * 25, dy = -18 + by * 17, w = p.saugt ? Math.sin(t * 60) * .8 : 0;
      linie(c, '#1d2226', 3.5, [[-r * 8, -18], [r * 2, -11], [hx, hy + w]]); linie(c, '#aab6bd', 3, [[hx, hy + w], [dx, dy + w]]);
      linie(c, '#e0a33c', 4.5, [[dx - by * 5, dy + bx * 4 + w], [dx + by * 5, dy - bx * 4 + w]]); ell(c, haut, hx, hy, 2.8, 2.8);
    };
    if (hinten) duese(); else rucksack();
    // Rumpf
    c.fillStyle = jacke; c.beginPath(); c.roundRect(-8, -28, 16, 19, 4); c.fill();
    if (h > 2 && !hinten) { re(c, '#e0b04c', -3 + bx * 2, -26, 1.6, 13); re(c, '#e0b04c', 2 + bx * 2, -26, 1.6, 13); }
    if (h > 2) re(c, '#1c1416', -8, -12, 16, 2);
    re(c, gold, -9, -27, 4, 2); re(c, gold, 5, -27, 4, 2);
    if (h <= 2 && !hinten) { form(c, '#f6f1e4', [[-8, -26], [-5, -26], [8, -17], [5, -13], [-7, -17]]); linie(c, haut, 3, [[5, -16], [-1, -17]]); }   // Arm in der Schlinge
    if (h <= 2 && blut && !hinten) { ell(c, '#9c1c22', -4, -14, 2, 1.4); ell(c, '#9c1c22', -2, -12, 1, 1); }
    // Kopf
    const kx = bx * 2 + (pose === 'heult' ? Math.sin(t * 5) : 0), ky = -35 + by + (pose === 'heult' ? 5 : 0); ell(c, haut, kx, ky, 7, 7.5);
    const steil = pose === 'starr' ? 5 : 0; form(c, '#3b2a20', [[kx - 7, ky - 1], [kx - 6, ky - 7 - steil], [kx - 3, ky - 7], [kx, ky - 9 - steil * 1.3], [kx + 3, ky - 7], [kx + 6, ky - 7 - steil], [kx + 7, ky - 1], [kx + 5, ky - 4], [kx - 5, ky - 4]]);
    if (hinten) ell(c, '#3b2a20', kx, ky - 2, 7, 6);
    else {
      const ax = kx + bx * 2, auge = '#1b1413';
      if (pose === 'liegt') for (const k of [-2.8, 2.8]) { linie(c, auge, 1, [[ax + k - 1.4, ky - 1.4], [ax + k + 1.4, ky + 1.4]]); linie(c, auge, 1, [[ax + k + 1.4, ky - 1.4], [ax + k - 1.4, ky + 1.4]]); }
      else if (pose === 'heult') for (const k of [-2.8, 2.8]) linie(c, auge, 1.1, [[ax + k - 1.6, ky + .5], [ax + k, ky - .6], [ax + k + 1.6, ky + .5]]);
      else if (pose === 'starr') for (const k of [-2.8, 2.8]) { ell(c, '#fff', ax + k, ky - .5, 2.4, 3); ell(c, auge, ax + k, ky - .5, .8, .8); }
      else { for (const k of [-2.6, 2.6]) ell(c, auge, ax + k, ky, 1.1, n < 60 ? 1.7 : 1.1); if (n < 60) for (const k of [-1, 1]) linie(c, '#3b2a20', .9, [[ax + k * 1.4, ky - 3.6], [ax + k * 4.2, ky - 2.6]]); }
      if (h <= 3) { c.globalAlpha = .55; ell(c, '#5a3a78', ax + 2.8, ky + .6, 2.6, 2.4); c.globalAlpha = 1; ell(c, auge, ax + 2.8, ky + .2, 1, .6); }                  // blaues Auge
      if (pose === 'heult' || pose === 'starr') ell(c, '#5a2320', ax, ky + 4.2, 2, pose === 'starr' ? 2.6 : 1.7 + Math.sin(t * 9) * .6); else if (n < 60 || h <= 3) linie(c, '#8a4a40', 1, [[ax - 2, ky + 4.8], [ax, ky + 3.8], [ax + 2, ky + 4.8]]); else re(c, '#8a5a48', ax - 1.5, ky + 4, 3, 1);
      if (n < 60 && !boden) ell(c, '#9fd8ff', ax - 3.4, ky + 2 + (t * 7) % 5, .9, 1.3);                                                  // Träne
      if (h <= 4) { re(c, '#e9c9a0', kx - 6, ky - 3.4, 4.6, 2); re(c, '#c99f70', kx - 4.4, ky - 3.4, 1.4, 2); }                         // Pflaster
      if (h <= 3 && blut) { re(c, '#b3202a', ax - .2, ky + 2, 1.1, 2 + Math.sin(t * 1.3) * .8); }                                          // Nasenbluten
    }
    if (h <= 2) { re(c, '#f6f1e4', kx - 7, ky - 7.5, 14, 4); if (blut) ell(c, '#b3202a', kx + 3.5, ky - 5.6, 1.8, 1.3); linie(c, '#f6f1e4', 1.6, [[kx + 6, ky - 5], [kx + 10, ky - 2]]); }   // Verband
    if (h > 4) { const ab = steil ? -9 : 0; c.fillStyle = '#a8242d'; c.beginPath(); c.roundRect(kx - 6, ky - 14 + ab, 12, 8, 2); c.fill(); re(c, '#e0b04c', kx - 6, ky - 8 + ab, 12, 1.8); ell(c, '#e0b04c', kx, ky - 14 + ab, 1.6, 1.4); }
    if (hinten) rucksack(); else duese();
    if (pose === 'heult') for (const k of [-1, 1]) linie(c, jacke, 4, [[k * 8, -24], [k * 9, -16], [k * 2, -15]]);                    // umarmt seine Knie
    c.restore();
    if (pose === 'liegt') for (let i = 0; i < 3; i++) { const w = t * 5 + i * 2.1; c.fillStyle = '#ffd75e'; c.font = '9px sans-serif'; c.textAlign = 'center'; c.fillText('★', p.x + kippt * 20 + Math.cos(w) * 11, p.y - 18 + Math.sin(w) * 4); }
    return {x: p.x + bx * 27, y: p.y - 18 + by * 18 - hoch};     // Spitze der Düse
  }
  const STEINE = [[-12, -3, '#d8342c'], [4, -6, '#f2c230'], [-3, 4, '#2e6fd8'], [12, 3, '#3aa05a'], [-15, 6, '#f2c230'], [7, 9, '#d8342c'], [17, -4, '#e9e2d0']];
  function maleSteine(c, q, z) {
    STEINE.forEach(([dx, dy, f], i) => { const h = z ? z * (1 + i * .18) : 0, x = q.x + dx, y = q.y + dy * .7 - h; if (z) ell(c, 'rgba(0,0,0,.3)', x + 3, q.y + dy * .7 + 2, 4, 1.6); re(c, 'rgba(0,0,0,.35)', x - 3, y + 1, 9, 3); re(c, f, x - 4, y - 3, 8, 5); re(c, 'rgba(255,255,255,.35)', x - 4, y - 3, 8, 1); re(c, f, x - 3, y - 5, 2, 2); re(c, f, x + 1, y - 5, 2, 2); });
  }

  // laune: ruhig, luft (holt aus), schlag, pause, schlaf; zug = Düse, in die er gezogen wird
  function maleGeist(c, g, t, laune, zug, auf, alpha, bart) {
    const atem = Math.sin(t * 2) * 2, schlaff = laune === 'pause' ? .88 : laune === 'schlaf' ? .8 : 1, luft = laune === 'luft' ? 1 + auf * .16 : laune === 'schlag' ? .9 : 1;
    const hoehe = laune === 'schlaf' ? 4 : laune === 'pause' ? 8 : 14 + atem;
    c.save(); c.globalAlpha = alpha; c.translate(g.x, g.y - hoehe);
    if (zug) { const w = Math.atan2(zug.y - g.y + 30, zug.x - g.x); c.translate(Math.cos(w) * 5, Math.sin(w) * 3); c.rotate(Math.cos(w) * .13); c.translate(Math.sin(t * 50) * .9, 0); }
    c.scale(luft * (2 - schlaff), luft * schlaff);
    const B = 27, H = 66;
    const huelle = () => {
      c.beginPath(); c.moveTo(-B, 0);
      c.bezierCurveTo(-B - 3, -30, -B + 3, -H, 0, -H); c.bezierCurveTo(B - 3, -H, B + 3, -30, B, 0);
      for (let i = 0; i < 6; i++) { const x = B - (i + .5) * B / 3, e = B - (i + 1) * B / 3, u = Math.sin(t * 4 + i * 1.4) * 2.5; c.quadraticCurveTo(x, 10 + u + (i % 2) * 3, e, (i % 2 ? 0 : -3) + u * .3); }
      c.closePath();
    };
    const gr = c.createLinearGradient(-B, -H, B, 6); gr.addColorStop(0, '#d9eee6'); gr.addColorStop(.55, '#9fcdc5'); gr.addColorStop(1, '#4c8489');
    huelle(); c.fillStyle = gr; c.fill(); c.strokeStyle = 'rgba(30,70,80,.55)'; c.lineWidth = 1.2; c.stroke();
    // Falten, Wäschezeichen und Knopfleiste: Er ist ein Laken aus der Hotelwäscherei
    for (const [x, k] of [[-15, 4], [-5, -3], [8, 3], [18, -3]]) { c.strokeStyle = 'rgba(50,100,110,.28)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x * .7, -34); c.quadraticCurveTo(x + k, -16, x, 2 + Math.sin(t * 4 + x) * 2); c.stroke(); }
    c.fillStyle = 'rgba(150,40,50,.8)'; c.font = 'italic bold 8px Georgia,serif'; c.textAlign = 'center'; c.fillText('HOTEL', 12, -9);
    // Arme
    const arm = laune === 'luft' ? -16 * auf : laune === 'schlag' ? 12 : laune === 'pause' || laune === 'schlaf' ? 8 : Math.sin(t * 2.4) * 3;
    for (const k of [-1, 1]) { c.strokeStyle = '#d6efe6'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(k * 23, -30); c.quadraticCurveTo(k * 33, -28 + arm * .4, k * 37, -22 + arm); c.stroke(); }
    // Gesicht
    const y = -44, zu = laune === 'schlaf';
    if (laune === 'schlaf') { c.fillStyle = '#4a3a66'; c.beginPath(); c.roundRect(-17, y - 6, 34, 11, 5); c.fill(); linie(c, '#e8c877', 1, [[-11, y], [-6, y + 2]]); linie(c, '#e8c877', 1, [[6, y + 2], [11, y]]); }
    else {
      c.fillStyle = '#4a3a66'; c.beginPath(); c.roundRect(-16, y - 20, 32, 8, 4); c.fill();
      const gross = laune === 'luft' ? 1 + auf * .35 : 1;
      for (const k of [-1, 1]) {
        if (laune === 'pause') linie(c, '#15272e', 2, [[k * 9 - 4, y - 1], [k * 9, y + 1], [k * 9 + 4, y - 1]]);
        else { ell(c, '#15272e', k * 9, y, 4.6 * gross, 6 * gross); ell(c, '#b8fff0', k * 9 + klemme((g.blickX || 0), -1.5, 1.5), y + klemme((g.blickY || 0), -2, 2), 1.7, 2.2); linie(c, '#37606a', 2, [[k * 4, y - 6 + (laune === 'luft' ? 2 : 0)], [k * 14, y - 9]]); }
      }
    }
    if (laune === 'luft') ell(c, '#15272e', 0, y + 14, 3 + auf * 3, 3 + auf * 3);
    else if (laune === 'schlag') { ell(c, '#15272e', 0, y + 15, 10, 8); re(c, '#f4fff9', -6, y + 8, 4, 3); re(c, '#f4fff9', 2, y + 8, 4, 3); }
    else if (laune === 'pause') { ell(c, '#15272e', 0, y + 13, 6, 4 + Math.sin(t * 9)); ell(c, '#d9707c', 1, y + 18 + Math.sin(t * 9), 3.4, 4.5); ell(c, '#8fd8ff', 21, y - 8 + (t * 16) % 14, 1.8, 2.8); }
    else if (zu) ell(c, '#15272e', 0, y + 13, 3, 2 + Math.sin(t * 2) * 1.4);
    else linie(c, '#15272e', 2, [[-6, y + 14], [0, y + 12], [6, y + 14]]);
    if (bart) { c.strokeStyle = '#1b1413'; c.fillStyle = '#1b1413'; c.lineWidth = 1.6; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(0, y + 10); c.bezierCurveTo(k * 6, y + 7, k * 10, y + 17, k * 19, y + 8); c.bezierCurveTo(k * 15, y + 22, k * 5, y + 18, 0, y + 13); c.fill(); c.beginPath(); c.arc(k * 19, y + 6, 2.4, k > 0 ? .4 : 2.7, k > 0 ? 4.4 : 5.0, k < 0); c.stroke(); } }
    c.restore();
  }

  /* ---------- Filter (WebGL) ---------- */
  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D t,schimmer;uniform vec2 aus,quelle,mitte,fokus,halb;uniform float skala,zeit,ruhig,treffer,morgen,gut;
uniform vec4 w0,w1;uniform vec3 geist;
float zuf(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 hol(vec2 p){ // Punkte bleiben kantig, aber ohne Flimmern beim Zoomen
  vec2 f=fract(p-.5),b=floor(p-.5);float k=max(skala,1.);f=clamp((f-.5)*k+.5,0.,1.);
  return texture2D(t,(b+f+.5)/quelle).rgb;}
vec2 welle(vec2 p,vec4 w){vec2 d=p-w.xy;d.y/=.75;float l=length(d)+.001,x=(l-w.z)/9.;return -d/l*exp(-x*x)*w.w;}
void main(){
  vec2 o=vec2(gl_FragCoord.x,aus.y-gl_FragCoord.y);
  vec2 p=(o-fokus)/skala+mitte;
  p+=welle(p,w0)+welle(p,w1);
  vec2 d=(p-geist.xy)/vec2(44.,52.);float g=exp(-dot(d,d)*1.4)*geist.z;
  p.x+=sin(p.y*.32+zeit*3.2)*g;
  vec2 v=(o-fokus)/halb;float r2=dot(v,v);
  vec2 a=v*(.35+treffer*1.6+g*.5);
  vec3 c=vec3(hol(p+a).r,hol(p).g,hol(p-a).b);
  if(gut>.5)c+=max(texture2D(schimmer,p/quelle).rgb-.45,0.)*.75*vec3(1.1,1.,.85); // stark verkleinertes Bild = weicher Schein
  float l=dot(c,vec3(.3,.59,.11));
  c=mix(c,vec3(l),.12);
  c=mix(c*vec3(.80,.98,1.10)+vec3(.008,.016,.030),c*vec3(1.10,1.01,.86),smoothstep(.08,.55,l)); // Schatten petrol, Lichter bernstein
  c=mix(c,c*vec3(1.25,1.08,.9)+vec3(.10,.06,.03),morgen);
  c=clamp(c,0.,1.);c=c*c*(3.-2.*c)*.45+c*.62;
  c*=1.-smoothstep(.55,2.,r2)*.5;
  c=mix(c,vec3(l*1.1,l*.25,l*.2),treffer*.45);
  vec2 rand=min(p,quelle-p);c*=smoothstep(0.,26.,min(rand.x,rand.y));
  float n=zuf(floor(o/1.6)+mod(floor(zeit*14.),64.)*vec2(17.,31.));c+=(n-.5)*.045*(1.-ruhig)*(1.2-l);
  gl_FragColor=vec4(c,1.);}`;
  function filter(canvas, quelle, klein) {
    const gl = canvas.getContext('webgl', {alpha: false, antialias: false, depth: false, powerPreference: 'low-power'});
    if (!gl) return null;
    const bau = (art, text) => { const s = gl.createShader(art); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    let u, tex, verloren = false;
    function los() {
      const pr = gl.createProgram(); gl.attachShader(pr, bau(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, bau(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p');
      const ort = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(ort); gl.vertexAttribPointer(ort, 2, gl.FLOAT, false, 0, 0);
      tex = [0, 1].map(i => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); return x; });
      for (const i of [0, 1]) for (const [k, w] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) { gl.activeTexture(gl.TEXTURE0 + i); gl.texParameteri(gl.TEXTURE_2D, k, w); }
      gl.uniform1i(gl.getUniformLocation(pr, 't'), 0); gl.uniform1i(gl.getUniformLocation(pr, 'schimmer'), 1);
      u = {}; for (const n of ['aus', 'quelle', 'mitte', 'fokus', 'halb', 'skala', 'zeit', 'ruhig', 'treffer', 'morgen', 'gut', 'w0', 'w1', 'geist']) u[n] = gl.getUniformLocation(pr, n);
    }
    los();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); verloren = true; });
    canvas.addEventListener('webglcontextrestored', () => { los(); verloren = false; });
    return w => {
      if (verloren) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      [quelle, klein].forEach((q, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, q); });
      gl.uniform2f(u.aus, canvas.width, canvas.height); gl.uniform2f(u.quelle, BW, BH);
      for (const [n, x] of Object.entries(w)) typeof x === 'number' ? gl.uniform1f(u[n], x) : gl['uniform' + x.length + 'f'](u[n], ...x);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  }

  /* ---------- Bühne ---------- */
  function erzeugen(canvas) {
    const buehne = leinwand(BW, BH), c = buehne.getContext('2d', {alpha: false, willReadFrequently: true}), dunkel = leinwand(BW / 4, BH / 4), L = dunkel.getContext('2d', {willReadFrequently: true});   // im Arbeitsspeicher: geht jedes Bild an WebGL, das ist so deutlich schneller
    const klein = leinwand(95, 55), K = klein.getContext('2d', {alpha: false, willReadFrequently: true});
    let post = null;
    try { post = filter(canvas, buehne, klein); } catch (e) { console.warn('Nachtschicht ohne Filter:', e.message); }
    const c2 = post ? null : canvas.getContext('2d');
    const B = {ruhig: false, blut: true, frei: null, mitFilter: !!post};
    let flecken = [], iso = false, raum = 'lobby', zeit = 0, teile = [], worte = [], wellen = [], wackel = 0, ruck = 0, treffer = 0, schlagT = 0, blitz = 0, naechsterBlitz = 9, bart = 0, guete = 1, langsam = 0, gutAus = false;
    const kam = {x: 380, y: 222, s: 0, fx: 0, fy: 0};
    const staub = Array.from({length: 46}, () => ({x: R.x + Math.random() * R.w, y: R.y + 30 + Math.random() * 270, p: Math.random() * 9, v: .4 + Math.random()}));

    B.raum = n => { raum = n; };
    B.neuerKampf = () => { teile = []; flecken = []; worte = []; wellen = []; bart = 0; treffer = wackel = ruck = schlagT = 0; };
    B.ort = (x, y) => { const f = canvas.clientWidth / canvas.width; return {x: ((x - kam.x) * kam.s + kam.fx) * f, y: ((y - kam.y) * kam.s + kam.fy) * f}; };
    B.wort = (text, x, y, farbe = '#ffe3a0', gross = 1) => worte.push({text, x, y, farbe, gross, t: 0, dreh: (Math.random() - .5) * .25});
    const wirf = (n, f) => { for (let i = 0; i < n; i++) teile.push(Object.assign({t: 0, leben: .5 + Math.random() * .6, z: 0, vz: 0, g: 0, r: 1.5}, f(i, n))); };
    // wenige Tropfen, die als kleine Flecken im Teppich bleiben
    function blute(x, y, n) { if (!B.blut) return; wirf(n, () => ({x, y: y - 2, z: 22, vx: (Math.random() - .5) * 90, vy: (Math.random() - .5) * 50, vz: 40 + Math.random() * 40, g: 240, r: 1.5, farbe: '178,28,38', leben: .7, fleck: true})); }
    B.ereignis = (typ, d = {}) => {
      const M = NachtWelt.MITTE;
      if (typ === 'schlag') {
        schlagT = .3;
        if (d.typ === 'stomp') { wellen.push({x: M.x, y: M.y, r: 6, v: 330, bis: NachtWelt.NAH + 22, k: 9}); wackel = 5; ruck = 1; B.wort('WUMMS', M.x, M.y - 92, '#ffc46b', 1.5); wirf(40, i => { const w = i / 40 * TAU, r = NachtWelt.NAH * (.8 + Math.random() * .25); return {x: M.x + Math.cos(w) * r, y: M.y + Math.sin(w) * r * .75, vx: Math.cos(w) * 40, vy: Math.sin(w) * 28, vz: 40 + Math.random() * 50, g: 190, r: 2.6, farbe: '190,150,120'}; }); }
        if (d.typ === 'sweep') { wellen.push({x: M.x, y: M.y, r: 280, v: -520, bis: NachtWelt.NAH, k: 8}); wackel = 2.5; B.wort('WUUUSCH', M.x, M.y - 98, '#9ff5e2', 1.3); wirf(70, () => { const w = Math.random() * TAU, r = 100 + Math.random() * 130; return {x: M.x + Math.cos(w) * r, y: klemme(M.y + Math.sin(w) * r * .75, BODEN, UNTEN), vx: -Math.sin(w) * 230, vy: Math.cos(w) * 120, vz: 25, g: 40, r: 1.8, farbe: '170,235,220'}; }); }
        if (d.typ === 'throw') { const f = NachtWelt.feldRechteck(d.wert), x = f.x + f.w / 2, y = f.y + f.h / 2; wellen.push({x, y, r: 3, v: 260, bis: 70, k: 7}); wackel = 4; ruck = .7; if (d.treffer) B.wort('KLONK', x, y - 34, '#ffc46b', 1.3); wirf(22, () => ({x, y, vx: (Math.random() - .5) * 190, vy: (Math.random() - .5) * 110, vz: 70 + Math.random() * 70, g: 260, r: 3, farbe: ['232,227,214', '168,36,45', '91,134,160'][Math.floor(Math.random() * 3)], leben: 1.1})); if (!d.treffer) B.wort('RUMMS', x, y - 34, '#d8c9a8', .9); }
        if (d.typ === 'boo') { wellen.push({x: M.x, y: M.y - 30, r: 10, v: 620, bis: 320, k: 6}); wackel = 3; ruck = 1.8; B.wort('BUUUH!', M.x, M.y - 96, '#d9b8ff', 1.7); }
      }
      if (typ === 'treffer') {
        treffer = .8; wackel = 8; ruck = 1.6; const teil = {4: 'muetze', 2: 'jacke', 1: 'hose'}[d.herzen]; if (teil) wirf(1, () => ({x: d.x, y: d.y - 30, vx: 70, vy: -20, vz: 120, g: 230, leben: 1.5, ding: teil}));
        B.wort(['ÄCHZ', 'KNACKS', 'AUTSCH', 'AAAAH', 'AUA'][d.herzen] || 'AUA', d.x, d.y - 58, '#ff8d7d', 1.1); blute(d.x, d.y, 9);
      }
      if (typ === 'schreck') wirf(d.stark ? 10 : 4, () => ({x: d.x, y: d.y - 36, vx: (Math.random() - .5) * 90, vy: (Math.random() - .5) * 30, vz: 50 + Math.random() * 50, g: 170, r: 1.6, farbe: '170,220,255'}));
      if (typ === 'sturz') { wackel = 3; B.wort('HOPPLA', d.x, d.y - 46, '#ffe3a0', 1.1); blute(d.x, d.y, 4); wirf(10, () => ({x: d.x, y: d.y, vx: (Math.random() - .5) * 120, vy: (Math.random() - .5) * 60, vz: 60, g: 220, r: 2.4, farbe: '200,170,130'})); }
      const rauch = (x, y, n) => wirf(n, () => ({x: x + (Math.random() - .5) * 26, y: y - Math.random() * 40, vx: (Math.random() - .5) * 60, vy: -10, vz: 30 + Math.random() * 30, g: 0, r: 4 + Math.random() * 4, farbe: '200,195,210', leben: .6 + Math.random() * .4}));
      // Kinder-Stockwerke (kind.js)
      if (typ === 'teleport') { rauch(d.von.x, d.von.y, 16); rauch(d.nach.x, d.nach.y, 12); }
      if (typ === 'quietsch') B.wort('QUIIIETSCH', d.x, d.y - 52, '#e9e2d0', .85);
      if (typ === 'lachen') { B.wort(d.nah ? 'HIHIHIHI!' : 'hihihi', d.x, d.y - 56, '#bcd6ff', d.nah ? 1.2 : .85); if (d.nah) wackel = 2; }
      if (typ === 'kopf') { B.wort(d.treffer ? 'KNACK KNACK' : 'knack', d.x, d.y - 60, '#e8e4f0', d.treffer ? 1.1 : .7); if (d.treffer) { wackel = 3; ruck = 1; } }
      if (typ === 'gesehen') B.wort(d.flieht ? 'AAAH!' : '!', d.x + 12, d.y - 62, '#ffe3a0', 1.3);
      if (typ === 'verschwindet') B.wort('?!', d.x + 12, d.y - 62, '#ffe3a0', 1.4);
      if (typ === 'unmoeglich') { wellen.push({x: d.x, y: d.y - 24, r: 8, v: 520, bis: 260, k: 7}); wackel = 7; ruck = 2.2; treffer = .5; B.wort('UNMÖGLICH!', d.x, d.y - 72, '#d9b8ff', 1.6); }
      if (typ === 'kauert') B.wort('BIBBER', d.x, d.y - 50, '#bcd6ff', .9);
      if (typ === 'erwischt') { wackel = 4; B.wort('HAB DICH!', d.x, d.y - 64, '#ffc46b', 1.6); }
      if (typ === 'steine') B.wort('KLACKER', d.x, d.y - 40, '#f2c230', .8);
      if (typ === 'treffer' && d.typ === 'brick') B.wort('AUTSCH!', d.x, d.y - 76, '#f2c230', 1.2);
      if (typ === 'punkte') B.wort('+' + d.n, d.x + 34, d.y - 40, '#ffd75e', .75);
      if (typ === 'schlaf') B.wort('ZZZ', M.x + 34, M.y - 80, '#c9b8f0', 1);
      if (typ === 'ende' && d.wer === 'eingesaugt') { B.wort('SCHLÜRF', M.x, M.y - 92, '#9ff5e2', 1.7); }
    };

    function groesse(dt, rahmen) {                          // rahmen: sichtbarer Ausschnitt der Bühne {x, y, w, h}
      const r = guete * Math.min(1.5, window.devicePixelRatio || 1), w = Math.max(2, Math.round(canvas.clientWidth * r)), h = Math.max(2, Math.round(canvas.clientHeight * r));
      if (canvas.width !== w || canvas.height !== h) { kam.s *= w / canvas.width; kam.fx *= w / canvas.width; kam.fy *= h / canvas.height; canvas.width = w; canvas.height = h; }
      const f = B.frei || {x: 0, y: 0, w: canvas.clientWidth, h: canvas.clientHeight}, q = w / canvas.clientWidth;
      if (rahmen) { kam.x = rahmen.x + rahmen.w / 2; kam.y = rahmen.y + rahmen.h / 2; } else { kam.x = 380; kam.y = 222; }
      const s = Math.max(.2, Math.min(f.w * q / (rahmen ? rahmen.w : R.w + 22), f.h * q / (rahmen ? rahmen.h : R.h + 16))), fx = (f.x + f.w / 2) * q, fy = (f.y + f.h / 2) * q;
      const k = kam.s && kam.fx ? 1 - Math.exp(-dt * 7) : 1;
      kam.s += (s - kam.s) * k; kam.fx += (fx - kam.fx) * k; kam.fy += (fy - kam.fy) * k;
      return {halb: [f.w * q / 2, f.h * q / 2]};
    }

    function zonen(W, stark, nurLinien) {                   // Ansagen am Boden
      const a = W.aktion; if (!a || a.geschlagen || a.typ === 'rest' || a.typ === 'say') return;
      const M = W.g, N = NachtWelt.NAH, k = a.ansage, puls = .55 + .45 * Math.sin(k * k * 22);
      c.save(); c.beginPath(); c.rect(R.x, BODEN, R.w, UNTEN - BODEN); c.clip();
      const schraffur = farbe => { c.clip('evenodd'); c.globalAlpha = stark * (.25 + k * .4); c.strokeStyle = farbe; c.lineWidth = 5; c.beginPath(); for (let x = R.x - 240; x < RECHTS; x += 18) { c.moveTo(x + zeit * 14 % 18, UNTEN); c.lineTo(x + 240 + zeit * 14 % 18, BODEN); } c.stroke(); };
      if (a.typ === 'stomp') {
        if (!nurLinien) { c.globalAlpha = stark * (.22 + .2 * puls); ell(c, '#ff9a3c', M.x, M.y, N, N * .75); c.globalAlpha = stark * .5; ell(c, '#ff5a2c', M.x, M.y, N * k, N * .75 * k); }
        c.globalAlpha = stark; c.strokeStyle = '#ffd08a'; c.lineWidth = 2; c.beginPath(); c.ellipse(M.x, M.y, N, N * .75, 0, 0, TAU); c.stroke();
      } else if (a.typ === 'sweep') {
        c.globalAlpha = stark; c.strokeStyle = '#a8ffec'; c.lineWidth = 2; c.beginPath(); c.ellipse(M.x, M.y, N, N * .75, 0, 0, TAU); c.stroke();
        const r = 290 - (290 - N) * k; c.globalAlpha = stark * .7; c.lineWidth = 4; c.beginPath(); c.ellipse(M.x, M.y, r, r * .75, 0, 0, TAU); c.stroke();
        if (!nurLinien) { c.beginPath(); c.rect(R.x, BODEN, R.w, UNTEN - BODEN); c.ellipse(M.x, M.y, N, N * .75, 0, 0, TAU); c.globalAlpha = stark * (.16 + .16 * puls); c.fillStyle = '#2fd3b4'; c.fill('evenodd'); schraffur('#5ff0d2'); }
      } else {
        const f = NachtWelt.feldRechteck(a.wert); if (!nurLinien) { c.globalAlpha = stark * (.25 + .25 * puls); re(c, '#ff9a3c', f.x, f.y, f.w, f.h); } c.globalAlpha = stark; c.strokeStyle = '#ffd08a'; c.lineWidth = 2; c.strokeRect(f.x, f.y, f.w, f.h);
      }
      c.restore();
    }
    function felder(a) {                                    // Nummern 1–9 wie in den Teppich gewebt
      c.save(); c.globalAlpha = a; c.strokeStyle = '#ffe3a0'; c.lineWidth = 1; c.fillStyle = '#ffe3a0'; c.font = 'bold 20px Georgia,serif'; c.textAlign = 'center';
      for (let n = 1; n <= 9; n++) { const f = NachtWelt.feldRechteck(n); c.setLineDash([4, 5]); c.strokeRect(f.x, f.y, f.w, f.h); c.fillText(n, f.x + (n === 2 || n === 5 ? 18 : f.w / 2), f.y + f.h / 2 + 8); }
      c.restore();
    }
    function ding(q) {
      const y = q.y - q.z, d = q.t * 7;
      c.save(); c.translate(q.x, y); c.rotate(d); c.globalAlpha = klemme((q.leben - q.t) * 3, 0, 1);
      if (q.ding === 'muetze') { c.fillStyle = '#a8242d'; c.beginPath(); c.roundRect(-6, -4, 12, 8, 2); c.fill(); re(c, '#e0b04c', -6, 2, 12, 2); }
      else if (q.ding === 'jacke') { re(c, '#a8242d', -8, -8, 16, 16); re(c, '#a8242d', -13, -7, 26, 5); re(c, '#e0b04c', -1, -7, 2, 14); }
      else { re(c, '#2b2431', -6, -8, 12, 5); re(c, '#2b2431', -6, -8, 5, 17); re(c, '#2b2431', 1, -8, 5, 17); }
      c.restore();
    }

    // gemeinsam für beide Ansichten: Teilchen, Geräuschwörter, Filter
    function teilchen(dt, duese) {
      teile = teile.filter(q => (q.t += dt) < q.leben);
      teile.forEach(q => {
        if (q.zu && duese) { const k = q.t / q.leben; q.x += (duese.x - q.x) * k * .35; q.y += (duese.y - q.y) * k * .35; }
        else { q.x += (q.vx || 0) * dt; q.y += (q.vy || 0) * dt; q.vz -= q.g * dt; q.z = Math.max(0, q.z + q.vz * dt); if (q.z === 0 && q.vz < 0) { if (q.fleck && flecken.length < 60) { flecken.push([q.x, iso ? q.y : klemme(q.y, BODEN + 4, UNTEN - 2), 1 + Math.random() * 1.6]); q.leben = 0; } q.vz *= -.35; q.vx *= .6; q.vy *= .6; } }
        if (q.ding) ding(q); else ell(c, `rgba(${q.farbe},${klemme((1 - q.t / q.leben) * 1.3, 0, .9)})`, q.x, q.y - q.z, q.r, q.r);
      });
    }
    function woerter(dt) {
      worte = worte.filter(w => (w.t += dt) < 1.1);
      worte.forEach(w => { const k = Math.min(1, w.t * 9), gr = 20 * w.gross * (1.5 - .5 * k); c.save(); c.translate(iso ? klemme(w.x, 70, 690) : klemme(w.x, 180, 580), Math.max(iso ? 40 : 84, w.y) - w.t * 14); c.rotate(w.dreh); c.globalAlpha = klemme((1.1 - w.t) * 3, 0, 1); c.font = `900 ${gr}px Rockwell,"Roboto Slab","Arial Black",Georgia,serif`; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = Math.min(6, gr * .24); c.strokeStyle = '#150b12'; c.strokeText(w.text, 0, 0); c.fillStyle = w.farbe; c.fillText(w.text, 0, 0); c.restore(); });

    }
    function nachher(dt, halb, geist, morgen) {
      wellen = wellen.filter(w => { w.r += w.v * dt; w.t = (w.t || 0) + dt; return w.v > 0 ? w.r < w.bis + 40 : w.r > w.bis; });
      const vek = w => w ? [w.x, w.y, w.r, w.k * Math.min(1, w.t * 8 + .2) * (w.v > 0 ? klemme((w.bis + 40 - w.r) / 60, 0, 1) : 1) * (B.ruhig ? .5 : 1)] : [0, 0, 0, 0];
      const wx = B.ruhig ? 0 : Math.sin(zeit * 71) * wackel * .5, wy = B.ruhig ? 0 : Math.cos(zeit * 83) * wackel * .5, s = kam.s * (1 + (B.ruhig ? 0 : ruck * .022));
      if (post && !gutAus) K.drawImage(buehne, 0, 0, 95, 55);
      if (post) post({mitte: [kam.x + wx, kam.y + wy], fokus: [kam.fx, kam.fy], halb, skala: s, zeit: zeit % 200, ruhig: B.ruhig ? 1 : 0, treffer: B.ruhig ? treffer * .4 : treffer, morgen, gut: gutAus ? 0 : 1, w0: vek(wellen[wellen.length - 1]), w1: vek(wellen[wellen.length - 2]), geist});
      else { c2.fillStyle = '#07060b'; c2.fillRect(0, 0, canvas.width, canvas.height); c2.imageSmoothingEnabled = false; c2.drawImage(buehne, kam.fx - (kam.x + wx) * s, kam.fy - (kam.y + wy) * s, BW * s, BH * s); }
    }
    // Kinder-Stockwerk: kindbild.js malt Raum, Figuren und Licht, der Rest ist wie oben
    function zeigeKind(W, dt) {
      dt = Math.min(dt, .1); zeit += dt; iso = true;
      const {halb} = groesse(dt, W.K.rahmen), g = W.g, ende = W.ende;
      langsam = dt > .026 ? langsam + 1 : Math.max(0, langsam - 1); if (langsam > 50 && document.hasFocus()) { langsam = 0; if (!gutAus) gutAus = true; else if (guete > .5) guete -= .25; }
      wackel *= Math.exp(-dt * 8); ruck *= Math.exp(-dt * 7); treffer *= Math.exp(-dt * 4.5);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      const S = {c, L, W, zeit, dt, ruhig: B.ruhig, blut: B.blut, flecken, wirf};
      NachtKindBild.szene(S);
      teilchen(dt, null);
      c.globalCompositeOperation = 'multiply'; c.imageSmoothingEnabled = true; c.drawImage(dunkel, 0, 0, BW, BH);
      c.globalCompositeOperation = 'lighter'; NachtKindBild.leuchten(S); c.globalCompositeOperation = 'source-over';
      woerter(dt);
      const fort = ende && ende.gut ? klemme(W.endeT / 2.2, 0, 1) : 0;
      nachher(dt, halb, [g.x, g.y - 30, (B.ruhig ? .15 : .6) * Math.max(g.dreh, g.puff)], klemme((W.takt / KindWelt.NACHT_TAKTE - .85) * 2, 0, .3) + (ende && ende.wer === 'morgen' ? fort * .5 : 0));
    }

    B.zeige = (W, dt, o = {}) => {
      if (W.kind) return zeigeKind(W, dt);
      dt = Math.min(dt, .1); zeit += dt; iso = false;
      const {halb} = groesse(dt), {hinten, vorne, schein, D} = male(raum), p = W.p, g = W.g, ende = W.ende, eT = W.endeT;
      // langsame Rechner: erst den Schimmer weg, dann weniger Punkte
      langsam = dt > .026 ? langsam + 1 : Math.max(0, langsam - 1); if (langsam > 50 && document.hasFocus()) { langsam = 0; if (!gutAus) gutAus = true; else if (guete > .5) guete -= .25; }
      wackel *= Math.exp(-dt * 8); ruck *= Math.exp(-dt * 7); treffer *= Math.exp(-dt * 4.5); schlagT -= dt;
      if (!B.ruhig && (naechsterBlitz -= dt) < 0) { blitz = 1; naechsterBlitz = 14 + Math.random() * 16; } blitz *= Math.exp(-dt * 1.8);
      g.blickX = (p.x - g.x) / 60; g.blickY = (p.y - g.y - 10) / 40;
      const a = W.aktion, laune = W.schlaeft ? 'schlaf' : schlagT > 0 ? 'schlag' : a && a.typ === 'rest' ? 'pause' : a && !a.geschlagen && a.ansage < 1 ? 'luft' : 'ruhig';
      if (W.schlaeft) bart += dt;

      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.drawImage(hinten, 0, 0);
      // Standuhr und Bilder, die mitschauen
      if (D.uhr) { const m = W.t / NachtWelt.NACHT * 8 + 22, [x, y] = D.uhr; linie(c, '#1c0f08', 1.4, [[x, y], [x + Math.sin(m / 12 * TAU) * 4, y - Math.cos(m / 12 * TAU) * 4]]); linie(c, '#1c0f08', 1, [[x, y], [x + Math.sin(m * TAU) * 6.5, y - Math.cos(m * TAU) * 6.5]]); const s = Math.sin(zeit * 3.1) * 4; linie(c, '#d8ad55', 1, [[x, y + 18], [x + s, y + 38]]); ell(c, '#e8c877', x + s, y + 40, 3, 3); }
      D.augen.forEach(([x, y]) => { const w = Math.atan2(p.y - y, p.x - x - 20); for (const k of [-2.5, 2.5]) { re(c, '#f4ead2', x + 19 + k - .5, y + 12, 3, 2); re(c, '#1b1413', x + 19.4 + k + Math.cos(w), y + 12, 1.2, 2); } });
      if (o.felder) felder(1);
      flecken.forEach(([x, y, g0]) => ell(c, 'rgba(120,12,22,.85)', x, y, g0 * 1.5, g0));
      (W.koffer || []).forEach(k => { ell(c, 'rgba(0,0,0,.4)', k.x, k.y + 9, 17, 5); setz(c, 'koffer', k.x - 15, k.y - 13); });
      (W.steine || []).forEach(q => maleSteine(c, q, Math.max(0, .35 - (W.t - q.t)) / .35 * 70));
      zonen(W, .95);
      // Schatten
      // nach der Schicht geht der Azubi zur Tür hinaus, wenn er noch kann
      const geht = ende && ende.gut && eT > .9, raus = geht ? (eT - .9) * 75 : 0, P = geht ? Object.assign({}, p, {y: p.y + raus * .8, x: p.x + (380 - p.x) * Math.min(1, (eT - .9) * .8), vx: 0, vy: 90, weg: p.weg + raus, blick: Math.PI / 2}) : p;
      const weg = !geht && !ende && p.unten && p.unten.art === 'weg';
      const pose = geht ? 'steht' : ende && ende.wer === 'tot' ? 'liegt' : p.unten ? p.unten.art : 'steht';
      const drin = ende && ende.wer === 'eingesaugt' ? klemme(eT / .9, 0, 1) : 0, fort = ende && ende.gut ? klemme(eT / 2.2, 0, 1) : 0;
      ell(c, `rgba(0,0,0,${.4 * (1 - drin) * (1 - fort)})`, g.x, g.y + 5, 30 - drin * 26, 11 - drin * 9); if (P.y < UNTEN + 10 && !weg) { ell(c, 'rgba(0,0,0,.42)', P.x, P.y, 11, 4.5); ell(c, 'rgba(0,0,0,.2)', P.x + (P.x - 380) * .05, P.y + 4, 13, 6); }
      // Koffer im Flug
      const koffer = a && a.typ === 'throw' && !a.geschlagen ? (() => { const f = NachtWelt.feldRechteck(a.wert), k = a.ansage, x = g.x + (f.x + f.w / 2 - g.x) * k, y = g.y + (f.y + f.h / 2 - g.y) * k; ell(c, `rgba(0,0,0,${.15 + .3 * k})`, x, y, 8 + 10 * k, 4 + 4 * k); return {x, y, z: 50 * (1 - k) + Math.sin(k * Math.PI) * 78, k}; })() : null;
      // Figuren nach Tiefe
      let duese = null;
      const portier = () => { if (P.y > UNTEN + 46 || weg) return; c.save(); if (geht) { c.beginPath(); c.rect(0, 0, BW, UNTEN + 2); c.clip(); } duese = maleAzubi(c, P, zeit, p.herzen, p.nerven, pose, B.blut); c.restore();
        if (pose === 'heult' && Math.random() < dt * 26) { const k = Math.random() < .5 ? -1 : 1; wirf(1, () => ({x: P.x + k * 5, y: P.y, z: 22, vx: k * (25 + Math.random() * 25), vy: 8, vz: 45, g: 190, r: 1.4, farbe: '150,210,255', leben: .6})); } };
      const geist = () => {
        if (drin >= 1 || fort >= 1) return;
        const G = {x: g.x, y: g.y, blickX: g.blickX, blickY: g.blickY}; c.save();
        if (drin) { const z = {x: p.x + Math.cos(p.blick) * 27, y: p.y - 18 + Math.sin(p.blick) * 18}, k = drin * drin; c.translate(z.x * k + g.x * (1 - k), z.y * k + g.y * (1 - k)); c.rotate(k * 5); c.scale(1 - k * .95, 1 - k * .95); c.translate(-g.x, -g.y); }
        maleGeist(c, G, zeit, laune, g.gesaugt ? p : null, a ? a.ansage : 0, .95 * (1 - fort), bart > 1.1); c.restore();
      };
      if (P.y < g.y) { portier(); geist(); } else { geist(); portier(); }
      if (ende && ende.wer === 'tot' && eT > .5) { const k = klemme((eT - .5) / 1.6, 0, 1); c.save(); c.translate(p.x + Math.sin(zeit * 2) * 4, p.y - 8 - k * 46); c.scale(.42, .42); maleGeist(c, {x: 0, y: 0, blickX: 0, blickY: 0}, zeit, 'ruhig', null, 0, k * .9, false); c.fillStyle = '#a8242d'; c.beginPath(); c.roundRect(-13, -98, 26, 17, 4); c.fill(); re(c, '#e0b04c', -13, -85, 26, 4); c.restore(); }
      // Kind: erst schemenhaft am Feldrand, dann fährt es quer durchs Feld und ist wieder weg
      if (koffer) { c.save(); c.translate(koffer.x, koffer.y - koffer.z); c.rotate(koffer.k * 9); c.drawImage(T('koffer'), -15, -12, 30, 24); c.restore(); }
      // Teilchen
      if (g.gesaugt && duese) { wirf(2, () => ({x: g.x + (Math.random() - .5) * 40, y: g.y - 14 - Math.random() * 44, zu: 1, leben: .35, r: 2, farbe: GLUT})); }
      else if (p.saugt && duese && Math.random() < .3) wirf(1, () => ({x: duese.x + Math.cos(p.blick) * 24 + (Math.random() - .5) * 14, y: duese.y + Math.sin(p.blick) * 20, zu: 1, leben: .3, r: 1.2, farbe: '190,180,160'}));
      if (W.schlaeft && !ende && Math.random() < dt * 1.2) B.wort('Z', g.x + 24 + Math.random() * 12, g.y - 62, '#c9b8f0', .7);
      teilchen(dt, duese);
      c.drawImage(vorne, 0, 0);

      // Licht: dunkle Fläche, in die Lampen hineinleuchten, dann multiplizieren
      const hell = (ende && ende.wer === 'morgen' ? fort * .55 : 0) + blitz * .22, u = D.grund; L.globalCompositeOperation = 'source-over'; L.setTransform(.25, 0, 0, .25, 0, 0);
      re(L, `rgb(${u.map((v, i) => Math.min(255, v * (1 + hell * [2.2, 1.8, 1.2][i]))).join(',')})`, 0, 0, BW, BH); L.globalCompositeOperation = 'lighter';
      D.licht.forEach(([x, y, r, f, st, un], i) => { const fl = B.ruhig ? 1 : 1 - un * (1 + Math.sin(zeit * (5 + i) + i * 2) * Math.sin(zeit * 2.3 + i)); L.save(); L.translate(x, y); L.scale(1, .82); glanz(L, 0, 0, r, f, st * fl); L.restore(); });
      D.fenster.forEach(([x, y]) => { const s = .38 + blitz * .6; const gr = L.createLinearGradient(0, y, 0, y + 170); gr.addColorStop(0, `rgba(${KALT},${s})`); gr.addColorStop(1, `rgba(${KALT},0)`); form(L, gr, [[x - 22, y - 8], [x + 22, y - 8], [x + 76, y + 170], [x - 6, y + 170]]); glanz(L, x, y - 44, 60, KALT, .5 + blitz * .5); });
      glanz(L, g.x, g.y - 30, laune === 'luft' ? 110 + a.ansage * 50 : W.schlaeft ? 75 : 110, GLUT, (1 - drin) * (1 - fort) * (W.schlaeft ? .2 : .32));
      if (P.y < UNTEN + 10) { glanz(L, P.x, P.y - 20, 62, '255,214,160', .55); L.save(); L.translate(P.x + Math.cos(P.blick) * 20, P.y - 16 + Math.sin(P.blick) * 14); L.rotate(P.blick); const gr = L.createRadialGradient(0, 0, 4, 0, 0, 130); gr.addColorStop(0, 'rgba(255,236,190,.75)'); gr.addColorStop(1, 'rgba(255,236,190,0)'); L.fillStyle = gr; L.beginPath(); L.moveTo(0, 0); L.arc(0, 0, 130, -.42, .42); L.fill(); L.restore(); }
      wellen.forEach(w => glanz(L, w.x, w.y, 90, WARM, .35)); if (treffer > .05) glanz(L, p.x, p.y - 15, 90, '255,120,90', treffer * .7);
      L.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'multiply'; c.imageSmoothingEnabled = true; c.drawImage(dunkel, 0, 0, BW, BH);

      // Leuchten
      c.globalCompositeOperation = 'lighter'; zonen(W, .45, true);
      c.drawImage(schein, 0, 0);
      D.fenster.forEach(([x, y]) => { // Regen an der Scheibe
        const s = .25 + blitz * .5; c.save(); c.beginPath(); c.rect(x - 21, y - 78, 42, 53); c.clip(); c.strokeStyle = `rgba(190,215,245,${s})`; c.lineWidth = 1; c.beginPath(); for (let i = 0; i < 11; i++) { const rx = x - 24 + (i * 37 % 50), ry = y - 88 + ((B.ruhig ? i * 23 : zeit * 130 + i * 31) % 70); c.moveTo(rx, ry); c.lineTo(rx - 2, ry + 9); } c.stroke(); c.restore();
      });
      if (g.gesaugt && duese) { const gr = c.createLinearGradient(duese.x, duese.y, g.x, g.y - 30); gr.addColorStop(0, `rgba(${GLUT},.42)`); gr.addColorStop(1, `rgba(${GLUT},0)`); const w = Math.atan2(g.y - 30 - duese.y, g.x - duese.x), k = 26; form(c, gr, [[duese.x - Math.sin(w) * 4, duese.y + Math.cos(w) * 4], [g.x - Math.sin(w) * k, g.y - 30 + Math.cos(w) * k], [g.x + Math.sin(w) * k, g.y - 30 - Math.cos(w) * k], [duese.x + Math.sin(w) * 4, duese.y - Math.cos(w) * 4]]); }
      staub.forEach(s => { if (!B.ruhig) { s.x += Math.sin(zeit * .3 + s.p) * .12 * s.v; s.y -= .05 * s.v; if (s.y < R.y + 20) s.y = UNTEN - 10; } ell(c, `rgba(255,225,170,${.12 + .12 * Math.sin(zeit * s.v + s.p)})`, s.x, s.y, 1, 1); });
      c.globalCompositeOperation = 'source-over';

      woerter(dt);

      nachher(dt, halb, [g.x, g.y - 40, (B.ruhig ? .3 : .9) * (1 - drin) * (1 - fort)], klemme((W.t / NachtWelt.NACHT - .85) * 2, 0, .3) + (ende && ende.wer === 'morgen' ? fort * .5 : 0));
    };
    return B;
  }
  window.NachtBild = {erzeugen, TEXTUREN, RAEUME, hilfe: {BW, BH, TAU, leinwand, klemme, wuerfel, re, ell, form, linie, kasten, glanz, T, setz, flaeche, maleAzubi, maleSteine}};
})();
