/*
  gehirn.js – Nachtschicht: führt das Python-Programm des Geistes aus (Skulpt)

  NachtGehirn.pruefe(code)  → null oder {zeile, ch, text}: häufige Tippfehler mit Stelle für den Cursor
  NachtGehirn.lauf(code, W, {erlaubt: [namen], zeile(nr), fuehler(name, wert)})
      steuert die Welt W (welt.js) → Promise {fehler, zeile}. Am Programmende ist die Schicht vorbei.
      Es darf immer nur ein Programm laufen (Skulpt hat einen gemeinsamen Zustand).
  NachtGehirn.schnell(code, welt, erlaubt) → Promise {ende, buch, fehler, zeile}: ganze Schicht ohne Bild in Millisekunden.
      welt: Masche für NachtWelt ('azubi', 'runde') oder eine Funktion, die eine neue Welt liefert (z. B. () => new KindWelt({karte}))
  Hat die Welt argument(typ, werte), prüft sie selbst, was in den Klammern steht (Kinder-Stockwerke).
*/
(function () {
  'use strict';
  const MAX_ZEILEN = 4000;                            // Zeilen ohne einen einzigen Zug
  const ZUEGE = ['stomp', 'sweep', 'throw', 'brick', 'boo', 'rest', 'say', 'teleport', 'squeak', 'laugh', 'spin_head', 'wait'];
  const FUEHLER = ['player_distance', 'player_hearts', 'player_field', 'my_life', 'porter_distance', 'porter_sees_me', 'porter_room', 'my_room', 'porter_hearts'];
  const ALLE = ZUEGE.concat(FUEHLER);

  const intern = n => n === 'throw' ? 'throw_$rw$' : n;   // in JavaScript reserviert, Skulpt hängt das intern an

  const ohneText = z => z.replace(/(["'])(?:\\.|(?!\1).)*\1/g, m => '_'.repeat(m.length)).replace(/#.*$/, '');
  // Erst fragen, ob Python den Text übersetzen kann; nur wenn nicht, wird Zeile für Zeile nach dem Tippfehler gesucht.
  function pruefe(code) {
    const zeilen = code.split('\n');
    const nackt = new RegExp(`\\b(${ALLE.join('|')})\\b(?!\\s*[(\\w])`);
    for (let i = 0; i < zeilen.length; i++) {
      const m = nackt.exec(ohneText(zeilen[i]));
      if (m) return {zeile: i + 1, ch: m.index + m[1].length, text: `Nach ${m[1]} fehlen die Klammern ().`};
    }
    Sk.configure({output: () => {}, read: lies, __future__: Sk.python3});
    let err = null;
    try { Sk.compile(code, '<stdin>.py', 'exec', true); } catch (e) { err = e; }
    if (!err) return null;
    for (let i = 0; i < zeilen.length; i++) {
      const roh = ohneText(zeilen[i]), z = roh.trimEnd();
      if (!z.trim()) continue;
      const fehler = (ch, text) => ({zeile: i + 1, ch, text});
      if (/["']/.test(z)) return fehler(z.length, 'Hier fehlt ein Anführungszeichen.');
      const auf = (z.match(/\(/g) || []).length, zu = (z.match(/\)/g) || []).length;
      if (auf > zu) return fehler(/:$/.test(z) ? z.length - 1 : z.length, 'Hier fehlt eine Klammer zu.');
      if (zu > auf) return fehler(z.length, 'Hier ist eine Klammer zu viel.');
      const kopf = /^\s*(if|elif|while)\b(.*)$/.exec(z);
      if (kopf && /[^=!<>]=(?!=)/.test(kopf[2])) return fehler(z.search(/[^=!<>]=(?!=)/) + 2, 'Vergleichen geht mit zwei Gleichheitszeichen: ==');
      if (/^\s*(if|elif|else|while|for|def)\b/.test(z) && !/:/.test(z)) return fehler(z.length, 'Hier fehlt der Doppelpunkt.');
      if (/:$/.test(z)) {
        let j = i + 1; while (j < zeilen.length && !ohneText(zeilen[j]).trim()) j++;
        const ein = s => /^\s*/.exec(s)[0].length;
        if (j >= zeilen.length) return fehler(z.length, 'Nach dem Doppelpunkt kommt noch nichts. Was soll dann passieren?');
        if (ein(zeilen[j]) <= ein(zeilen[i])) return {zeile: j + 1, ch: ein(zeilen[j]), text: 'Diese Zeile muss eingerückt sein (Tab-Taste).'};
      }
    }
    const tb = err.traceback && err.traceback[0], nr = Math.max(1, Math.min(zeilen.length, tb && tb.lineno || 1));
    return {zeile: nr, ch: zeilen[nr - 1].length, text: deutsch(err)};
  }
  function deutsch(err, erlaubt) {
    const t = String(err && err.toString ? err.toString() : err).replace(/_\$rw\$/g, '').replace(/ on line \d+/, '');
    let m;
    if ((m = /NACHT:(.*)$/.exec(t))) return m[1];
    if ((m = /name '(\w+)' is not defined/.exec(t))) return ALLE.includes(m[1])
      ? `${m[1]}() gibt es in diesem Stockwerk noch nicht.` : `Was ist „${m[1]}“? Das kennt der Geist nicht. Vertippt?`;
    if (/Indent|unindent|indented block/i.test(t)) return 'Die Einrückung passt hier nicht.';
    if (/SyntaxError|bad input|bad token/.test(t)) return 'Diese Zeile versteht Python nicht. Schau auch auf die Zeile davor.';
    return t;
  }
  function lies(f) {
    if (Sk.builtinFiles === undefined || Sk.builtinFiles.files[f] === undefined) throw "File not found: '" + f + "'";
    return Sk.builtinFiles.files[f];
  }

  async function lauf(code, W, o = {}) {
    const erlaubt = o.erlaubt || ALLE;
    const st = {zeile: null, leer: 0, fehler: null};
    const stopp = () => new Sk.builtin.SystemExit('stopp');
    const klage = text => new Sk.builtin.ValueError('NACHT:' + text);
    const namen = {};
    erlaubt.forEach(n => {
      namen[intern(n)] = new Sk.builtin.func(function () {
        if (W.ende) throw stopp();
        const a = [...arguments].map(x => Sk.ffi.remapToJs(x));
        if (FUEHLER.includes(n)) {
          if (a.length) throw klage(`${n}() braucht nichts in den Klammern.`);
          const wert = W.fuehler[n]();
          if (o.fuehler) o.fuehler(n, wert);
          return typeof wert === 'boolean' ? (wert ? Sk.builtin.bool.true$ : Sk.builtin.bool.false$) : new Sk.builtin.int_(wert);
        }
        let wert = null;
        if (W.argument) {
          const r = W.argument(n, a.map((x, i) => typeof x === 'object' && x !== null ? new Sk.builtin.str(arguments[i]).v : x));
          if (r.fehler) throw klage(r.fehler);
          wert = r.wert;
        } else if (n === 'throw') {
          if (a.length !== 1 || typeof a[0] !== 'number' || !Number.isInteger(a[0]) || a[0] < 1 || a[0] > 9) throw klage(`${n}() braucht ein Feld von 1 bis 9, zum Beispiel ${n}(5).` + (a.length === 1 && typeof a[0] === 'number' ? ` Hier kam ${a[0]} heraus.` : ''));
          wert = a[0];
        } else if (n === 'say') {
          if (a.length !== 1) throw klage('say() braucht genau einen Text, zum Beispiel say("Buh!").');
          wert = (typeof a[0] === 'string' ? a[0] : new Sk.builtin.str(arguments[0]).v).slice(0, 80);
        } else if (a.length) throw klage(`${n}() braucht nichts in den Klammern.`);
        st.leer = 0;
        return Sk.misceval.promiseToSuspension(W.befehl(n, wert, st.zeile).then(() => { if (W.ende) throw stopp(); return Sk.builtin.none.none$; }));
      });
    });
    ALLE.forEach(n => { delete Sk.builtins[intern(n)]; });
    Sk.configure({output: () => {}, read: lies, __future__: Sk.python3, debugging: true, breakpoints: f => f === '<stdin>.py', execLimit: null});
    Object.assign(Sk.builtins, namen);
    const handler = {'Sk.debug': s => {
      let d = s;
      while (d.child && d.child.child) d = d.child;
      if (d.$filename !== '<stdin>.py' || !d.$lineno) return null;
      if (W.ende) throw stopp();
      st.zeile = d.$lineno;
      if (o.zeile) o.zeile(st.zeile);
      if (++st.leer > MAX_ZEILEN) { st.fehler = W.kind ? 'Das Kind denkt und denkt, aber es tut nichts. In der Schleife fehlt ein Befehl, zum Beispiel wait().' : 'Der Geist denkt und denkt, aber er tut nichts. In der Schleife fehlt ein Zug.'; throw stopp(); }
      return null;
    }};
    try {
      await Sk.misceval.asyncToPromise(() => Sk.importMainWithBody('<stdin>', false, code, true), handler);
    } catch (err) {
      if (!st.fehler && !W.ende) {
        st.fehler = deutsch(err, erlaubt);
        const tb = err && err.traceback && err.traceback[0];
        if (tb && tb.lineno) st.zeile = tb.lineno;
      }
    }
    if (st.fehler) return {fehler: st.fehler, zeile: st.zeile};
    W.programmEnde();
    return {fehler: null, zeile: null};
  }

  async function schnell(code, welt, erlaubt) {
    const W = typeof welt === 'function' ? welt() : new NachtWelt({art: welt});
    let erg = null;
    const l = lauf(code, W, {erlaubt}).then(r => { erg = r; if (r.fehler) W.abbrechen(); });
    let n = 0;
    while (!W.ende) {
      if (!W.wartet) { W.tick(); n = 0; } else if (++n % 50) await null; else await new Promise(r => setTimeout(r, 0));
    }
    await l;
    return {ende: W.ende, buch: W.buch, fehler: erg.fehler, zeile: erg.zeile};
  }
  window.NachtGehirn = {pruefe, lauf, schnell, ZUEGE, FUEHLER};
})();
