/*
  kindbild.js – Nachtschicht, Kinder-Stockwerke: das Hotel von schräg oben (isometrisch)

  NachtKindBild.szene(S)     malt Boden, Wände, Türen, Tresen, Bausteine und Figuren auf S.c (Bühne 760 × 440) und füllt das
                             Licht S.L (Viertelgröße, wird danach multipliziert). S = {c, L, W, zeit, dt, ruhig, blut, flecken, wirf}
  NachtKindBild.leuchten(S)  danach addiert: Türnummern, Lampen, Augen
  Aufgerufen von bild.js (zeigeKind), das auch Teilchen, Geräuschwörter und den Filter beisteuert.

  Wände: Liegt vor einer Wand Boden und dahinter keiner, ist sie hoch (Tapete, Türen, Lampen). Alle anderen Wände sind
  aufgeschnitten (KURZ), damit man in die Flure schaut. Das Hintergrundbild wird je Karte einmal gemalt; Blöcke, die vor
  einer Figur stehen, werden nach der Figur noch einmal gemalt.
  Licht: Was der Azubi sieht (W.sicht), ist hell, so sieht man, wohin seine Taschenlampe reicht.
*/
(function () {
  'use strict';
  const {BW, BH, TAU, leinwand, klemme, wuerfel, re, ell, form, linie, glanz, T, flaeche, maleAzubi, maleSteine} = NachtBild.hilfe;
  const {TW, TH, WANDHOCH, SICHT} = KindWelt;
  const KURZ = 12, TRESEN = 19;
  const WARM = '255,176,92', LICHT = '255,232,186', KALT = '150,185,255';
  const bilder = {};

  const istBoden = (K, x, y) => K.feld(x, y) !== '#';
  const flaecheAuf = (c, name, x, y, b, h) => flaeche(c, name, x, y, b, h);

  /* ---------- Karte vorbereiten: Blöcke, Teppich, Lampen ---------- */
  function bereite(K) {
    if (bilder[K.name]) return bilder[K.name];
    const bloecke = [], lampen = [], tuerAn = {};
    // Tür: auf der sichtbaren Wand hinter dem Feld (oben: Südseite des Blocks darüber, links: Ostseite des Blocks daneben)
    K.nummern.forEach(n => { const t = K.tuer[n]; if (!istBoden(K, t.x, t.y - 1)) tuerAn[`${t.x},${t.y - 1},s`] = n; else if (!istBoden(K, t.x - 1, t.y)) tuerAn[`${t.x - 1},${t.y},o`] = n; });
    for (let y = -1; y <= K.h; y++) for (let x = -1; x <= K.b; x++) {
      if (istBoden(K, x, y)) continue;
      let nah = false; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (istBoden(K, x + dx, y + dy)) nah = true;
      const draussen = x < 0 || y < 0 || x >= K.b || y >= K.h;
      if (draussen && !nah) continue;
      const vorn = istBoden(K, x + 1, y) || istBoden(K, x, y + 1) || istBoden(K, x + 1, y + 1);
      const frei = ![[-1, 0], [0, -1], [-1, -1], [-2, -1], [-1, -2]].some(([dx, dy]) => istBoden(K, x + dx, y + dy));
      const hoch = vorn && frei && !(x >= K.b || y >= K.h) ? WANDHOCH : nah ? KURZ : KURZ - 4;
      const b = {x, y, hoch, nah, s: tuerAn[`${x},${y},s`], o: tuerAn[`${x},${y},o`], tiefe: x + y};
      // Lampen auf hohen Wänden, wo keine Tür ist, nicht zu dicht
      if (hoch === WANDHOCH && !b.s && !b.o && (x * 7 + y * 3) % 4 === 0) {
        if (istBoden(K, x, y + 1)) b.lampe = 's'; else if (istBoden(K, x + 1, y)) b.lampe = 'o';
        if (b.lampe) { const m = b.lampe === 's' ? K.iso(x + .5, y + 1) : K.iso(x + 1, y + .5); lampen.push({x: m.x, y: m.y - WANDHOCH + 16, r: 58}); }
      }
      bloecke.push(b);
    }
    K.tresen.forEach(t => bloecke.push({x: t.x, y: t.y, hoch: TRESEN, tresen: true, tiefe: t.x + t.y}));
    bloecke.sort((a, b) => a.tiefe - b.tiefe || a.x - b.x);
    const halle = (x, y) => [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([dx, dy]) => istBoden(K, x + dx, y + dy) && istBoden(K, x + dx + 1, y + dy) && istBoden(K, x + dx, y + dy + 1) && istBoden(K, x + dx + 1, y + dy + 1));
    const tresenMitte = K.tresen[Math.floor(K.tresen.length / 2)], tm = K.iso(tresenMitte.x + .5, tresenMitte.y + .5);
    lampen.push({x: tm.x + 8, y: tm.y - TRESEN - 14, r: 78, tisch: true});
    const B = {bloecke, lampen, halle, karte: leinwand(BW, BH), index: {}};
    bloecke.forEach(b => { B.index[`${b.x},${b.y}`] = b; });
    maleHintergrund(K, B);
    return bilder[K.name] = B;
  }

  /* ---------- Boden ---------- */
  function raute(c, K, x, y, f, rand = 0) {               // Bodenfeld (x, y) als Raute, rand: Abstand nach innen (0 … .5)
    const a = K.iso(x + rand, y + rand), b = K.iso(x + 1 - rand, y + rand), d = K.iso(x + 1 - rand, y + 1 - rand), e = K.iso(x + rand, y + 1 - rand);
    form(c, f, [[a.x, a.y], [b.x, b.y], [d.x, d.y], [e.x, e.y]]);
  }
  function teppich(c, K, x, y, halle, z) {
    if (halle) {                                           // Halle: dunkelrot mit Goldrauten
      raute(c, K, x, y, (x + y) % 2 ? '#5e1b26' : '#661f2a');
      raute(c, K, x, y, '#8a2c30', .2); raute(c, K, x, y, '#c08a3e', .32); raute(c, K, x, y, '#3c1420', .38);
      const m = K.iso(x + .5, y + .5); ell(c, '#c08a3e', m.x, m.y, 2.4, 1.3);
    } else {                                               // Flure: orange-braunes Muster, wie im Flur der anderen Stockwerke
      raute(c, K, x, y, '#a8431d');
      for (const [r, f] of [[.06, '#5d1a1c'], [.17, '#d9822b'], [.28, '#5d1a1c'], [.39, '#e7b45a']]) raute(c, K, x, y, f, r);
      const m = K.iso(x + .5, y + .5); linie(c, 'rgba(40,10,8,.55)', 1, [[m.x - TW / 2 + 2, m.y], [m.x, m.y - TH / 2 + 1], [m.x + TW / 2 - 2, m.y]]);
    }
    for (let i = 0; i < 9; i++) { const m = K.iso(x + z(), y + z()); re(c, z() < .5 ? 'rgba(0,0,0,.16)' : 'rgba(255,235,190,.07)', m.x, m.y, 1 + z() * 2, 1); }
  }
  function matte(c, K, t) {                                 // Fußmatte mit Zimmernummer vor jeder Tür
    raute(c, K, t.x, t.y, 'rgba(0,0,0,.35)', .16); raute(c, K, t.x, t.y, '#3f2a1c', .19); raute(c, K, t.x, t.y, '#6b4a2b', .25);
    const m = K.iso(t.x + .5, t.y + .5); c.fillStyle = '#e0b04c'; c.font = 'bold 9px Georgia,serif'; c.textAlign = 'center'; c.fillText(t.nr, m.x, m.y + 3);
  }

  /* ---------- Blöcke: Wände und Tresen ---------- */
  // Fläche einer Wandseite in eigenen Koordinaten: u 0 … TW/2 entlang der Wand, v 0 … hoch nach unten
  function seite(c, K, b, welche, f) {
    c.save();
    if (welche === 's') { const p = K.iso(b.x, b.y + 1); c.transform(1, .5, 0, 1, p.x, p.y - b.hoch); }
    else { const p = K.iso(b.x + 1, b.y + 1); c.transform(1, -.5, 0, 1, p.x, p.y - b.hoch); }
    c.beginPath(); c.rect(0, 0, TW / 2, b.hoch); c.clip(); f(); c.restore();
  }
  function maleBlock(c, K, b, zeit) {
    const h = b.hoch, o = [K.iso(b.x, b.y), K.iso(b.x + 1, b.y), K.iso(b.x + 1, b.y + 1), K.iso(b.x, b.y + 1)].map(p => [p.x, p.y - h]);
    if (b.tresen) {
      seite(c, K, b, 's', () => { re(c, '#4d2d1c', 0, 0, TW / 2, h); for (let u = 2; u < TW / 2; u += 8) re(c, '#3a2014', u, 6, 6, h - 9); re(c, '#c79f52', 0, 2, TW / 2, 1.4); });
      seite(c, K, b, 'o', () => { re(c, '#3e2416', 0, 0, TW / 2, h); re(c, '#c79f52', 0, 2, TW / 2, 1.4); });
      form(c, '#7b4c2e', o); form(c, 'rgba(255,220,160,.12)', [o[0], o[1], [(o[1][0] + o[2][0]) / 2, (o[1][1] + o[2][1]) / 2], [(o[0][0] + o[3][0]) / 2, (o[0][1] + o[3][1]) / 2]]);
      return;
    }
    if (h === WANDHOCH) {
      const tapete = wand => {
        flaecheAuf(c, 'tapete_flur', 0, 0, TW / 2, h - 9); re(c, '#2a170f', 0, h - 10, TW / 2, 10); re(c, '#6d4329', 0, h - 10, TW / 2, 1.5);
        const n = b[wand];
        if (n) {                                           // Tür mit Nummernschild
          c.drawImage(T('tuer'), 4, h - 40, 18, 40); re(c, '#e0b04c', 7, h - 46, 12, 5); c.fillStyle = '#2a170f'; c.font = 'bold 5px sans-serif'; c.textAlign = 'center'; c.fillText(n, 13, h - 42);
        } else if (b.lampe === wand) c.drawImage(T('wandlampe'), 8, 9, 10, 14);
        else if ((b.x * 5 + b.y * 11) % 7 === 0) c.drawImage(T('gemaelde'), 5, 12, 16, 14);
      };
      seite(c, K, b, 's', () => { tapete('s'); re(c, 'rgba(10,4,8,.32)', 0, 0, TW / 2, h); });
      seite(c, K, b, 'o', () => { tapete('o'); re(c, 'rgba(10,4,8,.12)', 0, 0, TW / 2, h); });
      form(c, '#2a170f', o); form(c, '#3d2618', [o[0], o[1], o[2], o[3]].map(([x, y], i) => [x + (i === 1 ? -3 : i === 3 ? 3 : 0), y + (i === 0 ? 1.5 : i === 2 ? -1.5 : 0)]));
      return;
    }
    // aufgeschnittene Wand oder Dach eines Zimmers
    seite(c, K, b, 's', () => { re(c, b.nah ? '#5a4128' : '#2b2018', 0, 0, TW / 2, h); re(c, 'rgba(0,0,0,.3)', 0, 0, TW / 2, h); });
    seite(c, K, b, 'o', () => { re(c, b.nah ? '#6b4d30' : '#33261c', 0, 0, TW / 2, h); });
    form(c, b.nah ? '#1c1310' : '#141010', o);
    if (b.nah) linie(c, 'rgba(224,176,76,.35)', 1, [o[3], o[2], o[1]]);
  }
  function maleHintergrund(K, B) {
    const c = B.karte.getContext('2d'), z = wuerfel(K.b * 31 + K.h);
    re(c, '#07060b', 0, 0, BW, BH);
    for (let y = 0; y < K.h; y++) for (let x = 0; x < K.b; x++) if (istBoden(K, x, y)) teppich(c, K, x, y, B.halle(x, y), z);
    // Schatten der hohen Wände auf dem Boden
    B.bloecke.forEach(b => { if (b.hoch !== WANDHOCH) return; if (istBoden(K, b.x, b.y + 1)) raute(c, K, b.x, b.y + 1, 'rgba(0,0,0,.28)', 0); if (istBoden(K, b.x + 1, b.y)) raute(c, K, b.x + 1, b.y, 'rgba(0,0,0,.2)', 0); });
    K.nummern.forEach(n => matte(c, K, K.tuer[n]));
    const s = K.iso(K.sitz.x + .5, K.sitz.y + .5); ell(c, 'rgba(0,0,0,.3)', s.x, s.y + 2, 12, 5);
    B.bloecke.forEach(b => maleBlock(c, K, b));
    // Tresen: Lampe, Klingel, Gästebuch
    const t = K.tresen, m = K.iso(t[1].x + .5, t[1].y + .5), l = K.iso(t[0].x + .5, t[0].y + .5), r = K.iso(t[2].x + .5, t[2].y + .5), oben = TRESEN;
    re(c, '#b98a3a', m.x + 7, m.y - oben - 12, 2, 12); ell(c, '#8a6527', m.x + 8, m.y - oben, 5, 2); form(c, '#f2d48c', [[m.x + 3, m.y - oben - 22], [m.x + 13, m.y - oben - 22], [m.x + 17, m.y - oben - 12], [m.x - 1, m.y - oben - 12]]);
    ell(c, '#d8ad55', l.x + 4, l.y - oben + 1, 5, 2); c.fillStyle = '#e8c877'; c.beginPath(); c.arc(l.x + 4, l.y - oben, 4, Math.PI, 0); c.fill();
    form(c, '#efe3c2', [[r.x - 8, r.y - oben], [r.x + 2, r.y - oben - 5], [r.x + 10, r.y - oben - 1], [r.x, r.y - oben + 4]]); linie(c, '#b3312c', 1, [[r.x - 3, r.y - oben + 2], [r.x + 6, r.y - oben - 3]]);
    // Korn
    for (let i = 0; i < 2600; i++) re(c, z() < .5 ? 'rgba(0,0,0,.1)' : 'rgba(255,235,190,.04)', z() * BW, z() * BH, 1 + z() * 2, 1);
  }

  /* ---------- Figuren ---------- */
  // Kind auf dem Dreirad: blaues Kleid, Pony, weiße Strümpfe. r: 1 schaut nach rechts, -1 nach links
  // o.dreh 1 … 0: Kopf dreht sich einmal ganz herum, o.lacht, o.quietscht: 1 … 0
  function maleKind(c, x, y, t, r, alpha, o = {}) {
    c.save(); c.globalAlpha = alpha; c.translate(x, y); c.scale(r * 1.25, 1.25);
    const tritt = o.quietscht ? t * 22 : 0, w = Math.sin(tritt) * 2, hops = o.quietscht ? Math.abs(Math.sin(t * 30)) * 1.2 : 0;
    ell(c, 'rgba(0,0,0,.38)', 0, 1, 16, 4);
    c.translate(0, -hops);
    ell(c, '#16110f', 10, -8, 8, 8); ell(c, '#9a9a9a', 10, -8, 2, 2); linie(c, '#6d6d6d', 1, [[10 + Math.cos(tritt) * 7, -8 + Math.sin(tritt) * 7], [10 - Math.cos(tritt) * 7, -8 - Math.sin(tritt) * 7]]);
    ell(c, '#16110f', -10, -4, 4.5, 4.5); linie(c, '#b3312c', 3.5, [[-11, -6], [8, -10]]); linie(c, '#b3312c', 3, [[9, -9], [7, -22]]); linie(c, '#d9d9d9', 2.4, [[3, -23], [10, -23]]);
    re(c, '#2b1d16', -6, -14, 9, 3);
    linie(c, '#f4f0e8', 2.6, [[-1, -17], [6 + w, -11], [10 + Math.cos(tritt) * 3, -8 + Math.sin(tritt) * 3]]);
    form(c, '#8fb3e0', [[-6, -15], [5, -15], [3, -31], [-4, -31]]); re(c, '#f4f0e8', -3, -31, 6, 2.4);
    linie(c, '#e8c9b0', 2.2, [[1, -28], [7, -24], [8, -23]]);
    // Kopf: dreht sich um die senkrechte Achse; von hinten sieht man nur Haare
    const phase = o.dreh ? (1 - o.dreh) * TAU : 0, k = Math.cos(phase), vorn = k > -.05, sx = Math.max(.12, Math.abs(k)), seit = Math.sin(phase) * 3;
    c.save(); c.translate(seit, 0);
    if (vorn) {
      c.save(); c.scale(sx, 1); ell(c, '#efd6c0', 0, -37, 6, 6.4); c.restore();
      form(c, '#7a4b25', [[-6.5, -36], [-6, -42], [0, -44.5], [6, -42], [6.5, -36], [5, -39], [-5, -39]].map(([a, b]) => [a * sx, b]));
      re(c, '#7a4b25', -6.5 * sx, -38, 2 * sx, 7);
      const gruselig = o.dreh || o.lacht, ax = (q) => q * sx;
      if (gruselig) { ell(c, '#120a0c', ax(2.2), -36.4, 1.3 * sx + .2, 1.6); ell(c, '#120a0c', ax(5), -36.4, 1.3 * sx + .2, 1.6); ell(c, '#e8f4ff', ax(2.4), -36.6, .4, .4); ell(c, '#e8f4ff', ax(5.2), -36.6, .4, .4); }
      else { ell(c, '#2a1a14', ax(2.4), -36.5, .8, 1); ell(c, '#2a1a14', ax(4.8), -36.5, .8, 1); }
      if (o.lacht) ell(c, '#3a0f14', ax(3.6), -33, 1.8 * sx + .3, 1.6 + Math.abs(Math.sin(t * 28)) * .8);
      else linie(c, '#9a4a48', .8, [[ax(2.6), -33.4], [ax(4.6), -33.4]]);
    } else {
      c.save(); c.scale(sx, 1); ell(c, '#7a4b25', 0, -37.5, 6.6, 7); ell(c, '#6a3f1e', 0, -35, 5, 4); c.restore();
      linie(c, '#5a3418', .8, [[0, -44], [0, -31]]);
    }
    c.restore();
    c.restore();
  }
  // Stuhl an der Rezeption (Lehne), von hinten gesehen
  function stuhl(c, x, y, besetzt) {
    if (!besetzt) { ell(c, '#1a1210', x, y - 9, 9, 3.6); re(c, '#3c2a22', x - 1, y - 9, 2, 8); }
    c.fillStyle = '#2b4a45'; c.beginPath(); c.roundRect(x - 9, y - (besetzt ? 20 : 26), 18, besetzt ? 14 : 15, 4); c.fill();
    re(c, '#3c655e', x - 7, y - (besetzt ? 19 : 25), 14, 2);
  }

  /* ---------- Bild ---------- */
  function szene(S) {
    const {c, L, W, zeit, dt} = S, K = W.K, B = bereite(K), p = W.p, g = W.g, ende = W.ende;
    c.drawImage(B.karte, 0, 0);
    S.flecken.forEach(([x, y, r]) => ell(c, 'rgba(120,12,22,.85)', x, y, r * 1.5, r));
    // was gezeichnet wird, nach Tiefe sortiert: Bausteine, Azubi, Kind
    const dinge = [];
    W.steine.forEach(q => { const m = K.iso(q.x + .5, q.y + .5); dinge.push({y: m.y - 1, felder: [q], mal: () => maleSteine(c, m, Math.max(0, .3 - (W.t - q.t)) / .3 * 50)}); });
    const sitzt = !ende && p.regel === 'sitzt' && p.fx === K.sitz.x && p.fy === K.sitz.y && !p.unten;
    const pose = ende && ende.wer === 'tot' ? 'liegt' : p.unten ? {liegt: 'liegt', heult: 'heult', starr: 'starr', kauert: 'heult'}[p.unten.art] : 'steht';
    const sp = K.iso(K.sitz.x + .5, K.sitz.y + .5);
    if (!(sitzt)) dinge.push({y: sp.y - .5, felder: [K.sitz], mal: () => stuhl(c, sp.x, sp.y, false)});
    dinge.push({y: p.y, felder: [p.von, {x: p.fx, y: p.fy}], mal: () => {
      const P = {x: p.x, y: p.y + (sitzt ? 3 : 0), vx: p.vx, vy: p.vy, weg: p.weg, blick: sitzt ? -1.2 : p.blick, saugt: false};
      c.save(); c.translate(P.x, P.y); c.scale(.92, .92); c.translate(-P.x, -P.y);
      maleAzubi(c, P, zeit, p.herzen, p.nerven, pose, S.blut, {lampe: true, mitte: K.iso(K.b / 2, K.h / 2).x}); c.restore();
      if (sitzt) stuhl(c, sp.x, sp.y + 3, true);
      if (pose === 'heult' && !S.ruhig && Math.random() < dt * 20) { const k = Math.random() < .5 ? -1 : 1; S.wirf(1, () => ({x: p.x + k * 5, y: p.y, z: 20, vx: k * (22 + Math.random() * 20), vy: 6, vz: 40, g: 190, r: 1.3, farbe: '150,210,255', leben: .55})); }
    }});
    const erwischt = ende && ende.wer === 'erwischt';
    if (!(ende && ende.gut && W.endeT > 1.6)) dinge.push({y: g.y + .5, felder: [{x: g.fx, y: g.fy}], mal: () => {
      const blick = K.iso(K.b / 2, K.h / 2).x < g.x ? -1 : 1, alpha = erwischt ? klemme(1 - W.endeT, .25, 1) : ende && ende.gut ? klemme(1 - (W.endeT - .6), 0, 1) : 1 - g.puff * .85;
      maleKind(c, g.x, g.y - (g.puff ? (1 - g.puff) * 0 : 0), zeit, blick, alpha, {dreh: g.dreh, lacht: g.lacht, quietscht: g.quietscht});
    }});
    dinge.sort((a, b) => a.y - b.y);
    dinge.forEach(d => {
      d.mal();
      // Blöcke, die vor der Figur stehen, noch einmal darüber malen
      const vor = new Set();
      d.felder.forEach(f => [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]].forEach(([dx, dy]) => { const b = B.index[`${f.x + dx},${f.y + dy}`]; if (b && K.iso(b.x + .5, b.y + .5).y > d.y + 2) vor.add(b); }));
      [...vor].sort((a, b) => a.tiefe - b.tiefe).forEach(b => maleBlock(c, K, b));
    });

    // Licht: dunkle Grundfarbe, Lampen, und hell, was er gerade sieht
    const morgen = klemme((W.takt / KindWelt.NACHT_TAKTE - .85) * 4, 0, 1) * .5 + (ende && ende.wer === 'morgen' ? klemme(W.endeT / 2, 0, 1) * .4 : 0);
    L.globalCompositeOperation = 'source-over'; L.setTransform(.25, 0, 0, .25, 0, 0);
    re(L, `rgb(${[74, 68, 108].map((v, i) => Math.round(Math.min(255, v * (1 + morgen * [2.2, 1.8, 1.2][i])))).join(',')})`, 0, 0, BW, BH);
    L.globalCompositeOperation = 'lighter';
    B.lampen.forEach((l, i) => { const fl = S.ruhig ? 1 : 1 - .05 * (1 + Math.sin(zeit * (5 + i) + i * 2) * Math.sin(zeit * 2.3 + i)); glanz(L, l.x, l.y + (l.tisch ? 0 : 18), l.r, WARM, (l.tisch ? .9 : .7) * fl); });
    const lampe = !(p.unten && p.unten.art !== 'starr' && p.unten.art !== 'kauert') && !(ende && ende.wer === 'tot');
    if (lampe) {
      const zit = p.unten ? .75 + .25 * Math.sin(zeit * 37) : 1;
      W.sicht.forEach(f => {
        const d = Math.hypot(f.x - p.fx, f.y - p.fy), st = .85 * (1 - d / (SICHT + 3)) * zit;
        raute(L, K, f.x, f.y, `rgba(${LICHT},${st})`, -.04);
        const m = K.iso(f.x + .5, f.y + .5); re(L, `rgba(${LICHT},${st * .4})`, m.x - TW / 4, m.y - WANDHOCH, TW / 2, WANDHOCH - 4);
      });
    }
    glanz(L, p.x, p.y - 22, 48, '255,214,160', .5);
    glanz(L, g.x, g.y - 20, 38 + g.lacht * 30, KALT, .3 + g.lacht * .3 + g.dreh * .3);
    L.setTransform(1, 0, 0, 1, 0, 0);
  }
  function leuchten(S) {
    const {c, W, zeit} = S, K = W.K, B = bereite(K), g = W.g, p = W.p;
    // Was er sieht, schimmert warm: So erkennt man, wohin er gerade schaut
    if (!(W.ende && W.ende.wer === 'tot')) W.sicht.forEach(f => { const d = Math.hypot(f.x - p.fx, f.y - p.fy); raute(c, K, f.x, f.y, `rgba(255,214,140,${(.11 * (1 - d / (SICHT + 3))).toFixed(3)})`, .03); });
    B.lampen.forEach(l => { if (!l.tisch) glanz(c, l.x, l.y, 9, WARM, .55); else glanz(c, l.x, l.y + 6, 12, WARM, .5); });
    c.font = 'bold 9px Georgia,serif'; c.textAlign = 'center';
    K.nummern.forEach(n => { const t = K.tuer[n], m = K.iso(t.x + .5, t.y + .5), hier = g.fx === t.x && g.fy === t.y; c.fillStyle = `rgba(255,220,140,${hier ? .2 : .42})`; c.fillText(n, m.x, m.y + 3); });
    if (g.lacht || g.dreh) { const st = Math.max(g.lacht, g.dreh); glanz(c, g.x + 4, g.y - 46, 7, '190,220,255', st * .6); }
    if (!S.ruhig) glanz(c, g.x, g.y - 30, 16, KALT, .06 + .04 * Math.sin(zeit * 3));
  }

  window.NachtKindBild = {szene, leuchten, maleKind};
})();
