/*
  welt.js – Nachtschicht: Spielregeln (ohne Bild, ohne Python, ohne DOM)

  Eine Schicht dauert höchstens NACHT Sekunden (22:00 bis 6:00 Uhr). Der Geist in der Mitte führt das Programm aus und soll dem
  Azubi eine möglichst schlimme Nacht bereiten. Zwei Grenzen: Der Azubi muss überleben, der Geist darf nicht eingesaugt werden.
  Beides kostet alle Punkte. Nichts ist zufällig: Dasselbe Programm gibt immer dieselbe Nacht.

  Azubi     5 Herzen (Treffer: 1 Herz) und 100 Nerven. Nach einem Treffer liegt er kurz am Boden, dort trifft ihn kein Angriff
            (boo und say wirken trotzdem). Bei 0 Nerven bricht er zusammen, weint und fängt sich danach halb.
            Holt der Geist aus, bleibt er vor Schreck stehen: Was das Programm gemessen hat, gilt also noch beim Schlag.
            Nach stomp und boo hat er ANGST Sekunden Angst, hält Abstand und traut sich nicht zu saugen.
  Geist     100 Kraft. Angriffe kosten Kraft, rest füllt auf. In der Pause kommt der Azubi mit dem Staubsauger, außer er liegt oder hat Angst.
            Reicht die Kraft nicht, schläft der Geist ein und ist dran.
  Punkte    Treffer 100, Schreck 2 je Nerv, Spruch 20 (jeder Text nur einmal). Dasselbe hintereinander: jedes Mal die Hälfte.
            boo direkt nach rest wirkt doppelt. Dazu die BONI, jeder einmal je Schicht.
  Maschen   azubi  geht nah ran; nach stomp hält er Abstand, nach sweep kommt er wieder nah
            runde  dreht seine Runde: nah, links hinten, nah, rechts hinten (alle RUNDE s); nach stomp flieht er kurz
            kinder steht auf seinem Feld (place). Erwischt ihn das Kind auf dem Dreirad (child), kostet das 30 Nerven (nie halbiert),
                   er verschwindet und taucht gegenüber wieder auf: place = 10 - place. Bausteine (brick) bleiben liegen;
                   wer hineintritt, verliert ein Herz und liegt. Er saugt von jedem Feld aus.
            mensch wird mit Tasten gesteuert (versteckter Testmodus), W.tick({x, y, saugen})
  SKRIPT[masche] ist dasselbe Verhalten als lesbares Python für die Schüler. Wer wunsch(), schlag() oder tick() ändert, pflegt es mit.
  W.p.regel sagt, welcher Zweig von „Wohin er geht“ gerade gilt (boden, ausholen, angst, pause, platz), für die Markierung im Skript.

  const W = new NachtWelt({art, beiEreignis(typ, daten)})
    W.tick()                   ein Schritt (NachtWelt.SCHRITT s)
    W.wartet                   true: Der Geist braucht den nächsten Befehl, solange steht die Welt still
    W.befehl(typ, wert, zeile) → Promise, erfüllt, wenn der Zug vorbei ist
    W.programmEnde()           Programm durch: Der Geist verschwindet in der Wand, die Schicht ist vorbei
    W.fuehler.<name>()         Werte für das Programm (player_distance …)
    W.ende                     null oder {wer: 'weg' | 'morgen' | 'tot' | 'eingesaugt' | 'abbruch', gut, punkte, roh, boni: [id], …}
    W.buch                     Schichtbuch: [{uhr, zeile, befehl, text, punkte}]
  Ereignisse: ansage, schlag, treffer, puff, auftauchen, steine, schreck, sagt, punkte, bonus, sturz, heult, schlaf, ende

  Längen in Bildpunkten der Bühne; SCHRITTWEITE Punkte = 1 „Schritt“. Die Höhe ist perspektivisch gestaucht (SCHRAEG).
*/
(function () {
  'use strict';
  const SCHRITT = 1 / 60, NACHT = 45, SCHRITTWEITE = 24, SCHRAEG = 0.75, RUNDE = 2.6;
  const NAH = 3.5 * SCHRITTWEITE;                     // Grenze zwischen nah (stomp) und fern (sweep)
  const FELD = {x: 160, y: 172, w: 440, h: 192};      // begehbare Fläche
  const MITTE = {x: 380, y: 262}, TUER = {x: 380, y: 318};       // Startplatz des Azubis, schon nah dran
  const SAUGWEITE = 100, SAUGKRAFT = 34, LEBEN = 100, HERZEN = 5, NERVEN = 100, ERHOLUNG = 36, SCHWACH = 20, ANGST = 3.2;
  // Dauer in s: ansage (er ahnt etwas), danach nachklang; kraft = Kosten
  const ZUG = {
    stomp: {ansage: 0.9, nach: 0.5, kraft: 14}, sweep: {ansage: 0.9, nach: 0.5, kraft: 14}, throw: {ansage: 1.0, nach: 0.4, kraft: 10},
    boo: {ansage: 0.5, nach: 0.7, kraft: 10}, child: {ansage: 0.9, nach: 0.5, kraft: 12}, brick: {ansage: 0, nach: 0.5, kraft: 6}, say: {ansage: 0, nach: 0.8, kraft: 3}, rest: {ansage: 0, nach: 2.2, kraft: 0}
  };
  const BONI = {
    fast: {name: 'Fast umgebracht', text: 'Feierabend mit genau 1 Herz', punkte: 500},
    koerper: {name: 'Schwere Körperverletzung', text: '3 Treffer in einer Schicht', punkte: 300},
    emo: {name: 'Emotional Damage', text: 'boo() direkt nach einer Pause', punkte: 250},
    trauma: {name: 'Traumatisiert', text: 'Nerven auf 0', punkte: 400},
    ansage: {name: 'Mit Ansage', text: 'Treffer direkt nach say()', punkte: 200},
    loch: {name: 'Auf dem letzten Loch', text: `Geist entkommt mit höchstens ${SCHWACH} Kraft`, punkte: 250},
    ueber: {name: 'Überstunden', text: 'bis 6 Uhr durchspuken', punkte: 300},
    stolper: {name: 'Stolperfalle', text: 'Er fällt über einen Koffer, der daneben ging', punkte: 250},
    alles: {name: 'Das volle Programm', text: 'stomp(), sweep() und throw() treffen', punkte: 300},
    kette: {name: 'Kettenreaktion', text: 'Er taucht auf und steht gleich in Bausteinen', punkte: 300},
    wo: {name: 'Wo bin ich?', text: '8-mal verschwunden', punkte: 250}
  };

  const FELDZUG = ['throw', 'child', 'brick'];          // Züge mit einem Feld 1–9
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

  const mitte = nr => { const f = feldRechteck(nr); return {x: f.x + f.w / 2, y: f.y + f.h / 2}; };

  class NachtWelt {
    constructor(o = {}) {
      this.art = o.art || 'azubi';
      this.melde = o.beiEreignis || (() => {});
      this.t = 0; this.ende = null; this.endeT = 0; this.punkte = 0; this.boni = [];
      this.aktion = null; this.schlaeft = false; this.buch = []; this.koffer = [];
      this.vorher = null; this.kette = {typ: null, n: 0}; this.gesagt = new Set(); this.getroffen = {stomp: 0, sweep: 0, throw: 0, child: 0, brick: 0};
      this.steine = []; this.verschwunden = 0; this.aufgetaucht = -9;
      this.g = {x: MITTE.x, y: MITTE.y, leben: LEBEN, gesaugt: false};
      // unten: null oder {art: 'liegt' | 'heult' | 'starr', t: Restzeit}
      this.p = {x: TUER.x, y: TUER.y, vx: 0, vy: 0, herzen: HERZEN, nerven: NERVEN, unten: null, saugt: false, blick: -Math.PI / 2, weg: 0, lust: 'nah', flieht: 0};
      if (this.art === 'kinder') { this.p.platz = 3; Object.assign(this.p, mitte(3)); this.p.blick = Math.PI / 2; }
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
    get holtAus() { const a = this.aktion; return !!a && !a.geschlagen && ZUG[a.typ].ansage > 0; }
    get amBoden() { return !!this.p.unten && this.p.unten.art !== 'starr'; }
    uhr() {
      const m = 22 * 60 + Math.min(1, this.t / NACHT) * 480;
      return `${Math.floor(m / 60) % 24}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
    }
    notiz(text, punkte = 0) {
      const a = this.aktion || {};
      this.buch.push({uhr: this.uhr(), zeile: a.zeile || null, befehl: a.befehl || '', text, punkte});
    }
    zaehle(n) { n = Math.round(n); this.punkte += n; if (n) this.melde('punkte', {n, x: this.p.x, y: this.p.y}); return n; }
    bonus(id) {
      if (this.boni.includes(id)) return;
      this.boni.push(id); this.punkte += BONI[id].punkte;
      this.melde('bonus', Object.assign({id}, BONI[id]));
    }
    befehl(typ, wert, zeile) {
      if (this.ende) return Promise.resolve();
      return new Promise(fertig => {
        const befehl = typ + '(' + (FELDZUG.includes(typ) ? wert : typ === 'say' ? JSON.stringify(wert) : '') + ')', kraft = ZUG[typ].kraft;
        const a = {typ, wert, zeile, befehl, t: 0, geschlagen: false, lebenVorher: this.g.leben, fertig};
        if (kraft && this.g.leben <= kraft) {          // zu schwach: Er schläft mitten in der Arbeit ein
          this.aktion = a; this.notiz('Keine Kraft mehr. Der Geist schläft ein.'); this.aktion = null;
          this.schlaeft = true; this.schlafFertig = fertig; return this.melde('schlaf');
        }
        this.g.leben -= kraft; this.aktion = a;
        if (typ === 'say') { this.melde('sagt', a); this.spruch(a); }
        else if (typ === 'brick') this.baue(a);
        else this.melde('ansage', a);
      });
    }
    programmEnde() { if (!this.ende) this.beende('weg'); }
    // Dasselbe hintereinander bringt jedes Mal nur noch die Hälfte. Pausen unterbrechen die Kette nicht.
    abnutzung(typ) { if (this.kette.typ === typ) this.kette.n++; else this.kette = {typ, n: 0}; return Math.pow(0.5, this.kette.n); }
    nerv(n) {                                         // → wie viele Nerven es wirklich gekostet hat
      const p = this.p;
      if (p.unten && p.unten.art === 'heult') return 0;
      n = Math.min(n, p.nerven); p.nerven -= n;
      if (p.nerven <= 0.01) { p.nerven = 0; p.unten = {art: 'heult', t: 3.2, dauer: 3.2}; p.vx = p.vy = 0; this.melde('heult'); this.bonus('trauma'); }
      return n;
    }
    spruch(a) {
      if (this.gesagt.has(a.wert)) return this.notiz('Den Spruch kennt er schon.');
      this.gesagt.add(a.wert);
      const pkt = this.zaehle(20 * this.abnutzung('say')); this.nerv(5); this.notiz('Das sitzt.', pkt); this.melde('gekraenkt');
    }
    baue(a) {                                         // Bausteine fallen auf ein Feld und bleiben dort liegen
      const q = Object.assign(mitte(a.wert), {feld: a.wert, t: this.t}); q.scharf = this.p.unten && this.p.unten.art === 'weg' || abstand(this.p, q) >= 40;
      this.steine = this.steine.filter(x => x.feld !== a.wert).concat(q);
      this.melde('steine', q);
      this.notiz(q.scharf ? `Bausteine liegen auf Feld ${a.wert}.` : `Bausteine auf Feld ${a.wert}. Er sieht sie fallen und bleibt stehen. Liegen bleiben sie trotzdem.`);
    }
    autsch(typ, text) {                               // gemeinsamer Teil eines Treffers; → true, wenn er tot ist
      const p = this.p; p.herzen--; this.getroffen[typ]++;
      const pkt = this.zaehle(100 * this.abnutzung(typ));
      this.notiz(`${text} Noch ${p.herzen} ${p.herzen === 1 ? 'Herz' : 'Herzen'}.`, pkt);
      this.melde('treffer', {typ, herzen: p.herzen, x: p.x, y: p.y});
      if (p.herzen <= 0) { this.beende('tot'); return true; }
      if (this.vorher === 'say' && typ !== 'brick') this.bonus('ansage');
      const g = this.getroffen;
      if (g.stomp + g.sweep + g.throw + g.child + g.brick === 3) this.bonus('koerper');
      if (g.stomp && g.sweep && g.throw) this.bonus('alles');
      this.nerv(8);
      return false;
    }
    trifft(a) {
      const d = abstand(this.p, this.g);
      if (a.typ === 'stomp') return d < NAH;
      if (a.typ === 'sweep') return d >= NAH;
      return feldNr(this.p) === a.wert;
    }
    schlag(a) {
      const p = this.p, s = this.schritte();
      if (a.typ === 'boo') {
        this.melde('schlag', {typ: 'boo', treffer: true});
        if (p.unten && p.unten.art === 'heult') return this.notiz('Er weint schon. Mehr geht gerade nicht.');
        const still = this.vorher === 'rest', n = this.nerv(25 * (still ? 2 : 1) * this.abnutzung('boo')), pkt = this.zaehle(n * 2);
        this.notiz(`${still ? 'Aus der Stille! ' : ''}Das kostet ${Math.round(n)} Nerven.`, pkt);
        p.flieht = Math.max(p.flieht, ANGST);
        if (!p.unten && n >= 20) p.unten = {art: 'starr', t: still ? 1.6 : 0.8, dauer: 1.6};
        this.melde('schreck', {stark: still, x: p.x, y: p.y});
        if (still) this.bonus('emo');
        return;
      }
      if (a.typ === 'child') {                        // trifft auch, wenn er liegt oder weint, nur nicht, wenn er weg ist
        const drin = !(p.unten && p.unten.art === 'weg') && feldNr(p) === a.wert;
        this.melde('schlag', {typ: 'child', wert: a.wert, treffer: drin});
        if (!drin) return this.notiz(p.unten ? 'Daneben. Er ist gerade nicht da.' : `Daneben, er steht auf Feld ${feldNr(p)}.`);
        const n = this.nerv(30), pkt = this.zaehle(n * 2);
        if (p.nerven <= 0) p.nerven = 50;                // weint nur kurz, dann PUFF
        p.unten = {art: 'weg', t: 0.9, dauer: 0.9}; p.vx = p.vy = 0; p.flieht = ANGST; this.verschwunden++;
        this.notiz(`Das Kind erwischt ihn! ${Math.round(n)} Nerven, dann PUFF.`, pkt);
        this.melde('schreck', {stark: true, x: p.x, y: p.y}); this.melde('puff', {x: p.x, y: p.y});
        if (this.vorher === 'say') this.bonus('ansage');
        if (this.verschwunden === 8) this.bonus('wo');
        return;
      }
      const drin = this.trifft(a) && !this.amBoden;
      this.melde('schlag', {typ: a.typ, wert: a.wert, treffer: drin});
      if (!drin) {
        if (a.typ === 'throw') { const f = feldRechteck(a.wert); this.koffer = this.koffer.filter(k => k.feld !== a.wert).concat({feld: a.wert, x: f.x + f.w / 2, y: f.y + f.h / 2}); }
        return this.notiz(this.amBoden ? 'Daneben. Er liegt schon am Boden.'
          : a.typ === 'throw' ? `Daneben, er war auf Feld ${feldNr(p)}. Der Koffer bleibt liegen.`
          : a.typ === 'stomp' ? `Daneben. Zu weit weg (Abstand ${s}).` : `Daneben. Zu nah dran (Abstand ${s}).`);
      }
      p.herzen--; this.getroffen[a.typ]++;
      const w = Math.atan2(p.y - this.g.y, p.x - this.g.x), k = a.typ === 'sweep' ? -150 : 260;
      p.vx = Math.cos(w) * k; p.vy = Math.sin(w) * k * SCHRAEG; p.unten = {art: 'liegt', t: 1.7, dauer: 1.7};
      if (a.typ === 'stomp') { p.lust = 'fern'; p.flieht = ANGST; } else if (a.typ === 'sweep') p.lust = 'nah';
      const pkt = this.zaehle(100 * this.abnutzung(a.typ));
      this.notiz(`Treffer! Noch ${p.herzen} ${p.herzen === 1 ? 'Herz' : 'Herzen'}.`, pkt);
      this.melde('treffer', {typ: a.typ, herzen: p.herzen, x: p.x, y: p.y});
      if (p.herzen <= 0) return this.beende('tot');
      if (this.vorher === 'say') this.bonus('ansage');
      const g = this.getroffen;
      if (g.stomp + g.sweep + g.throw === 3) this.bonus('koerper');
      if (g.stomp && g.sweep && g.throw) this.bonus('alles');
      this.nerv(8);
    }
    beende(wer) {
      if (this.ende) return;
      const p = this.p, l = this.g.leben, gut = wer === 'weg' || wer === 'morgen';
      if (gut) { if (p.herzen === 1) this.bonus('fast'); if (l <= SCHWACH) this.bonus('loch'); if (wer === 'morgen') this.bonus('ueber'); }
      this.ende = {wer, gut, punkte: gut ? this.punkte : 0, roh: this.punkte, boni: this.boni.slice(), herzen: p.herzen, nerven: Math.ceil(p.nerven), leben: Math.ceil(l), t: this.t};
      p.saugt = false; this.g.gesaugt = false;
      this.freigeben();
      this.melde('ende', this.ende);
    }
    freigeben() { const a = this.aktion, s = this.schlafFertig; this.aktion = null; this.schlafFertig = null; if (a) { this.vorher = a.typ; a.fertig(); } if (s) s(); }
    abbrechen() { this.ende = this.ende || {wer: 'abbruch', gut: false, punkte: 0, roh: 0, boni: []}; this.freigeben(); }

    wunsch() {                                        // wohin der Azubi will
      const p = this.p, g = this.g;
      p.regel = p.unten ? (p.unten.art === 'starr' ? 'ausholen' : 'boden') : this.holtAus ? 'ausholen' : p.flieht ? 'angst' : this.offen ? 'pause' : 'platz';
      if (p.unten || this.holtAus) return {x: 0, y: 0, saugen: false};
      if (this.art === 'kinder') {                     // bleibt auf seinem Feld; der Schlauch reicht überallhin
        if (p.flieht) return {x: 0, y: 0, saugen: false};
        if (this.offen) return {x: 0, y: 0, saugen: true};
        const z = mitte(p.platz), zx = z.x - p.x, zy = z.y - p.y, l = Math.hypot(zx, zy);
        return {x: l > 3 ? zx / l : 0, y: l > 3 ? zy / l : 0, saugen: false};
      }
      let nah = p.lust === 'nah', seite = p.x >= g.x ? 1 : -1;
      if (this.art === 'runde') { const ph = Math.floor(this.t / RUNDE) % 4; nah = ph % 2 === 0; if (!p.flieht) seite = ph === 1 ? -1 : 1; }
      if (this.offen) nah = true;
      if (p.flieht) nah = false;
      const dx = p.x - g.x, dy = (p.y - g.y) / SCHRAEG, d = Math.hypot(dx, dy) || 1, soll = 55;
      // fern: quer ausweichen, weil oben und unten zu wenig Platz ist; auf die andere Seite geht es vorne um den Geist herum
      let ziel = nah ? {x: g.x + dx / d * soll, y: g.y + dy / d * soll * SCHRAEG} : {x: g.x + seite * 150, y: g.y + 20};
      if (!nah && (p.x - g.x) * seite < -20) ziel = {x: g.x, y: g.y + 72};
      const zx = ziel.x - p.x, zy = ziel.y - p.y, z = Math.hypot(zx, zy);
      return {x: z > 3 ? zx / z : 0, y: z > 3 ? zy / z : 0, saugen: this.offen && !p.flieht && d < SAUGWEITE - 5};
    }
    steuer(e = {}) {                                   // Testmodus: Tasten statt Masche
      const p = this.p; p.regel = '';
      if (p.unten) return {x: 0, y: 0, saugen: false};
      return {x: e.x || 0, y: e.y || 0, saugen: !!e.saugen && this.offen && abstand(p, this.g) < SAUGWEITE};
    }
    tick(eingabe) {
      const dt = SCHRITT, p = this.p, g = this.g;
      if (this.ende) { this.endeT += dt; return; }
      if (this.wartet) return;
      this.t += dt;
      // Azubi
      p.flieht = Math.max(0, p.flieht - dt);
      if (p.unten && (p.unten.t -= dt) <= 0) {
        if (p.unten.art === 'heult') p.nerven = 50;
        if (p.unten.art === 'weg') { p.platz = 10 - p.platz; Object.assign(p, mitte(p.platz)); this.aufgetaucht = this.t; this.melde('auftauchen', {x: p.x, y: p.y}); }
        p.unten = null;
      }
      const e = this.art === 'mensch' ? this.steuer(eingabe) : this.wunsch(), l = Math.hypot(e.x, e.y); if (l > 1) { e.x /= l; e.y /= l; }
      const v = (p.herzen <= 2 ? 100 : 115) * (e.saugen ? 0.6 : 1), weich = Math.min(1, dt * (p.unten ? 6 : 12));
      p.vx += (e.x * v - p.vx) * weich; p.vy += (e.y * v * 0.85 - p.vy) * weich;
      p.x = klemme(p.x + p.vx * dt, FELD.x, FELD.x + FELD.w); p.y = klemme(p.y + p.vy * dt, FELD.y, FELD.y + FELD.h);
      const d = abstand(p, g);
      if (d < 34) { const w = Math.atan2((p.y - g.y) / SCHRAEG, p.x - g.x || 0.01); p.x = g.x + Math.cos(w) * 34; p.y = g.y + Math.sin(w) * 34 * SCHRAEG; }
      p.weg += Math.hypot(p.vx, p.vy) * dt; p.saugt = e.saugen;
      if (p.saugt) p.blick = Math.atan2(g.y - 14 - p.y, g.x - p.x); else if (Math.hypot(e.x, e.y) > 0.1) p.blick = Math.atan2(e.y, e.x);
      // in Bausteine treten: nur in solche, die schon lagen, als er kam
      this.steine.forEach(q => { if (!q.scharf && abstand(p, q) >= 40) q.scharf = true; });
      if (!p.unten) {
        const q = this.steine.find(x => x.scharf && abstand(p, x) < 30);
        if (q) {
          this.steine = this.steine.filter(x => x !== q); p.unten = {art: 'liegt', t: 1.5, dauer: 1.5}; p.vx = p.vy = 0;
          const frisch = this.t - this.aufgetaucht < 0.2, a = this.aktion; this.aktion = null;
          const tot = this.autsch('brick', `Er tritt in die Bausteine auf Feld ${q.feld}!`);
          if (tot) { this.aktion = a; this.freigeben(); return; }
          this.aktion = a;
          if (frisch) this.bonus('kette');
        }
      }
      // über einen liegenden Koffer fallen
      if (!p.unten) {
        const k = this.koffer.find(q => abstand(p, q) < 26);
        if (k) {
          this.koffer = this.koffer.filter(q => q !== k); p.unten = {art: 'liegt', t: 1.5, dauer: 1.5}; p.vx *= 1.6; p.vy *= 1.6;
          this.melde('sturz', {x: p.x, y: p.y}); const pkt = this.zaehle(60), a = this.aktion; this.aktion = null; this.notiz(`Er fällt über den Koffer auf Feld ${k.feld}.`, pkt); this.aktion = a;
          this.bonus('stolper'); this.nerv(8);
        }
      }
      g.gesaugt = p.saugt && (d < SAUGWEITE || this.art === 'kinder');
      if (g.gesaugt) { g.leben = Math.max(0, g.leben - SAUGKRAFT * dt); if (g.leben <= 0) { if (this.aktion) this.notiz('Eingesaugt! In der Pause war er weder am Boden noch verängstigt.'); return this.beende('eingesaugt'); } }
      // Zug des Geistes
      const a = this.aktion;
      if (a) {
        const z = ZUG[a.typ];
        a.t += dt; a.ansage = z.ansage ? Math.min(1, a.t / z.ansage) : 1;
        if (a.typ === 'rest') { g.leben = Math.min(LEBEN, g.leben + ERHOLUNG * dt / z.nach); if (g.gesaugt) a.gesaugt = (a.gesaugt || 0) + SAUGKRAFT * dt; }
        if (z.ansage && !a.geschlagen && a.t >= z.ansage) { a.geschlagen = true; this.schlag(a); if (this.ende) return; }
        if (a.t >= z.ansage + z.nach) {
          if (a.typ === 'rest') this.notiz(a.gesaugt ? `Pause. Der Staubsauger zieht ${Math.round(a.gesaugt)} Kraft ab.` : 'Pause. Er traut sich nicht heran.');
          this.freigeben();
        }
      }
      if (this.t >= NACHT) this.beende('morgen');
    }
  }
  Object.assign(NachtWelt, {FELDZUG, mitte, SCHRITT, NACHT, SCHRITTWEITE, SCHRAEG, NAH, FELD, MITTE, TUER, SAUGWEITE, LEBEN, HERZEN, NERVEN, SCHWACH, ZUG, BONI, abstand, feldNr, feldRechteck});
  // Das Verhalten des Azubis zum Lesen. Muss zu wunsch(), schlag(), nerv() und tick() passen.
  const KOPF = {
    azubi: `place = "near"              # sein Lieblingsplatz: "near" (nah) oder "far" (weit weg)`,
    runde: `# Er dreht eine Runde. Alle 2,6 Sekunden will er woanders hin:
# "near", "far left", "near", "far right", dann wieder von vorn.`
  };
  const KOPFZEILEN = `# So denkt der Azubi. Das Programm läuft 60-mal pro Sekunde.
# Er ändert nie etwas daran. Wer es liest, weiß, was er tut.
hearts = 5
nerves = 100`;
  const SCHRECK = `    # ---------- Wenn der Geist "Buh" macht ----------
    if boo_heard() and not crying():
        lost = 25
        if ghost_rested_before():   # vorher Stille (rest)
            lost = lost * 2
        for i in range(boos_in_a_row()):   # boo nach boo, Pausen dazwischen zählen nicht
            lost = lost / 2
        nerves = nerves - lost
        scared(3.2)
        if lost >= 20 and not on_floor():
            freeze(1.6)           # ohne Stille davor nur 0.8 s

    if said_something_new():      # jeder Spruch wirkt nur einmal
        nerves = nerves - 5`;
  const HEULEN = `    if nerves <= 0:
        cry(3.2)                  # weint am Boden, danach:
        nerves = 50`;
  const SKRIPT = {};
  ['azubi', 'runde'].forEach(m => { SKRIPT[m] = `${KOPFZEILEN}
${KOPF[m]}

while True:
    # ---------- Wenn ihn ein Angriff trifft ----------
    if hit():                     # stomp, sweep oder throw
        hearts = hearts - 1
        nerves = nerves - 8
        lie_down(1.7)             # 1,7 s am Boden: Dort trifft ihn kein Angriff
        if hit_by("stomp"):
            scared(3.2)${m === 'azubi' ? `
            place = "far"
        elif hit_by("sweep"):
            place = "near"` : ''}

${SCHRECK}
    if stumbled_over_suitcase():  # Koffer, die daneben gingen, bleiben liegen
        lie_down(1.5)
        nerves = nerves - 8
${HEULEN}

    # ---------- Wohin er geht ----------
    speed = 115
    if hearts <= 2:
        speed = 100               # er humpelt
    if on_floor():                # liegt oder weint
        stand_still()
    elif ghost_winds_up() or frozen():   # Geist holt aus
        stand_still()             # vor Schreck wie angewurzelt
    elif is_scared():
        walk_to("far")            # zur Seite, auf der er gerade ist
    elif ghost_rests():
        walk_to("near")
        vacuum()                  # saugt, sobald er nah genug ist (dabei langsamer)
    else:
        walk_to(${m === 'azubi' ? 'place' : 'next_place_of_round()'})
`; });
  SKRIPT.kinder = `${KOPFZEILEN}
place = 3                     # sein Feld

while True:
    # ---------- Das Kind auf dem Dreirad ----------
    if child_on_my_field():       # egal ob er steht, liegt oder weint
        nerves = nerves - 30      # das Kind wird ihm nie langweilig
        if nerves <= 0:
            nerves = 50           # kein Weinen, keine Zeit
        scared(3.2)
        vanish(0.9)               # PUFF! 0,9 s ist er weg
        place = 10 - place        # ... und taucht gegenüber auf
        appear_on(place)

    # ---------- Bausteine ----------
    if steps_on_bricks():         # nur in Bausteine, die schon lagen, als er kam
        hearts = hearts - 1
        nerves = nerves - 8
        lie_down(1.5)

${SCHRECK}
${HEULEN}

    # ---------- Wohin er geht ----------
    if on_floor() or vanished():  # liegt, weint oder ist weg
        stand_still()
    elif ghost_winds_up() or frozen():   # Geist holt aus
        stand_still()             # vor Schreck wie angewurzelt
    elif is_scared():
        stand_still()             # zittert und traut sich nichts
    elif ghost_rests():
        vacuum()                  # langer Schlauch: reicht von jedem Feld
    else:
        walk_to(place)            # in die Mitte seines Feldes
`;
  // Zeile im Skript je Zweig von „Wohin er geht“
  const REGEL = {boden: 'if on_floor()', ausholen: 'elif ghost_winds_up()', angst: 'elif is_scared():', pause: 'elif ghost_rests():', platz: 'else:'};   // jeweils das letzte Vorkommen
  Object.assign(NachtWelt, {SKRIPT, REGEL});
  window.NachtWelt = NachtWelt;
})();
