/*
  welt.js – Nachtschicht: Spielregeln (ohne Bild, ohne Python, ohne DOM)

  Ein Kampf dauert höchstens NACHT Sekunden (22:00 bis 6:00 Uhr). In der Mitte schwebt der Geist, sein Verhalten
  kommt aus dem Programm. Der Portier wird mit Tasten gesteuert (art 'mensch') oder hat genau eine Masche:
    azubi  geht nah ran, nach einem Treffer macht er das Gegenteil (nah → fern → nah)
    nah    klebt am Geist        fern   hält immer Abstand
  Alle drei saugen, sobald der Geist sich ausruht oder schläft, und weichen nie absichtlich aus.

  const W = new NachtWelt({art, beiEreignis(typ, daten)})
    W.tick(eingabe)            ein Schritt (NachtWelt.SCHRITT s), eingabe {x, y, saugen} nur für 'mensch'
    W.wartet                   true: Der Geist braucht den nächsten Befehl. Solange steht die Welt still, deshalb
                               hängt das Ergebnis nicht von der Rechnergeschwindigkeit ab.
    W.befehl(typ, wert, zeile) → Promise, erfüllt, wenn der Zug vorbei ist
    W.programmEnde()           das Programm ist durch: Der Geist schläft ein
    W.fuehler.<name>()         Werte für das Programm (player_distance …)
    W.ende                     null oder {wer: 'portier' | 'geist' | 'morgen', fast}
    W.buch                     Schichtbuch: [{uhr, zeile, befehl, text, treffer}]

  Längen in Bildpunkten der Bühne; SCHRITTWEITE Punkte = 1 „Schritt“. Die Höhe ist perspektivisch gestaucht (SCHRAEG).
*/
(function () {
  'use strict';
  const SCHRITT = 1 / 60, NACHT = 45, SCHRITTWEITE = 24, SCHRAEG = 0.75;
  const NAH = 3.5 * SCHRITTWEITE;                     // Grenze zwischen nah (stomp) und fern (sweep)
  const FELD = {x: 160, y: 172, w: 440, h: 192};      // begehbare Fläche
  const MITTE = {x: 380, y: 262}, TUER = {x: 380, y: 352};
  const SAUGWEITE = 100, SAUGKRAFT = 18, LEBEN = 100, HERZEN = 3, KNAPP = 20;
  // Dauer in s: ansage (man kann noch weg), danach nachklang
  const ZUG = {
    stomp: {ansage: 0.9, nach: 0.5}, sweep: {ansage: 0.9, nach: 0.5}, throw: {ansage: 1.0, nach: 0.4},
    rest: {ansage: 0, nach: 2.2}, say: {ansage: 0, nach: 0.7}
  };

  const abstand = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) / SCHRAEG);
  const klemme = (v, a, b) => Math.max(a, Math.min(b, v));
  function feldNr(p) {
    const s = klemme(Math.floor((p.x - FELD.x) / (FELD.w / 3)), 0, 2), z = klemme(Math.floor((p.y - FELD.y) / (FELD.h / 3)), 0, 2);
    return z * 3 + s + 1;
  }
  function feldRechteck(nr) {
    const s = (nr - 1) % 3, z = Math.floor((nr - 1) / 3), w = FELD.w / 3, h = FELD.h / 3;
    return {x: FELD.x + s * w, y: FELD.y + z * h, w, h};
  }

  class NachtWelt {
    constructor(o = {}) {
      this.art = o.art || 'mensch';
      this.melde = o.beiEreignis || (() => {});
      this.t = 0; this.ende = null; this.endeT = 0;
      this.aktion = null; this.schlaeft = false; this.buch = [];
      this.g = {x: MITTE.x, y: MITTE.y, leben: LEBEN, gesaugt: false};
      this.p = {x: TUER.x, y: TUER.y, vx: 0, vy: 0, herzen: HERZEN, schutz: 0, saugt: false, blick: -Math.PI / 2, weg: 0,
        lust: this.art === 'fern' ? 'fern' : 'nah'};
      const W = this;
      this.fuehler = {
        player_distance: () => W.schritte(),
        player_hearts: () => W.p.herzen,
        player_field: () => feldNr(W.p),
        my_life: () => Math.ceil(W.g.leben)
      };
    }
    schritte() { return Math.round(abstand(this.p, this.g) / SCHRITTWEITE); }
    get wartet() { return !this.aktion && !this.schlaeft && !this.ende; }
    get offen() { return this.schlaeft || !!this.aktion && this.aktion.typ === 'rest'; }   // verwundbar
    uhr() {
      const m = 22 * 60 + Math.min(1, this.t / NACHT) * 480;
      return `${Math.floor(m / 60) % 24}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
    }
    notiz(text, treffer) {
      const a = this.aktion || {};
      this.buch.push({uhr: this.uhr(), zeile: a.zeile || null, befehl: a.befehl || '', text, treffer: !!treffer});
    }
    befehl(typ, wert, zeile) {
      if (this.ende) return Promise.resolve();
      return new Promise(fertig => {
        const befehl = typ + '(' + (typ === 'throw' ? wert : typ === 'say' ? JSON.stringify(wert) : '') + ')';
        this.aktion = {typ, wert, zeile, befehl, t: 0, geschlagen: false, lebenVorher: this.g.leben, fertig};
        this.melde(typ === 'say' ? 'sagt' : 'ansage', this.aktion);
      });
    }
    programmEnde() {
      if (this.ende || this.schlaeft) return;
      this.schlaeft = true;
      this.buch.push({uhr: this.uhr(), zeile: null, befehl: 'Programm zu Ende', text: 'Der Geist schläft ein.', treffer: false});
      this.melde('schlaf');
    }
    trifft(a) {
      const d = abstand(this.p, this.g);
      if (a.typ === 'stomp') return d < NAH;
      if (a.typ === 'sweep') return d >= NAH;
      return feldNr(this.p) === a.wert;
    }
    schlag(a) {
      const p = this.p, s = this.schritte(), geplant = this.trifft(a), drin = geplant && p.schutz <= 0;
      this.melde('schlag', {typ: a.typ, wert: a.wert, treffer: drin});
      if (!drin) {
        return this.notiz(geplant ? 'Daneben. Der Schreck vom letzten Treffer schützt noch.'
          : a.typ === 'throw' ? `Daneben. Der Portier war auf Feld ${feldNr(p)}.`
          : a.typ === 'stomp' ? `Daneben. Zu weit weg (Abstand ${s}).` : `Daneben. Zu nah dran (Abstand ${s}).`);
      }
      p.herzen--; p.schutz = 1.2;
      const w = Math.atan2(p.y - this.g.y, p.x - this.g.x), k = a.typ === 'sweep' ? -150 : 190;
      p.vx += Math.cos(w) * k; p.vy += Math.sin(w) * k * SCHRAEG;
      if (this.art === 'azubi') p.lust = a.typ === 'stomp' ? 'fern' : a.typ === 'sweep' ? 'nah' : p.lust;
      this.notiz(`Treffer! Noch ${p.herzen} ${p.herzen === 1 ? 'Herz' : 'Herzen'}.`, true);
      this.melde('treffer', {herzen: p.herzen, x: p.x, y: p.y});
      if (p.herzen <= 0) this.beende('geist');
    }
    beende(wer) {
      if (this.ende) return;
      const h = this.p.herzen, l = this.g.leben;
      const fast = wer === 'portier' ? h === 1 : wer === 'geist' ? l <= KNAPP : h === 1 || l <= KNAPP;
      this.ende = {wer, fast, herzen: h, leben: Math.ceil(l), t: this.t};
      this.p.saugt = false;
      this.freigeben();
      this.melde('ende', this.ende);
    }
    freigeben() { const a = this.aktion; this.aktion = null; if (a) a.fertig(); }
    abbrechen() { this.ende = this.ende || {wer: 'abbruch', fast: false}; this.freigeben(); }

    wunsch() {                                        // Steuerung durch eine Masche
      const p = this.p, g = this.g, nah = this.offen || p.lust === 'nah';
      const dx = p.x - g.x, dy = (p.y - g.y) / SCHRAEG, d = Math.hypot(dx, dy) || 1, soll = nah ? 55 : 150;
      // fern: quer ausweichen, weil oben und unten zu wenig Platz ist
      const seite = dx >= 0 ? 1 : -1;
      const ziel = nah ? {x: g.x + dx / d * soll, y: g.y + dy / d * soll * SCHRAEG} : {x: g.x + seite * soll, y: g.y + 30};
      const zx = ziel.x - p.x, zy = ziel.y - p.y, z = Math.hypot(zx, zy);
      return {x: z > 3 ? zx / z : 0, y: z > 3 ? zy / z : 0, saugen: this.offen && d < SAUGWEITE - 5};
    }
    tick(eingabe) {
      const dt = SCHRITT, p = this.p, g = this.g;
      if (this.ende) { this.endeT += dt; return; }
      if (this.wartet) return;
      this.t += dt;
      // Portier
      const e = this.art === 'mensch' ? eingabe || {x: 0, y: 0, saugen: false} : this.wunsch();
      const l = Math.hypot(e.x, e.y), n = l > 1 ? l : 1;
      const v = (this.art === 'mensch' ? 140 : 115) * (e.saugen ? 0.6 : 1), weich = Math.min(1, dt * 12);
      p.vx += (e.x / n * v - p.vx) * weich; p.vy += (e.y / n * v * 0.85 - p.vy) * weich;
      p.x = klemme(p.x + p.vx * dt, FELD.x, FELD.x + FELD.w); p.y = klemme(p.y + p.vy * dt, FELD.y, FELD.y + FELD.h);
      // nicht durch den Geist laufen
      const d = abstand(p, g);
      if (d < 34) { const w = Math.atan2((p.y - g.y) / SCHRAEG, p.x - g.x || 0.01); p.x = g.x + Math.cos(w) * 34; p.y = g.y + Math.sin(w) * 34 * SCHRAEG; }
      p.weg += Math.hypot(p.vx, p.vy) * dt;
      p.schutz = Math.max(0, p.schutz - dt);
      p.saugt = !!e.saugen;
      if (p.saugt) p.blick = Math.atan2(g.y - 14 - p.y, g.x - p.x); else if (l > 0.1) p.blick = Math.atan2(e.y, e.x);
      g.gesaugt = p.saugt && this.offen && d < SAUGWEITE;
      if (g.gesaugt) { g.leben = Math.max(0, g.leben - SAUGKRAFT * dt); if (g.leben <= 0) return this.beende('portier'); }
      // Zug des Geistes
      const a = this.aktion;
      if (a) {
        const z = ZUG[a.typ];
        a.t += dt;
        a.ansage = z.ansage ? Math.min(1, a.t / z.ansage) : 1;
        if (z.ansage && !a.geschlagen && a.t >= z.ansage) { a.geschlagen = true; this.schlag(a); if (this.ende) return; }
        if (a.t >= z.ansage + z.nach) {
          if (a.typ === 'rest') { const weg = Math.round(a.lebenVorher - g.leben); this.notiz(weg ? `Pause. Der Staubsauger zieht ${weg} Leben ab.` : 'Pause. Niemand hat es ausgenutzt.'); }
          this.freigeben();
        }
      }
      if (this.t >= NACHT) this.beende('morgen');
    }
  }
  Object.assign(NachtWelt, {SCHRITT, NACHT, SCHRITTWEITE, SCHRAEG, NAH, FELD, MITTE, TUER, SAUGWEITE, LEBEN, HERZEN, KNAPP, ZUG, abstand, feldNr, feldRechteck});
  window.NachtWelt = NachtWelt;
})();
