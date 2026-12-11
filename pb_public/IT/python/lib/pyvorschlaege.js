/* vibe learning – Python: Vorschläge beim Tippen für einen CodeMirror-Editor
 *
 * Braucht codemirror.min.js und codemirror-hint.js (+ codemirror-hint.css).
 *   PyVorschlaege.an(ed, () => boolean)   hängt die Vorschläge an den Editor; die Funktion sagt, ob sie gerade eingeschaltet sind
 * Tab übernimmt, ↑↓ wählt, Esc schließt, Enter = neue Zeile. Im Text einer Vorlage steht | für die Cursorstelle.
 * Genutzt vom Python-Editor (editor.html) und von den geführten Übungen (pykurs.js).
 */
(function () {
  'use strict';
  const VORSCHLAEGE = [
    ['while', 'while |:'], ['if', 'if |:'], ['elif', 'elif |:'], ['else', 'else:|'], ['for', 'for | in range():'],
    ['def', 'def |():'], ['return', 'return |'], ['import', 'import |'], ['from', 'from | import '], ['try', 'try:|'], ['except', 'except |:'],
    ['print', 'print(|)'], ['input', 'input("|")'], ['int', 'int(|)'], ['float', 'float(|)'], ['str', 'str(|)'], ['len', 'len(|)'],
    ['range', 'range(|)'], ['round', 'round(|)'], ['abs', 'abs(|)'], ['min', 'min(|)'], ['max', 'max(|)'], ['sum', 'sum(|)'], ['list', 'list(|)'],
    ['True', 'True|'], ['False', 'False|'], ['None', 'None|'], ['and', 'and |'], ['or', 'or |'], ['not', 'not |'], ['break', 'break|'],
    ['continue', 'continue|'], ['pass', 'pass|'], ['global', 'global |'], ['lambda', 'lambda |:']
  ];
  const PUNKT = {
    random: ['randint(|)', 'choice(|)', 'random()|', 'shuffle(|)', 'uniform(|)'],
    math: ['sqrt(|)', 'pi|', 'floor(|)', 'ceil(|)', 'pow(|)', 'e|'],
    time: ['sleep(|)', 'time()|'],
    '': ['append(|)', 'upper()|', 'lower()|', 'strip()|', 'split(|)', 'replace(|)', 'join(|)', 'count(|)', 'index(|)', 'insert(|)',
      'pop(|)', 'remove(|)', 'sort()|', 'startswith(|)', 'endswith(|)', 'format(|)', 'isdigit()|',
      'forward(|)', 'backward(|)', 'left(|)', 'right(|)', 'penup()|', 'pendown()|', 'color(|)', 'speed(|)', 'goto(|)', 'circle(|)']
  };
  // Anzeige in der Liste: Platzhalter als …, am Wortende ohne (True|, else:|)
  const anzeige = v => /[^\s("]\|$/.test(v) ? v.replace('|', '') : v.replace('|', '…');
  function einsetzen(cm, d, c){
    const i = c.vorlage.indexOf('|'), t = c.vorlage.replace('|', '');
    cm.replaceRange(t, d.from, d.to, 'complete');
    const pos = cm.indexFromPos(d.from) + (i < 0 ? t.length : i);
    cm.setCursor(cm.posFromIndex(pos));
  }
  function pyVorschlaege(cm){
    const cur = cm.getCursor(), zeile = cm.getLine(cur.line), vor = zeile.slice(0, cur.ch);
    const m = /([A-Za-z_][\w]*)?$/.exec(vor), wort = m[1] || '', von = cur.ch - wort.length;
    const punkt = /([A-Za-z_]\w*)?\.$/.exec(vor.slice(0, von));
    let liste = [];
    const passt = t => t.toLowerCase().startsWith(wort.toLowerCase()) && t !== wort;
    if (punkt){
      liste = (PUNKT[punkt[1]] || PUNKT['']).filter(v => passt(v.replace(/[(|].*$/, '')))
        .map(v => ({text: v.replace('|', ''), displayText: anzeige(v), vorlage: v, hint: einsetzen}));
    } else {
      if (wort.length < 2) return null;
      const seen = new Set();
      VORSCHLAEGE.forEach(([w, v]) => { if (passt(w)){ seen.add(w); liste.push({text: w, displayText: anzeige(v), vorlage: v, hint: einsetzen}); } });
      // Namen aus dem eigenen Programm (Variablen, Funktionen)
      const namen = new Set(cm.getValue().replace(/#.*$/gm, '').replace(/(["'])(?:\\.|(?!\1).)*\1/g, '').match(/[A-Za-z_]\w{2,}/g) || []);
      [...namen].sort().forEach(n => { if (passt(n) && !seen.has(n)) liste.push({text: n, vorlage: n + '|', hint: einsetzen}); });
    }
    if (!liste.length) return null;
    return {list: liste.slice(0, 30), from: CodeMirror.Pos(cur.line, von), to: cur};
  }
  window.PyVorschlaege = {
    an(ed, eingeschaltet){
      ed.on('inputRead', (cm, ch) => {
        if (!eingeschaltet() || cm.state.completionActive || ch.origin !== '+input') return;
        const t = ch.text.join('');
        if (!/^[\w.]$/.test(t)) return;
        const tok = cm.getTokenAt(cm.getCursor());
        if (/string|comment/.test(tok.type || '')) return;
        cm.showHint({hint: pyVorschlaege, completeSingle: false, closeCharacters: /[\s()\[\]{};:>,=+\-*\/]/,
          extraKeys: {Enter: (c, h) => { h.close(); return CodeMirror.Pass; }}});
      });
    }
  };
})();
