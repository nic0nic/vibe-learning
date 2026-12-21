/*
  ton.js – Nachtschicht: Geräusche aus Web Audio, ohne Dateien. Standard aus, die Geräuschwörter im Bild tragen alles allein.
  NachtTon.an(true|false)      ein/aus (Einschalten braucht einen Klick)
  NachtTon.spiele(name)        wumms, wusch, klonk, treffer, fast, gong, schlaf, schluerf, ping, boo, heul, sturz, klingel, puff, klacker
                               Kinder-Stockwerke: quietsch (Dreirad), lachen (Kinderlachen mit Echo), knack (Kopf dreht sich),
                               stich (unmöglich gesehen), erwischt, spieluhr (Schichtbeginn)
  NachtTon.sauger(staerke)     Dauergeräusch: 0 aus, 0.5 läuft leer, 1 zieht
*/
(function () {
  'use strict';
  let A = null, raus, rausch, saug, aktiv = false;
  function los() {
    A = new (window.AudioContext || window.webkitAudioContext)();
    raus = A.createGain(); raus.gain.value = 0; raus.connect(A.destination);
    rausch = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const d = rausch.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const dauer = (typ, freq, laut) => { const q = A.createBufferSource(); q.buffer = rausch; q.loop = true; const f = A.createBiquadFilter(); f.type = typ; f.frequency.value = freq; const g = A.createGain(); g.gain.value = laut; q.connect(f).connect(g).connect(raus); q.start(); return {f, g}; };
    dauer('lowpass', 420, .05);                                  // Regen
    saug = dauer('bandpass', 700, 0);
    for (const [fr, l] of [[55, .035], [58.3, .025]]) { const o = A.createOscillator(), g = A.createGain(); o.frequency.value = fr; g.gain.value = l; o.connect(g).connect(raus); o.start(); }   // Brummen im Haus
  }
  function ton(form, von, bis, dauer, laut, warte = 0) { const t = A.currentTime + warte, o = A.createOscillator(), g = A.createGain(); o.type = form; o.frequency.setValueAtTime(von, t); o.frequency.exponentialRampToValueAtTime(bis, t + dauer); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(laut, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dauer); o.connect(g).connect(raus); o.start(t); o.stop(t + dauer + .05); }
  function luft(von, bis, dauer, laut, warte = 0) { const t = A.currentTime + warte, q = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); q.buffer = rausch; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(von, t); f.frequency.exponentialRampToValueAtTime(bis, t + dauer); g.gain.setValueAtTime(laut, t); g.gain.exponentialRampToValueAtTime(.0001, t + dauer); q.connect(f).connect(g).connect(raus); q.start(t); q.stop(t + dauer); }
  // Kinderlachen: kurze Silben mit Zittern, dazu ein leiseres Echo, das nachkommt
  function kichern(laut, warte) {
    for (let i = 0; i < 5; i++) {
      const w = warte + i * .12 + (i % 2) * .015, t = A.currentTime + w, o = A.createOscillator(), v = A.createOscillator(), vg = A.createGain(), g = A.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(1180 - i * 45, t); o.frequency.exponentialRampToValueAtTime(900 - i * 50, t + .09);
      v.frequency.value = 23; vg.gain.value = 28; v.connect(vg).connect(o.frequency);
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(laut, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + .1);
      o.connect(g).connect(raus); o.start(t); v.start(t); o.stop(t + .12); v.stop(t + .12);
      ton('sine', 2350 - i * 90, 2000 - i * 90, .08, laut * .3, w);
      luft(3200, 2400, .05, laut * .5, w);
    }
  }
  const GERAEUSCH = {
    wumms() { ton('sine', 130, 34, .5, .5); luft(300, 80, .3, .3); }, wusch() { luft(300, 2600, .45, .35); }, klonk() { ton('square', 320, 90, .12, .18); ton('sine', 160, 50, .25, .35); luft(1800, 400, .2, .2); },
    klingel() { [0, .16].forEach(w => { ton('sine', 2350, 2300, .25, .09, w); ton('sine', 3100, 3050, .2, .05, w); }); }, puff() { luft(1200, 300, .35, .3); }, klacker() { [0, .05, .11, .16].forEach(w => ton('square', 900 + w * 900, 700, .04, .06, w)); },
    boo() { ton('sawtooth', 90, 340, .7, .16); ton('sawtooth', 95, 355, .7, .12); luft(500, 1400, .6, .2); }, heul() { [0, .35, .7].forEach(w => ton('triangle', 620, 380, .3, .12, w)); }, sturz() { ton('square', 200, 60, .15, .15); luft(900, 200, .2, .25); },
    treffer() { ton('sawtooth', 520, 130, .35, .14); }, fast() { [392, 494, 587, 784].forEach((f, i) => ton('triangle', f, f * 1.005, .5, .16, i * .09)); }, gong() { ton('sine', 220, 218, 1.6, .2); ton('sine', 331, 329, 1.2, .08); },
    schlaf() { ton('sine', 300, 120, .9, .12); },
    quietsch() { ton('sine', 1850, 2650, .09, .07); ton('sine', 2600, 1750, .13, .06, .11); ton('sawtooth', 820, 1240, .16, .025, .04); ton('sine', 1900, 2500, .07, .04, .3); },
    lachen() { kichern(.1, 0); kichern(.035, .42); kichern(.015, .84); },
    knack() { [0, .09, .2, .27, .4, .52].forEach((w, i) => { luft(3400 - i * 200, 2200, .035, .32, w); ton('square', 260 - i * 20, 120, .03, .05, w); }); ton('sawtooth', 70, 55, .75, .05); ton('sine', 140, 95, .7, .05); },
    stich() { [[220, .06], [233, .05], [311, .05], [466, .04], [698, .025]].forEach(([f, l]) => { const t = A.currentTime, o = A.createOscillator(), g = A.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * .985, t + 1.4); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(l, t + .06); g.gain.exponentialRampToValueAtTime(.0001, t + 1.5); o.connect(g).connect(raus); o.start(t); o.stop(t + 1.6); }); ton('sine', 1760, 1580, 1.1, .05); luft(5000, 900, .5, .12); },
    erwischt() { ton('square', 660, 655, .12, .06); ton('square', 440, 436, .3, .07, .15); },
    spieluhr() { [[0, 988], [.28, 1175], [.56, 932], [.84, 988], [1.12, 784], [1.54, 740]].forEach(([w, f]) => { ton('sine', f, f * .997, .7, .09, w); ton('sine', f * 2.01, f * 2, .35, .025, w); ton('triangle', f * 3.02, f * 3, .12, .012, w); }); }, schluerf() { luft(250, 3200, .8, .4); ton('sine', 160, 900, .75, .1); ton('sine', 120, 60, .25, .3, .95); }, ping() { ton('sine', 1320, 1300, .5, .12); }
  };
  window.NachtTon = {
    an(x) { aktiv = x; if (x && !A) los(); if (A) { if (x) A.resume(); raus.gain.setTargetAtTime(x ? .8 : 0, A.currentTime, .1); } },
    spiele(n) { if (aktiv && A && GERAEUSCH[n]) GERAEUSCH[n](); },
    sauger(s) { if (A) { saug.g.gain.setTargetAtTime(aktiv ? s * .22 : 0, A.currentTime, .05); saug.f.frequency.setTargetAtTime(500 + s * 700, A.currentTime, .1); } }
  };
})();
