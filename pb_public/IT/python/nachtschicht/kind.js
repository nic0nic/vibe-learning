/*
  kind.js – Nachtschicht, Kinder-Stockwerke: Man programmiert nicht den Geist, sondern das Kind auf dem Dreirad.
  Hotel von schräg oben (isometrisch): Rezeption in der Mitte, Flure gehen davon weg (im Ringflur auch im Kreis).

  Alles läuft in TAKTEN (TAKT s): Jeder Befehl des Kindes dauert einen Takt, in jedem Takt macht der Azubi genau eins:
  einen Schritt (ein Feld) oder eine Drehung. Nichts ist zufällig: Dasselbe Programm gibt immer dieselbe Nacht.

  Kind      steht immer vor einer Tür (Zimmernummer). teleport(nr) springt zu einer anderen Tür. Holt der Azubi es ein
            (tritt er auf sein Feld), ist es „erwischt“ und muss ins Bett: alle Punkte futsch.
            squeak() lockt ihn her, laugh() erschreckt ihn und er dreht sich zum Lachen um, spin_head() wirkt nur,
            wenn er das Kind sieht (er erstarrt), brick() legt Bausteine vor die Tür, say(text), wait().
  Azubi     sieht nur geradeaus (Kegel von 90°, SICHT Felder weit), Wände verdecken, über den Tresen sieht er hinweg.
            Sieht er das Kind, läuft er hin. Sieht er es verschwinden, geht er zur Stelle und schaut sich um (links, rechts, zurück).
            UNMÖGLICH: Er hatte das Kind fast (zuletzt gesehen 1 Schritt entfernt) und sieht es höchstens FENSTER Takte
            später wieder, aber woanders und in eine andere Richtung schauend. In Panik (auf der Flucht) zählt das nicht noch einmal. Dann erstarrt er und flieht zur Rezeption, nie am Kind vorbei
            (geht das nicht, kauert er in der Ecke). Bausteine: Wer hineintritt, verliert ein Herz und liegt.
  Punkte    2 je Nerv, aber nur bis er zum ersten Mal weint; unmöglich +150, Bausteine +100, Spruch 20 (nur 3 verschiedene).
            Dasselbe hintereinander bringt jedes Mal die Hälfte (Lachen, Kopf, Verschwinden, Bausteine, Sprüche).
  Karten    KARTEN[name]: Zeilen ('#' Wand, '.' Boden, 'T' Tresen, 'S' sein Stuhl), tueren {nr: [x, y]}, kind (Starttür),
            runde (Eckpunkte seines Rundgangs, optional), sitzen (so viele Takte sitzt er vor dem Rundgang)
  SKRIPT[karte] ist dasselbe Verhalten als lesbares Python. Wer entscheide() oder taktEnde() ändert, pflegt es mit.

  const W = new KindWelt({karte, beiEreignis(typ, daten)})   gleiche Schnittstelle wie NachtWelt (welt.js):
    tick(), wartet, befehl(typ, wert, zeile) → Promise, programmEnde(), abbrechen(), fuehler.<name>(), ende, buch, punkte, boni
    argument(typ, werte) → {wert} oder {fehler}: prüft, was in den Klammern steht
    W.kind = true, W.K = Karte, W.iso(x, y) → Bühnenpunkt, W.p (Azubi), W.g (Kind), W.steine, W.sicht (Felder, die er sieht)
  Ereignisse: teleport, quietsch, lachen, kopf, steine, sagt, gesehen, verschwindet, unmoeglich, kauert, treffer, schreck,
              heult, punkte, bonus, ende
*/
(function () {
  'use strict';
  const TAKT = 0.5, NACHT_TAKTE = 100, SICHT = 10, FENSTER = 8, HERZEN = 5, NERVEN = 100;
  const TW = 52, TH = 26, WANDHOCH = 50;                   // Kachel auf der Bühne (Breite, Höhe), Wandhöhe
  const RICHTUNG = [{x: 0, y: -1}, {x: 1, y: 0}, {x: 0, y: 1}, {x: -1, y: 0}];   // 0 Nord, 1 Ost, 2 Süd, 3 West (im Raster)
  const KARTEN = {
    altbau: {
      zeilen: [
        '######.######',
        '######.######',
        '######.######',
        '######.######',
        '####.....####',
        '####.....####',
        '.............',
        '####.....####',
        '####.TTT.####',
        '####..S..####'],
      tueren: {201: [2, 6], 202: [0, 6], 203: [6, 2], 204: [6, 0], 205: [10, 6], 206: [12, 6]},   // je Flur: Mitte ungerade, Ende = Mitte + 1
      kind: 206
    },
    ring: {
      zeilen: [
        '.............',
        '.#####.#####.',
        '.#####.#####.',
        '.#####.#####.',
        '.###.....###.',
        '.###.....###.',
        '.............',
        '.###.....###.',
        '.###.TTT.###.',
        '.###..S..###.',
        '.#####.#####.',
        '.#####.#####.',
        '.............'],
      tueren: {301: [2, 0], 302: [10, 0], 303: [12, 4], 304: [12, 10], 305: [10, 12], 306: [3, 12], 307: [0, 10], 308: [0, 2]},
      kind: 306, runde: [[6, 0], [12, 0], [12, 12], [0, 12], [0, 0], [6, 0]], sitzen: 3   // Rundgang im Uhrzeigersinn, jede zweite Runde rückwärts
    }
  };
  const BONI = {
    dreimal: {name: 'Das gibt’s doch nicht', text: '3-mal unmöglich gesehen', punkte: 400},
    hinten: {name: 'Direkt hinter dir', text: 'laugh() ganz nah, ohne dass er das Kind sieht', punkte: 250},
    eule: {name: 'Eulenblick', text: 'spin_head(), während er erstarrt ist', punkte: 300},
    panik: {name: 'Panik', text: 'Auf der Flucht in Bausteine', punkte: 300},
    knapp: {name: 'Knapp entwischt', text: 'teleport(), als er nur noch 1 Schritt entfernt war', punkte: 200},
    falle: {name: 'In der Falle', text: 'Er kauert in der Ecke und traut sich nicht vorbei', punkte: 250}
  };
  const klemme = (v, a, b) => Math.max(a, Math.min(b, v));
  const gleich = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y;

  // Karte vorbereiten: Felder, Türen und wo sie auf der Bühne liegt (Mitte der Bühne 380, 236)
  function bereite(name) {
    const K = KARTEN[name];
    if (K.b) return K;
    K.name = name; K.h = K.zeilen.length; K.b = K.zeilen[0].length;
    K.feld = (x, y) => x < 0 || y < 0 || x >= K.b || y >= K.h ? '#' : K.zeilen[y][x];
    K.begehbar = (x, y) => '.S'.includes(K.feld(x, y));
    K.durchsichtig = (x, y) => K.feld(x, y) !== '#';
    K.sitz = null; K.tresen = [];
    K.zeilen.forEach((z, y) => [...z].forEach((f, x) => { if (f === 'S') K.sitz = {x, y}; if (f === 'T') K.tresen.push({x, y}); }));
    K.nummern = Object.keys(K.tueren).map(Number).sort((a, b) => a - b);
    K.tuer = {}; K.nummern.forEach(n => { const [x, y] = K.tueren[n]; K.tuer[n] = {x, y, nr: n}; });
    K.ox = 380 - (K.b - K.h) * TW / 4; K.oy = 236 - (K.b + K.h) * TH / 4 + WANDHOCH / 2;
    K.iso = (gx, gy) => ({x: K.ox + (gx - gy) * TW / 2, y: K.oy + (gx + gy) * TH / 2});   // Rasterpunkt (Ecken ganzzahlig) → Bühne
    K.mitte = (x, y) => K.iso(x + .5, y + .5);
    const ecken = [];                                  // Ausschnitt: alles, was gemalt wird (Boden und Wände daneben)
    for (let y = -1; y <= K.h; y++) for (let x = -1; x <= K.b; x++) { let nah = false; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (K.feld(x + dx, y + dy) !== '#') nah = true; if (nah) ecken.push(K.iso(x, y), K.iso(x + 1, y + 1), K.iso(x + 1, y), K.iso(x, y + 1)); }
    K.rahmen = {x: Math.min(...ecken.map(e => e.x)) - 10, y: Math.min(...ecken.map(e => e.y)) - WANDHOCH - 12};
    K.rahmen.w = Math.max(...ecken.map(e => e.x)) + 10 - K.rahmen.x; K.rahmen.h = Math.max(...ecken.map(e => e.y)) + 14 - K.rahmen.y;
    return K;
  }
  // kürzester Weg (vier Richtungen, feste Reihenfolge N O S W): → Liste der Felder ohne Start, oder null
  function weg(K, von, nach, gesperrt) {
    if (gleich(von, nach)) return [];
    const key = (x, y) => y * K.b + x, vor = new Map([[key(von.x, von.y), null]]), q = [von];
    for (let i = 0; i < q.length; i++) {
      const f = q[i];
      for (const r of RICHTUNG) {
        const n = {x: f.x + r.x, y: f.y + r.y}, k = key(n.x, n.y);
        if (vor.has(k) || !K.begehbar(n.x, n.y) || gesperrt && gleich(n, gesperrt) && !gleich(n, nach)) continue;
        vor.set(k, f); if (gleich(n, nach)) { const w = [n]; let z = f; while (!gleich(z, von)) { w.unshift(z); z = vor.get(key(z.x, z.y)); } return w; }
        q.push(n);
      }
    }
    return null;
  }
  // Sieht jemand auf (x, y) mit Blickrichtung r das Feld z? Kegel von 90°, Wände verdecken
  function sieht(K, von, r, z) {
    const d = RICHTUNG[r], dx = z.x - von.x, dy = z.y - von.y, f = dx * d.x + dy * d.y, l = dx * -d.y + dy * d.x;
    if (f < 1 || f > SICHT || Math.abs(l) > f) return false;
    const n = Math.ceil(Math.hypot(dx, dy) * 4);
    for (let i = 1; i < n; i++) { const x = Math.floor(von.x + .5 + dx * i / n), y = Math.floor(von.y + .5 + dy * i / n); if (!K.durchsichtig(x, y)) return false; }
    return true;
  }

  class KindWelt {
    constructor(o = {}) {
      const K = this.K = bereite(o.karte || 'altbau');
      this.kind = true; this.art = 'kind'; this.melde = o.beiEreignis || (() => {});
      this.t = 0; this.takt = 0; this.ende = null; this.endeT = 0; this.punkte = 0; this.boni = []; this.buch = []; this.aktion = null;
      this.kette = {typ: null, n: 0}; this.gesagt = new Set(); this.steine = []; this.unmoeglich = 0; this.sicht = []; this.geweint = false;
      this.iso = K.iso;
      const s = K.sitz, t = K.tuer[K.kind];
      // Azubi: Feld, Blick, Ziel; unten: null | {art: 'liegt' | 'heult' | 'starr' | 'kauert', n: Takte}
      this.p = {fx: s.x, fy: s.y, von: {x: s.x, y: s.y}, dir: 0, dirVon: 0, herzen: HERZEN, nerven: NERVEN, unten: null, ziel: null, flieht: false,
        umschau: [], sitzt: 0, runde: -1, runden: 0, regel: 'sitzt', zuletzt: 0, vx: 0, vy: 0, weg: 0, saugt: false, blick: 0};
      this.g = {fx: t.x, fy: t.y, raum: K.kind, leben: 100, gesaugt: false, puff: 0, dreh: 0, lacht: 0, quietscht: 0, von: null};
      this.gesehen = {takt: -99, raum: 0, dir: -1, eben: false, nah: 99};
      this.lage(0);
      this.sicht = this.blickfeld();
      const W = this;
      this.fuehler = {
        porter_distance: () => { const w = weg(K, W.feldP(), W.feldK()); return w ? w.length : 99; },
        porter_sees_me: () => W.siehtKind(),
        porter_room: () => W.p.zuletzt,
        my_room: () => W.g.raum,
        porter_hearts: () => W.p.herzen
      };
    }
    feldP() { return {x: this.p.fx, y: this.p.fy}; }
    feldK() { return {x: this.g.fx, y: this.g.fy}; }
    siehtKind() { const p = this.p; return (!p.unten || p.unten.art === 'starr' || p.unten.art === 'kauert') && sieht(this.K, this.feldP(), p.dir, this.feldK()); }
    blickfeld() { const K = this.K, p = this.p, l = []; if (p.unten && p.unten.art !== 'starr' && p.unten.art !== 'kauert') return l; for (let y = 0; y < K.h; y++) for (let x = 0; x < K.b; x++) if (K.durchsichtig(x, y) && sieht(K, this.feldP(), p.dir, {x, y})) l.push({x, y}); return l; }
    get wartet() { return !this.aktion && !this.ende; }
    uhr() {
      const m = 22 * 60 + klemme((this.takt - 1 + (this.aktion ? Math.min(1, this.aktion.t / TAKT) : 1)) / NACHT_TAKTE, 0, 1) * 480;
      return `${Math.floor(m / 60) % 24}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
    }
    notiz(text, punkte = 0) {
      const a = this.aktion || {}, z = this.buch[this.buch.length - 1];
      if (z && !punkte && !z.punkte && z.basis === text && z.befehl === (a.befehl || '')) { z.n++; z.text = `${text} (${z.n}-mal)`; return; }
      this.buch.push({uhr: this.uhr(), zeile: a.zeile || null, befehl: a.befehl || '', text, basis: text, n: 1, punkte}); }
    zaehle(n, wo) { n = Math.round(n); this.punkte += n; if (n) this.melde('punkte', Object.assign({n}, wo || {x: this.p.x, y: this.p.y})); return n; }
    bonus(id) { if (this.boni.includes(id)) return; this.boni.push(id); this.punkte += NachtWelt.BONI[id].punkte; this.melde('bonus', Object.assign({id}, NachtWelt.BONI[id])); }
    abnutzung(typ) { if (this.kette.typ === typ) this.kette.n++; else this.kette = {typ, n: 0}; return Math.pow(0.5, this.kette.n); }
    nerv(n) {                                         // → wie viele Nerven es wirklich gekostet hat
      const p = this.p;
      if (p.unten && p.unten.art === 'heult') return 0;
      n = Math.min(n, p.nerven); p.nerven -= n;
      if (p.nerven <= 0.01) {                         // weint, danach Angst wie vorher; Nerven bringen ab jetzt keine Punkte mehr
        const angst = p.flieht || !!(p.unten && p.unten.danach === 'flieht');
        p.nerven = 0; p.unten = {art: 'heult', n: 5, danach: angst ? 'flieht' : null}; p.flieht = false; p.umschau = []; this.melde('heult', {x: p.x, y: p.y}); this.bonus('trauma');
        const war = this.geweint; this.geweint = true; return war ? 0 : n;
      }
      return this.geweint ? 0 : n;
    }
    // Position auf der Bühne: Azubi gleitet im Lauf des Taktes vom alten aufs neue Feld
    lage(k) {
      const p = this.p, g = this.g, K = this.K, e = k * k * (3 - 2 * k);
      const a = K.mitte(p.von.x, p.von.y), b = K.mitte(p.fx, p.fy), x = a.x + (b.x - a.x) * e, y = a.y + (b.y - a.y) * e;
      const geht = !gleich(p.von, this.feldP()) && k < 1;
      p.vx = geht ? (b.x - a.x) / TAKT : 0; p.vy = geht ? (b.y - a.y) / TAKT : 0; if (geht) p.weg += Math.hypot(p.x - x, p.y - y);
      p.x = x; p.y = y;
      // Blick: Drehung über den kürzeren Weg, Rasterrichtung → Winkel auf der Bühne (nach hinten etwas steiler, dann sieht man den Rücken)
      const w = r => { const d = RICHTUNG[r], sx = (d.x - d.y) * TW / 2, sy = (d.x + d.y) * TH / 2; return Math.atan2(sy * (sy < 0 ? 2.2 : 1.2), sx); };
      let w0 = w(p.dirVon), w1 = w(p.dir); while (w1 - w0 > Math.PI) w1 -= 2 * Math.PI; while (w0 - w1 > Math.PI) w1 += 2 * Math.PI;
      p.blick = w0 + (w1 - w0) * Math.min(1, k * 2.5);
      const m = K.mitte(g.fx, g.fy); g.x = m.x; g.y = m.y;
    }
    argument(typ, a) {
      const K = this.K;
      if (typ === 'teleport') {
        const liste = K.nummern.join(', ');
        if (a.length !== 1 || typeof a[0] !== 'number' || !Number.isInteger(a[0])) return {fehler: `teleport() braucht eine Zimmernummer, zum Beispiel teleport(${K.nummern[0]}). Hier gibt es ${liste}.`};
        if (!K.tuer[a[0]]) return {fehler: `Zimmer ${a[0]} gibt es auf diesem Stockwerk nicht. Es gibt ${liste}.`};
        return {wert: a[0]};
      }
      if (typ === 'say') {
        if (a.length !== 1) return {fehler: 'say() braucht genau einen Text, zum Beispiel say("Spielst du mit mir?").'};
        return {wert: String(a[0]).slice(0, 80)};
      }
      if (a.length) return {fehler: `${typ}() braucht nichts in den Klammern.`};
      return {wert: null};
    }
    befehl(typ, wert, zeile) {
      if (this.ende) return Promise.resolve();
      return new Promise(fertig => {
        this.aktion = {typ, wert, zeile, befehl: typ + '(' + (typ === 'teleport' ? wert : typ === 'say' ? JSON.stringify(wert) : '') + ')', t: 0, fertig};
        this.taktStart(this.aktion);
      });
    }
    programmEnde() { if (!this.ende) this.beende('weg'); }
    freigeben() { const a = this.aktion; this.aktion = null; if (a) a.fertig(); }
    abbrechen() { this.ende = this.ende || {wer: 'abbruch', gut: false, punkte: 0, roh: 0, boni: []}; this.freigeben(); }
    beende(wer) {
      if (this.ende) return;
      const p = this.p, gut = wer === 'weg' || wer === 'morgen';
      if (gut) { if (p.herzen === 1) this.bonus('fast'); if (wer === 'morgen') this.bonus('ueber'); }
      this.ende = {wer, gut, punkte: gut ? this.punkte : 0, roh: this.punkte, boni: this.boni.slice(), herzen: p.herzen, nerven: Math.ceil(p.nerven), leben: 100, t: this.t};
      this.melde('ende', this.ende);
    }

    /* ---------- Ein Takt: erst das Kind, dann entscheidet der Azubi; am Ende schaut er ---------- */
    taktStart(a) {
      const p = this.p, g = this.g, K = this.K, sah = this.gesehen.eben;
      this.takt++; p.von = this.feldP(); p.dirVon = p.dir; this.geraeusch = null; this.weg = null;
      const hier = {x: g.x, y: g.y};
      if (a.typ === 'teleport') {
        const t = K.tuer[a.wert], alt = this.feldK(), war = weg(K, this.feldP(), alt);
        if (gleich(t, alt)) { this.notiz(`Das Kind steht schon vor ${a.wert}.`); }
        else {
          g.fx = t.x; g.fy = t.y; g.raum = a.wert; g.puff = 1; g.von = hier; this.lage(0);
          this.melde('teleport', {von: hier, nach: {x: g.x, y: g.y}});
          if (sah) {                                  // er sieht es verschwinden
            this.weg = alt;
            const n = this.nerv(10 * this.abnutzung('puff')), pkt = this.zaehle(n * 2);
            this.notiz(`Vor seinen Augen weg! ${Math.round(n)} Nerven.`, pkt); this.melde('verschwindet', {x: p.x, y: p.y}); this.melde('schreck', {stark: false, x: p.x, y: p.y});
            if (war && war.length === 1 && !p.flieht) this.bonus('knapp');
          } else this.notiz(`Das Kind steht jetzt vor ${a.wert}.`);
          if (gleich(t, this.feldP())) { this.notiz('Direkt in seine Arme.'); this.erwischt = true; }
        }
      } else if (a.typ === 'squeak') {
        this.geraeusch = 'quietsch'; g.quietscht = 1;
      } else if (a.typ === 'laugh') {
        g.lacht = 1; this.geraeusch = 'lachen';
        const w = weg(K, this.feldP(), this.feldK()), nah = !this.siehtKind() && w && w.length <= 3;
        const n = this.nerv(12 * (nah ? 2 : 1) * this.abnutzung('laugh')), pkt = this.zaehle(n * 2);
        this.notiz(`${nah ? 'Direkt hinter ihm! ' : ''}Kinderlachen. ${Math.round(n)} Nerven.`, pkt);
        this.melde('lachen', Object.assign({nah}, hier)); this.melde('schreck', {stark: nah, x: p.x, y: p.y});
        if (nah) this.bonus('hinten');
      } else if (a.typ === 'spin_head') {
        g.dreh = 1;
        if (this.siehtKind()) {
          const eule = p.unten && p.unten.art === 'starr', n = this.nerv(30 * this.abnutzung('kopf')), pkt = this.zaehle(n * 2);
          if (!p.unten || p.unten.art === 'kauert') p.unten = {art: 'starr', n: 4, danach: p.flieht || p.unten ? 'flieht' : null};   // 3 Takte starr; wer schon starr ist, bleibt es nicht länger
          this.notiz(`Der Kopf dreht sich einmal ganz herum. Er sieht alles. ${Math.round(n)} Nerven.`, pkt);
          this.melde('kopf', Object.assign({treffer: true}, hier)); this.melde('schreck', {stark: true, x: p.x, y: p.y});
          if (eule) this.bonus('eule');
        } else { this.melde('kopf', Object.assign({treffer: false}, hier)); this.notiz('Der Kopf dreht sich. Leider schaut niemand hin.'); }
      } else if (a.typ === 'brick') {
        const f = this.feldK(), q = {x: f.x, y: f.y, raum: g.raum, t: this.t, scharf: !gleich(f, this.feldP())};
        this.steine = this.steine.filter(s => !gleich(s, f)).concat(q);
        this.melde('steine', hier); this.notiz(`Bausteine vor ${g.raum}.`);
      } else if (a.typ === 'say') {
        this.melde('sagt', a);
        if (this.gesagt.has(a.wert)) this.notiz('Den Spruch kennt er schon.');
        else if (this.gesagt.size >= 3) this.notiz('Mehr als drei Sprüche hört er sich nicht an.');
        else { this.gesagt.add(a.wert); const pkt = this.zaehle(20 * this.abnutzung('say')); this.nerv(5); this.notiz('Das sitzt.', pkt); this.melde('gekraenkt'); }
      }
      if (!this.ende) this.entscheide();
      if (a.typ === 'squeak' && !this.ende) {           // erst jetzt weiß man, ob er nachschauen geht
        const folgt = p.regel === 'quietsch';
        this.melde('quietsch', Object.assign({folgt}, hier)); this.notiz(folgt ? 'Quiiietsch. Er kommt nachschauen.' : 'Quiiietsch. Er hat gerade anderes zu tun.');
      }
    }
    entscheide() {                                    // Was der Azubi in diesem Takt tut: einen Schritt oder eine Drehung
      const p = this.p, K = this.K, hier = this.feldP(), kind = this.feldK();
      if (this.erwischt) { p.regel = 'jagt'; return; }
      if (p.unten && p.unten.art !== 'kauert') { p.regel = 'boden'; return; }
      if (this.geraeusch === 'lachen') {              // dreht sich zum Lachen um
        const w = weg(K, hier, kind); if (w && w.length) p.dir = this.richtung(hier, w[0]);
        p.regel = 'lachen'; p.umschau = []; if (p.unten) p.unten.n = Math.max(p.unten.n, 1); return;
      }
      if (p.unten) p.unten = null;                    // kauert: versucht es noch einmal
      if (p.flieht) {
        const w = weg(K, hier, K.sitz, kind);
        if (!w) { p.unten = {art: 'kauert', n: 1}; p.regel = 'kauert'; const n = this.nerv(3); this.zaehle(n * 2); if (!this.kauerte) { this.kauerte = true; this.melde('kauert', {x: p.x, y: p.y}); this.notiz('Er traut sich nicht am Kind vorbei.'); this.bonus('falle'); } return; }
        this.kauerte = false; p.regel = 'flieht';
        if (!w.length) { p.flieht = false; p.dir = 0; p.ziel = null; p.runde = -1; return; }
        return this.schritt(w[0]);
      }
      this.kauerte = false;
      const siehtEs = this.gesehen.eben && !this.weg;
      if (siehtEs) { p.ziel = kind; p.umschau = []; p.runde = -1; p.regel = 'jagt'; }
      else if (this.weg) { p.ziel = this.weg; p.umschau = []; p.runde = -1; p.regel = 'sucht'; }
      else if (this.geraeusch === 'quietsch') { p.ziel = kind; p.umschau = []; p.runde = -1; p.regel = 'quietsch'; }
      if (p.umschau.length) { p.dir = (p.dir + p.umschau.shift()) % 4; p.regel = 'umschauen'; if (!p.umschau.length) p.ziel = null; return; }
      if (p.ziel && gleich(p.ziel, hier) && !siehtEs) { p.umschau = [2, 1]; p.dir = (p.dir + 3) % 4; p.regel = 'umschauen'; return; }   // links, dann rechts (2 weiter), dann zurück (1 weiter)
      if (!p.ziel && K.runde && p.runde >= 0) {      // Rundgang: Eckpunkt für Eckpunkt
        const R = p.runden % 2 ? K.runde : K.runde.slice().reverse(), e = R[p.runde]; if (gleich(hier, {x: e[0], y: e[1]})) p.runde++;
        if (p.runde < R.length) { const z = R[p.runde]; p.regel = 'runde'; return this.schritt(weg(K, hier, {x: z[0], y: z[1]})[0]); }
        p.runde = -1;
      }
      if (!p.ziel) {
        if (gleich(hier, K.sitz)) {
          p.dir = 0; p.regel = 'sitzt'; p.sitzt++;
          if (K.runde && p.sitzt > K.sitzen) { p.sitzt = 0; p.runde = 0; p.runden++; p.regel = 'runde'; }
          return;
        }
        p.regel = 'zurueck'; return this.schritt(weg(K, hier, K.sitz)[0]);
      }
      p.sitzt = 0; if (!['jagt', 'sucht', 'quietsch'].includes(p.regel) || !siehtEs && p.regel === 'jagt') p.regel = 'geht';
      const w = weg(K, hier, p.ziel); if (!w || !w.length) { p.ziel = null; return; }
      return this.schritt(w[0]);
    }
    richtung(a, b) { return RICHTUNG.findIndex(r => r.x === b.x - a.x && r.y === b.y - a.y); }
    schritt(f) {
      const p = this.p; if (!f) return;
      p.dir = this.richtung(this.feldP(), f); p.fx = f.x; p.fy = f.y;
      if (gleich(f, this.feldK()) && !p.flieht) this.erwischt = true;
    }
    taktEnde() {
      const p = this.p, g = this.g, K = this.K, hier = this.feldP();
      if (this.erwischt) { this.notiz('Erwischt! Das Kind muss ins Bett.'); this.melde('erwischt', {x: g.x, y: g.y}); return this.beende('erwischt'); }
      { const t = K.nummern.find(n => gleich(K.tuer[n], hier)); if (t) p.zuletzt = t; }
      // Bausteine: nur solche, die schon lagen, bevor er aufs Feld kam
      const q = this.steine.find(s => gleich(s, hier) && s.scharf);
      if (q && (!p.unten || p.unten.art === 'kauert')) {
        this.steine = this.steine.filter(s => s !== q); p.herzen--;
        const pkt = this.zaehle(100 * this.abnutzung('brick'));
        this.notiz(`Er tritt in die Bausteine vor ${q.raum}! Noch ${p.herzen} ${p.herzen === 1 ? 'Herz' : 'Herzen'}.`, pkt);
        this.melde('treffer', {typ: 'brick', herzen: p.herzen, x: p.x, y: p.y});
        if (p.herzen <= 0) return this.beende('tot');
        if (p.flieht) this.bonus('panik');
        this.nerv(8); if (!p.unten || p.unten.art !== 'heult') p.unten = {art: 'liegt', n: 4};
        p.umschau = [];
      }
      this.steine.forEach(s => { if (!gleich(s, hier)) s.scharf = true; });
      // Er schaut: geradeaus, Wände verdecken
      const sah = this.gesehen.eben, siehtEs = this.siehtKind(), G = this.gesehen;
      if (siehtEs) {
        if (!sah || g.raum !== G.raum) {
          if (this.takt - G.takt <= FENSTER && G.nah <= 1 && p.dir !== G.dir && g.raum !== G.raum && !p.flieht && !(p.unten && p.unten.danach === 'flieht')) this.schockiert();
          else if (!sah) { const n = this.nerv(5), pkt = this.zaehle(n * 2); this.notiz(p.flieht ? 'Er sieht das Kind. AAAH!' : 'Er sieht das Kind.', pkt); this.melde('gesehen', {x: p.x, y: p.y, flieht: p.flieht}); }
        }
        const w = weg(K, hier, this.feldK()); G.takt = this.takt; G.raum = g.raum; G.dir = p.dir; G.nah = w ? w.length : 99;
      }
      G.eben = siehtEs;
      // Zeiten am Boden laufen ab
      if (p.unten && p.unten.art !== 'kauert' && --p.unten.n <= 0) {
        if (p.unten.art === 'heult') p.nerven = 50;
        if (p.unten.danach === 'flieht') { p.flieht = true; p.ziel = null; p.umschau = []; }
        p.unten = null;
      }
      if (this.ende) return;
      this.sicht = this.blickfeld();
      if (this.takt >= NACHT_TAKTE) this.beende('morgen');
    }
    schockiert() {                                    // Das kann nicht sein!
      const p = this.p, n = this.nerv(35), pkt = this.zaehle(150 + n * 2);
      this.unmoeglich++;
      this.notiz(`Eben war es doch noch woanders! ${Math.round(n)} Nerven.`, pkt);
      this.melde('unmoeglich', {x: p.x, y: p.y}); this.melde('schreck', {stark: true, x: p.x, y: p.y});
      if (this.unmoeglich === 3) this.bonus('dreimal');
      if (!p.unten || p.unten.art !== 'heult') p.unten = {art: 'starr', n: 3, danach: 'flieht'};   // läuft am Ende dieses Taktes schon einmal ab: 2 Takte starr
      p.umschau = []; p.ziel = null; p.runde = -1;
    }
    tick() {
      const dt = NachtWelt.SCHRITT, a = this.aktion, g = this.g;
      ['puff', 'dreh', 'lacht', 'quietscht'].forEach(k => { g[k] = Math.max(0, g[k] - dt * (k === 'dreh' ? .9 : 1.6)); });
      if (this.ende) { this.endeT += dt; return; }
      if (!a) return;
      this.t += dt; a.t += dt;
      this.lage(Math.min(1, a.t / TAKT));
      if (a.t >= TAKT) { this.taktEnde(); this.lage(1); this.freigeben(); }
    }
  }

  // Das Verhalten des Azubis zum Lesen. Muss zu entscheide(), taktEnde() und schockiert() passen.
  const SKRIPT = {};
  const RUNDE = {
    ring: {
      kopf: `
sitting = 0                  # so lange sitzt er schon
clockwise = False            # Richtung seines Rundgangs`,
      sitzen: `    elif at(desk):
        sit()                    # Blick in den Nordflur
        sitting = sitting + 1
        if sitting > 3:          # Zeit für den Rundgang
            sitting = 0
            clockwise = not clockwise    # jedes Mal andersherum
            do_round(clockwise)  # Nordflur hoch, einmal um den Ring, zurück`
    }
  };
  ['altbau', 'ring'].forEach(k => {
    const r = RUNDE[k];
    SKRIPT[k] = `# So denkt der Azubi. Er ändert nie etwas daran.
# Jeder Befehl des Kindes dauert einen Takt. In jedem Takt macht
# der Azubi genau eins: einen Schritt (ein Feld) oder eine Drehung.
# Dasselbe Erschrecken mehrmals hintereinander kostet ihn jedes Mal
# nur noch halb so viele Nerven.
hearts = 5
nerves = 100
seen_takt = -99              # wann er das Kind zuletzt gesehen hat
seen_room = 0                # vor welcher Tür es da stand
seen_look = ""               # wohin er da geschaut hat
seen_steps = 99              # wie viele Schritte es da weg war
afraid = False
goal = desk${r ? r.kopf : ''}

while True:
    takt = takt + 1
    # ---------- 1. Was das Kind gerade tut ----------
    if child_vanished_in_front_of_me():
        nerves = nerves - 10     # halb so viel, wenn es eben schon so war
        goal = seen_room         # "Wo ist es hin?"
    if heard("squeak") and not afraid and not on_floor() and not frozen():
        goal = child_room()      # nachschauen (bricht auch den Rundgang ab)
    if heard("laugh"):
        nerves = nerves - 12     # doppelt: höchstens 3 Schritte weg und
                                 # er sieht das Kind nicht
    if child_spins_head() and sees_child():
        nerves = nerves - 30
        if not frozen():
            freeze(3)            # 3 Takte starr vor Schreck

    # ---------- 2. Was er tut ----------
    if on_floor() or frozen():   # liegt, weint oder ist starr
        stand_still()
    elif heard("laugh"):
        turn_to_child()          # Wer lacht da?
    elif afraid:
        walk_to(desk)            # weg hier, aber nie am Kind vorbei:
        if at(desk):             # geht das nicht, kauert er in der Ecke
            afraid = False
    elif sees_child():
        walk_to(child_room())    # Hab ich dich! Ab ins Bett!
    elif at(goal) and goal != desk:
        look("left")             # einen Takt links, einen Takt rechts,
        look("right")            # einen Takt zurück schauen
        look("back")
        goal = desk
${r ? r.sitzen : `    elif at(desk):
        sit()                    # Blick in den Nordflur`}
    else:
        walk_to(goal)            # kürzester Weg, ein Feld pro Takt

    if steps_on_bricks():        # nur Bausteine, die schon vorher lagen
        hearts = hearts - 1
        nerves = nerves - 8
        lie_down(3)

    # ---------- 3. Was er sieht ----------
    # Nur geradeaus (das helle Licht), Wände verdecken die Sicht.
    if sees_child() and (not saw_it_last_takt() or child_room() != seen_room):
        if (takt - seen_takt <= 8 and seen_steps <= 1 and not afraid
                and looking() != seen_look and child_room() != seen_room):
            # Eben hatte ich es fast, und jetzt ist es da drüben?!
            nerves = nerves - 35
            freeze(2)
            afraid = True
        elif not saw_it_last_takt():
            nerves = nerves - 5  # Hallo? Kleine?
    if sees_child():
        seen_takt = takt
        seen_room = child_room()
        seen_look = looking()
        seen_steps = steps_to_child()
    if nerves <= 0:
        cry(4)                   # 4 Takte am Boden, danach:
        nerves = 50              # (wer Angst hatte, hat sie danach noch)
`;
  });
  // Zeile im Skript je Zweig (jeweils das letzte Vorkommen)
  const REGEL = {boden: 'if on_floor() or frozen()', lachen: 'turn_to_child()', flieht: 'walk_to(desk)', kauert: 'walk_to(desk)', jagt: 'walk_to(child_room())',
    umschauen: 'elif at(goal) and goal != desk', sitzt: 'sit()', runde: 'do_round(', sucht: 'walk_to(goal)', quietsch: 'walk_to(goal)', geht: 'walk_to(goal)', zurueck: 'walk_to(goal)'};
  Object.assign(KindWelt, {TAKT, NACHT_TAKTE, SICHT, FENSTER, TW, TH, WANDHOCH, RICHTUNG, KARTEN, SKRIPT, REGEL, bereite, weg, sieht});
  if (window.NachtWelt) Object.assign(NachtWelt.BONI, BONI);
  window.KindWelt = KindWelt;
})();
