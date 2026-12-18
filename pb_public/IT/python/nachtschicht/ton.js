/*
  ton.js – Nachtschicht: Geräusche aus Web Audio, ohne Dateien. Standard aus, die Geräuschwörter im Bild tragen alles allein.
  NachtTon.an(true|false)      ein/aus (Einschalten braucht einen Klick)
  NachtTon.spiele(name)        wumms, wusch, klonk, treffer, fast, gong, schlaf, schluerf, ping, boo, heul, sturz, klingel, puff, klacker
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
  function luft(von, bis, dauer, laut) { const t = A.currentTime, q = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); q.buffer = rausch; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(von, t); f.frequency.exponentialRampToValueAtTime(bis, t + dauer); g.gain.setValueAtTime(laut, t); g.gain.exponentialRampToValueAtTime(.0001, t + dauer); q.connect(f).connect(g).connect(raus); q.start(t); q.stop(t + dauer); }
  const GERAEUSCH = {
    wumms() { ton('sine', 130, 34, .5, .5); luft(300, 80, .3, .3); }, wusch() { luft(300, 2600, .45, .35); }, klonk() { ton('square', 320, 90, .12, .18); ton('sine', 160, 50, .25, .35); luft(1800, 400, .2, .2); },
    klingel() { [0, .16].forEach(w => { ton('sine', 2350, 2300, .25, .09, w); ton('sine', 3100, 3050, .2, .05, w); }); }, puff() { luft(1200, 300, .35, .3); }, klacker() { [0, .05, .11, .16].forEach(w => ton('square', 900 + w * 900, 700, .04, .06, w)); },
    boo() { ton('sawtooth', 90, 340, .7, .16); ton('sawtooth', 95, 355, .7, .12); luft(500, 1400, .6, .2); }, heul() { [0, .35, .7].forEach(w => ton('triangle', 620, 380, .3, .12, w)); }, sturz() { ton('square', 200, 60, .15, .15); luft(900, 200, .2, .25); },
    treffer() { ton('sawtooth', 520, 130, .35, .14); }, fast() { [392, 494, 587, 784].forEach((f, i) => ton('triangle', f, f * 1.005, .5, .16, i * .09)); }, gong() { ton('sine', 220, 218, 1.6, .2); ton('sine', 331, 329, 1.2, .08); },
    schlaf() { ton('sine', 300, 120, .9, .12); }, schluerf() { luft(250, 3200, .8, .4); ton('sine', 160, 900, .75, .1); ton('sine', 120, 60, .25, .3, .95); }, ping() { ton('sine', 1320, 1300, .5, .12); }
  };
  window.NachtTon = {
    an(x) { aktiv = x; if (x && !A) los(); if (A) { if (x) A.resume(); raus.gain.setTargetAtTime(x ? .8 : 0, A.currentTime, .1); } },
    spiele(n) { if (aktiv && A && GERAEUSCH[n]) GERAEUSCH[n](); },
    sauger(s) { if (A) { saug.g.gain.setTargetAtTime(aktiv ? s * .22 : 0, A.currentTime, .05); saug.f.frequency.setTargetAtTime(500 + s * 700, A.currentTime, .1); } }
  };
})();
