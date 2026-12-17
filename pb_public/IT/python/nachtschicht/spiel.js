/*
  spiel.js – Nachtschicht: Ablauf und Oberfläche (Titel → Aufzug → Gehirn schreiben → Kampf → Ergebnis)

  NachtSpiel.start({stockwerke, befehle})   baut alles in <div id="ns">; die Stockwerke (Level) stehen als Daten in der Seite:
    {id, nr, titel, thema, fertig: false}                        gesperrte Taste im Aufzug
    {id, nr, titel, thema, raum, auftrag, gegner: [{art, name, text}], befehle: [...], start, fest, tipps, intro}
      gegner   Portiere mit einer Masche (welt.js), bei nur einem zusätzlich knopf: Text der Starttaste. Geschafft, wenn dasselbe Programm bei allen ein FAST! schafft.
      fest     so viele Zeilen am Anfang sind gesperrt (der graue Rahmen)
      intro    {code, titel, text}: Kampf beim allerersten Mal, bevor man Code sieht
  Gespeichert werden je Stockwerk Code, Name des Geistes, FASTs und „geschafft“ (Schlüssel pynacht-…).
  window.NACHT: Zugriff für Tests.
*/
(function () {
  'use strict';
  const $ = s => document.querySelector(s), P = 'pynacht-';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const ls = {
    get(k) { try { return localStorage.getItem(P + k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(P + k, v); } catch (e) {} if (window.TrainerSync) TrainerSync.changed(); }
  };
  const warte = ms => new Promise(r => setTimeout(r, ms));
  const GERUEST = `
<canvas id="buehne" role="img" aria-label="Hotel von oben: Geist und Nachtportier"></canvas>
<div class="hud" id="hud" hidden>
  <div><div class="wer" id="hPortier"></div><div class="herzen" id="hHerzen"></div></div>
  <div class="mitte"><div class="uhr" id="hUhr">22:00</div></div>
  <div class="rechts"><div class="wer" id="hGeist"></div><div class="leben" id="hLeben"><i></i></div></div>
</div>
<div class="blase" id="blase" hidden></div>
<div class="banner" id="banner" hidden></div>
<div class="hilfe" id="hilfe" hidden></div>
<div class="ecke" id="ecke" hidden><button class="knopf klein" id="bTempo" type="button" aria-pressed="false">⏩ Schneller</button><button class="knopf klein" id="bAbbruch" type="button">Abbrechen</button></div>
<div class="ergebnis" id="ergebnis" aria-live="polite" hidden></div>
<aside class="akte" id="akte" aria-label="Gehirn des Geistes">
  <div class="kopf"><button class="knopf klein" id="bAufzug" type="button">🛎 Aufzug</button><span class="sp"></span><span id="fasts"></span></div>
  <label class="name">Gehirn von <input id="name" maxlength="22" placeholder="Wie heißt dein Geist?" autocomplete="off" spellcheck="false"></label>
  <div class="auftrag" id="auftrag"></div>
  <div class="ed"><textarea id="code"></textarea></div>
  <div id="meld" aria-live="polite"></div>
  <div class="leiste"><button class="knopf haupt" id="bTest" type="button" title="Strg + Enter"></button><button class="knopf" id="bSelbst" type="button">🎮 Selbst kämpfen</button></div>
  <div class="zuege" id="zuege"></div>
  <div class="leiste"><button class="knopf klein" id="bTipp" type="button">Tipp</button><button class="knopf klein" id="bReset" type="button">Code zurücksetzen</button></div>
  <div id="tipps"></div><div class="buch" id="buch"></div>
</aside>
<section class="schirm" id="titel">
  <h1>NACHT<i>SCH</i>ICHT</h1>
  <p>Im Hotel spukt es. Du programmierst den Geist.<br>Jemand anderes muss ihn mit dem Staubsauger fangen.</p>
  <button class="knopf haupt" id="bStart" type="button">Schicht beginnen</button>
  <div class="schalter"><label><input type="checkbox" id="sTon"> Ton</label><label><input type="checkbox" id="sRuhig"> Ruhiges Bild</label><label><input type="checkbox" id="sLangsam"> Gemütlich kämpfen</label></div>
</section>
<section class="schirm" id="aufzug" hidden><p>Welches Stockwerk?</p><div class="tafel" id="tafel"></div><button class="knopf klein" id="bTitel" type="button">Zurück</button></section>`;

  function start({stockwerke, befehle}) {
    const ns = $('#ns'); ns.innerHTML = GERUEST; ns.tabIndex = -1; ns.classList.add('ohne-akte');
    const B = NachtBild.erzeugen($('#buehne'));
    let L = null, W = new NachtWelt({art: 'nah'}), kampf = null, tempo = 1, zeigerZiel = null, markiert = [], rechnung = null, blaseBis = 0, geladen = false;
    const tasten = new Set();

    /* ---------- Einstellungen ---------- */
    const ruhig = ls.get('ruhig');
    $('#sRuhig').checked = ruhig === null ? matchMedia('(prefers-reduced-motion: reduce)').matches : ruhig === '1';
    $('#sLangsam').checked = ls.get('langsam') === '1'; B.ruhig = $('#sRuhig').checked;
    $('#sRuhig').onchange = e => { B.ruhig = e.target.checked; ls.set('ruhig', B.ruhig ? '1' : '0'); };
    $('#sLangsam').onchange = e => ls.set('langsam', e.target.checked ? '1' : '0');
    $('#sTon').onchange = e => { NachtTon.an(e.target.checked); NachtTon.spiele('ping'); };

    /* ---------- Editor ---------- */
    const ed = CodeMirror.fromTextArea($('#code'), {
      mode: {name: 'python', version: 3}, lineNumbers: true, indentUnit: 4, tabSize: 4, indentWithTabs: false, lineWrapping: true,
      extraKeys: {Tab: cm => cm.somethingSelected() ? cm.indentSelection('add') : cm.replaceSelection('    ', 'end'), 'Shift-Tab': cm => cm.indentSelection('subtract'), 'Ctrl-Enter': () => testen(), 'Cmd-Enter': () => testen()}
    });
    ed.getInputField().setAttribute('aria-label', 'Python-Programm des Geistes');
    ed.on('change', () => { if (geladen && !kampf) { ls.set('code-' + L.id, ed.getValue()); markiere(); meldung(''); } });
    function markiere(nr, klasse) {
      markiert.forEach(([h, k]) => ed.removeLineClass(h, 'background', k)); markiert = [];
      if (nr && nr <= ed.lineCount()) { const h = ed.getLineHandle(nr - 1); ed.addLineClass(h, 'background', klasse); markiert.push([h, klasse]); if (klasse !== 'z-aktiv') ed.scrollIntoView({line: nr - 1, ch: 0}, 30); }
    }
    const meldung = html => { $('#meld').innerHTML = html ? `<div class="meld">${html}</div>` : ''; };
    function setzeCode(text) {
      geladen = false; ed.setValue(text); ed.clearHistory();
      for (let i = 0; i < (L.fest || 0); i++) { ed.addLineClass(i, 'background', 'z-fest'); ed.addLineClass(i, 'text', 't-fest'); }
      if (L.fest) ed.markText({line: 0, ch: 0}, {line: L.fest - 1, ch: ed.getLine(L.fest - 1).length}, {readOnly: true, inclusiveLeft: true});
      geladen = true;
    }
    function einfuegen(n) {                                  // Klick auf einen Befehl
      if (kampf) return;
      const b = befehle[n], cur = ed.getCursor(), zeile = ed.getLine(cur.line);
      if (cur.line < (L.fest || 0)) ed.setCursor({line: ed.lineCount() - 1});
      if (b.wert) ed.replaceSelection(b.setz || n + '()');
      else if (ed.getLine(ed.getCursor().line).trim()) { ed.execCommand('goLineEnd'); ed.execCommand('newlineAndIndent'); ed.replaceSelection(b.setz || n + '()'); }
      else ed.replaceSelection((zeile || ed.getCursor().ch ? '' : einzug(ed.getCursor().line)) + (b.setz || n + '()'));
      ed.focus();
    }
    function einzug(nr) { for (let i = nr - 1; i >= 0; i--) { const z = ed.getLine(i); if (z.trim()) return /^\s*/.exec(z)[0] + (/:\s*$/.test(z) ? '    ' : ''); } return ''; }

    /* ---------- Was der Geist gerade denkt: die Bedingung rechnet sich sichtbar aus ---------- */
    const denk = {nr: 0, text: '', werte: [], warAktiv: false};
    function denkeZeile(nr) {
      if (denk.text) zeigeRechnung(nr === denk.nr + 1);
      const m = /^\s*(?:if|elif|while)\s+(.+):\s*(?:#.*)?$/.exec(ed.getLine(nr - 1) || '');
      denk.nr = nr; denk.text = m && /\w+\(\)/.test(m[1]) ? m[1] : ''; denk.werte = [];
    }
    function zeigeRechnung(ja) {
      let i = 0; const aus = denk.text.replace(/\b(player_\w+|my_life)\(\)/g, () => i < denk.werte.length ? denk.werte[i++] : '…');
      if (!i) return;
      rechnungWeg();
      const s = document.createElement('span'); s.className = 'rechnet' + (ja ? '' : ' nein'); s.textContent = aus + (ja ? ' ✓' : ' ✗');
      rechnung = ed.setBookmark({line: denk.nr - 1, ch: ed.getLine(denk.nr - 1).length}, {widget: s, insertLeft: false});
      blase(aus + (ja ? '  ja' : '  nein'), 1100, true);
    }
    function rechnungWeg() { if (rechnung) rechnung.clear(); rechnung = null; }
    function blase(text, ms, denkt) { const b = $('#blase'); if (denkt && !b.hidden && !b.classList.contains('denkt')) return; b.textContent = text; b.className = 'blase' + (denkt ? ' denkt' : ''); b.hidden = false; blaseBis = performance.now() + ms; }

    /* ---------- Kampf ---------- */
    const geistName = () => ($('#name').value.trim() || 'Namenlos');
    function ereignis(typ, d) {
      B.ereignis(typ, d);
      if (typ === 'schlag') NachtTon.spiele({stomp: 'wumms', sweep: 'wusch', throw: 'klonk'}[d.typ]);
      if (typ === 'treffer' || typ === 'schlaf') NachtTon.spiele(typ);
      if (typ === 'ende' && d.wer === 'portier') NachtTon.spiele('schluerf');
      if (typ === 'sagt') blase(d.wert, 2600);
    }
    async function banner(text, unter, ms) { const b = $('#banner'); b.hidden = true; void b.offsetWidth; b.innerHTML = `<b>${esc(text)}</b>${unter ? `<span>${esc(unter)}</span>` : ''}`; b.hidden = false; await warte(ms); b.hidden = true; }
    // Ein Kampf auf der Bühne → {ende, buch, fehler, zeile}
    async function kaempfe({code, art, portier, geist, ansage, unter, hilfe}) {
      const mensch = art === 'mensch', k = kampf = {laeuft: false, pause: false};
      W = new NachtWelt({art, beiEreignis: ereignis}); B.neuerKampf();
      $('#ergebnis').hidden = true; $('#blase').hidden = true; tasten.clear(); zeigerZiel = null;
      $('#hPortier').textContent = portier; $('#hGeist').textContent = geist; $('#hud').hidden = false;
      $('#ecke').hidden = false; $('#bTempo').hidden = mensch; $('#hilfe').innerHTML = hilfe || ''; $('#hilfe').hidden = !hilfe;
      ns.classList.toggle('ohne-akte', mensch); knoepfe(); ed.setOption('readOnly', true);
      if (mensch) { ed.getInputField().blur(); ns.focus({preventScroll: true}); }
      NachtTon.spiele('gong'); await banner(ansage, unter, B.ruhig ? 900 : 1300);
      let erg = {fehler: null};
      if (!W.ende) {
        k.laeuft = true; denk.text = '';
        erg = await NachtGehirn.lauf(code, W, mensch ? {erlaubt: L.befehle} : {erlaubt: L.befehle, zeile: nr => { denkeZeile(nr); markiere(nr, 'z-aktiv'); }, fuehler: (n, w) => denk.werte.push(w)});
        if (erg.fehler) W.abbrechen();
        markiere();
        while (!W.ende) await warte(30);                    // der Geist schläft, der Portier arbeitet noch
        if (W.ende.wer !== 'abbruch') { if (W.ende.fast) { NachtTon.spiele('fast'); await banner('FAST!', '', 1500); } else await warte(1300); }
      }
      kampf = null; NachtTon.sauger(0); rechnungWeg(); ed.setOption('readOnly', false);
      $('#ecke').hidden = true; $('#hilfe').hidden = true; knoepfe();
      return {ende: W.ende, buch: W.buch, fehler: erg.fehler, zeile: erg.zeile};
    }
    function knoepfe() { ['#bTest', '#bSelbst', '#bReset', '#bAufzug', '#name'].forEach(s => { $(s).disabled = !!kampf; }); }
    function karte(titel, text, knopfliste) {
      const e = $('#ergebnis'); e.innerHTML = `<div class="karte"><h2>${esc(titel)}</h2><p>${esc(text)}</p><div class="leiste"></div></div>`;
      knopfliste.forEach(([t, fn, haupt]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'knopf' + (haupt ? ' haupt' : ''); b.textContent = t; b.onclick = () => { e.hidden = true; fn(); }; e.querySelector('.leiste').appendChild(b); });
      e.hidden = false; const h = e.querySelector('.haupt'); if (h) h.focus({preventScroll: true});
    }
    const nacht = n => (n === 1 ? '1 Herz' : n + ' Herzen');
    function urteil(e, name) {                               // ein Satz zum Ausgang, immer mit der Ursache
      if (e.wer === 'portier') return e.fast ? [`FAST!`, `${name} fängt den Geist mit dem allerletzten Herz.`] : ['Zu harmlos', `${name} fängt den Geist und hat noch ${nacht(e.herzen)}.`];
      if (e.wer === 'geist') return e.fast ? ['FAST!', `${name} rennt ohne Hose davon. Der Geist hatte nur noch ${e.leben} Leben.`] : ['Zu hart', `${name} rennt ohne Hose davon. Der Geist hatte noch ${e.leben} Leben, das war nie spannend.`];
      return e.fast ? ['FAST!', `6 Uhr, Sonnenaufgang. ${e.herzen === 1 ? `${name} hat noch 1 Herz.` : `Der Geist hat noch ${e.leben} Leben.`}`] : ['Feierabend', `6 Uhr, Sonnenaufgang. Niemand hat gewonnen: ${nacht(e.herzen)} gegen ${e.leben} Leben.`];
    }
    function buch(b) {
      $('#buch').innerHTML = b && b.length ? '<h3>Schichtbuch</h3>' + b.slice(-40).map(z => `<button type="button" data-z="${z.zeile || ''}"><time>${z.uhr}</time><code>${esc(z.befehl)}</code><span class="${z.treffer ? 't' : ''}">${esc(z.text)}</span></button>`).join('') : '';
    }
    $('#buch').onclick = e => { const b = e.target.closest('button'); if (b && !kampf) markiere(+b.dataset.z || 0, 'z-buch'); };

    function codeOk() {
      const f = NachtGehirn.pruefe(ed.getValue());
      if (!f) return true;
      fehlerZeigen(f.text, f.zeile); ed.setCursor({line: f.zeile - 1, ch: f.ch}); ed.focus();
      return false;
    }
    function fehlerZeigen(text, zeile) { markiere(zeile, 'z-fehler'); meldung(`${zeile ? `<b>Zeile ${zeile}:</b> ` : ''}${esc(text)}`); }
    function fastPlus() { const n = +(ls.get('fast-' + L.id) || 0) + 1; ls.set('fast-' + L.id, n); zeigeFasts(); }
    function zeigeFasts() { const n = +(ls.get('fast-' + L.id) || 0); $('#fasts').textContent = n ? `⚡ ${n}× FAST!` : ''; }

    async function testen() {
      if (kampf || !L || !codeOk()) return;
      meldung(''); markiere(); buch(null);
      const code = ed.getValue(), st = L, gut = [];
      auftrag(gut);
      for (const g of st.gegner) {
        const r = await kaempfe({code, art: g.art, portier: g.name, geist: geistName(), ansage: g.name, unter: g.masche});
        if (r.ende.wer === 'abbruch' && !r.fehler) return buch(r.buch);
        buch(r.buch);
        if (r.fehler) return fehlerZeigen(r.fehler, r.zeile);
        if (!r.ende.fast) {
          const [t, s] = urteil(r.ende, g.name);
          return karte(t, s, [['Gehirn umbauen', () => ed.focus(), true]]);
        }
        gut.push(g.art); auftrag(gut);
      }
      const erstmals = ls.get('ok-' + st.id) !== '1'; ls.set('ok-' + st.id, '1'); fastPlus();
      if (window.TrainerSync) TrainerSync.event({modus: 'uebungen', stufe: st.stufe, aufgabe: st.id, titel: st.titel, gesamt: 1, erstmals});
      const naechstes = stockwerke[stockwerke.indexOf(st) + 1];
      karte('FAST!', st.gegner.length > 1 ? 'Ein Programm, zwei Leute, beide haarscharf. Und jetzt jemand, der denken kann:' : 'Haarscharf, genau so soll es sein. Und jetzt jemand, der denken kann:',
        [['🎮 Nachbar an die Tasten', () => selbst(), true]].concat(naechstes && naechstes.fertig !== false ? [['Nächstes Stockwerk', () => lade(naechstes)]] : []));
    }
    const TASTEN = '<kbd>← ↑ ↓ →</kbd> laufen &nbsp; <kbd>Leertaste</kbd> saugen: nah ran, wenn der Geist Pause macht oder schläft';
    async function selbst() {
      if (kampf || !codeOk()) return;
      meldung(''); markiere();
      const r = await kaempfe({code: ed.getValue(), art: 'mensch', portier: 'Nachtportier', geist: geistName(), ansage: 'GEGEN: ' + geistName(), hilfe: TASTEN});
      buch(r.buch);
      const zurueck = () => ns.classList.remove('ohne-akte');
      if (r.fehler) { zurueck(); return fehlerZeigen(r.fehler, r.zeile); }
      if (r.ende.wer === 'abbruch') return zurueck();
      if (r.ende.fast) fastPlus();
      const [t, s] = urteil(r.ende, 'Der Nachtportier');
      karte(t, s, [['Gehirn umbauen', () => { zurueck(); ed.focus(); }, true], ['Nochmal kämpfen', selbst]]);
    }
    async function intro() {
      const i = L.intro, r = await kaempfe({code: i.code, art: 'mensch', portier: 'Du', geist: 'Der Hausgeist', ansage: '22:00 Uhr', unter: 'Deine erste Nachtschicht', hilfe: TASTEN});
      if (r.ende.wer === 'geist') return karte('Ohne Hose nach Hause', 'Wenn der Ring leuchtet, raus aus dem Kreis. Noch einmal?', [['Noch einmal', intro, true], ['Überspringen', auf]]);
      if (r.ende.wer === 'abbruch') return auf();
      karte(i.titel, i.text, [['Gehirn öffnen', auf, true]]);
      function auf() { ls.set('intro', '1'); ns.classList.remove('ohne-akte'); ed.refresh(); ed.focus(); ed.setCursor(ed.lineCount(), 0); }
    }

    /* ---------- Stockwerke ---------- */
    function auftrag(gut = []) {
      $('#auftrag').innerHTML = L.auftrag + L.gegner.map(g => `<p class="gegner ${gut.includes(g.art) ? 'gut' : ''}"><b>${esc(g.name)}</b>: ${esc(g.text)}</p>`).join('');
    }
    function lade(s) {
      L = s; ls.set('akt', s.id); B.raum(s.raum); B.neuerKampf(); W = new NachtWelt({art: 'mensch'});
      $('#titel').hidden = $('#aufzug').hidden = true; $('#ergebnis').hidden = true; $('#hud').hidden = true;
      auftrag(); meldung(''); buch(null); $('#tipps').innerHTML = ''; $('#bTipp').hidden = !(s.tipps || []).length;
      $('#name').value = ls.get('name-' + s.id) || ''; $('#bTest').textContent = '▶ ' + (s.gegner.length > 1 ? 'Beide reinschicken' : s.gegner[0].knopf);
      $('#zuege').innerHTML = s.befehle.map(n => `<button type="button" class="zug" data-n="${n}"><code>${esc(befehle[n].zeig || n + '()')}</code><span>${esc(befehle[n].text)}</span></button>`).join('');
      const kopf = c => c.split('\n').slice(0, s.fest || 0).join('\n'), alt = ls.get('code-' + s.id);
      setzeCode(alt !== null && kopf(alt) === kopf(s.start) ? alt : s.start); zeigeFasts(); knoepfe();
      if (s.intro && ls.get('intro') !== '1') { ns.classList.add('ohne-akte'); intro(); } else { ns.classList.remove('ohne-akte'); setTimeout(() => ed.refresh(), 0); }
    }
    function aufzug() {
      if (kampf) return;
      ns.classList.add('ohne-akte'); $('#titel').hidden = true; $('#ergebnis').hidden = true; $('#hud').hidden = true; $('#aufzug').hidden = false; $('#blase').hidden = true;
      $('#tafel').innerHTML = stockwerke.slice().reverse().map(s => `<button type="button" class="etage" data-id="${s.id}" ${s.fertig === false ? 'disabled' : ''}><span class="nr">${s.nr}</span><span><b>${esc(s.titel)}</b><small>${esc(s.thema)}${s.fertig === false ? ' · wird renoviert' : ''}</small></span>${ls.get('ok-' + s.id) === '1' ? '<span class="ok">FAST! ✓</span>' : ''}</button>`).join('');
    }
    $('#tafel').onclick = e => { const b = e.target.closest('button[data-id]'); if (b) { NachtTon.spiele('ping'); lade(stockwerke.find(s => s.id === b.dataset.id)); } };
    $('#bStart').onclick = () => { if (ls.get('intro') !== '1') lade(stockwerke.find(s => s.fertig !== false)); else aufzug(); };
    $('#bTitel').onclick = () => { $('#aufzug').hidden = true; $('#titel').hidden = false; };
    $('#bAufzug').onclick = aufzug; $('#bTest').onclick = testen; $('#bSelbst').onclick = selbst;
    $('#name').oninput = e => ls.set('name-' + L.id, e.target.value);
    $('#zuege').onclick = e => { const b = e.target.closest('button[data-n]'); if (b) einfuegen(b.dataset.n); };
    $('#bTipp').onclick = () => { const n = $('#tipps').children.length; if (n < L.tipps.length) $('#tipps').insertAdjacentHTML('beforeend', `<div class="tipp">${L.tipps[n]}</div>`); $('#bTipp').hidden = n + 1 >= L.tipps.length; };
    $('#bReset').onclick = () => { if (confirm('Code auf den Anfang zurücksetzen?')) { setzeCode(L.start); ls.set('code-' + L.id, L.start); markiere(); meldung(''); } };
    $('#bTempo').onclick = e => { tempo = tempo === 1 ? 3 : 1; e.currentTarget.setAttribute('aria-pressed', tempo > 1); e.currentTarget.textContent = tempo > 1 ? '▶ Normal' : '⏩ Schneller'; };
    $('#bAbbruch').onclick = () => W.abbrechen();

    /* ---------- Tasten und Zeiger ---------- */
    const TASTE = {ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'o', ArrowDown: 'u', KeyA: 'l', KeyD: 'r', KeyW: 'o', KeyS: 'u', Space: 's'};
    const spielt = () => kampf && W.art === 'mensch' && !W.ende;
    addEventListener('keydown', e => {
      if (!kampf) return;
      if (e.code === 'Escape') { W.abbrechen(); return; }
      if (!spielt() || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = TASTE[e.code]; if (!t) return;
      e.preventDefault(); tasten.add(t); pause(false);
    });
    addEventListener('keyup', e => { const t = TASTE[e.code]; if (t) { tasten.delete(t); if (spielt()) e.preventDefault(); } });
    function pause(an) { if (!kampf || kampf.pause === an) return; kampf.pause = an; $('#hilfe').innerHTML = an ? 'Pause. Weiter mit einer Pfeiltaste.' : TASTEN; }
    addEventListener('blur', () => { tasten.clear(); if (spielt() && kampf.laeuft) pause(true); });
    const zeiger = e => { const r = $('#buehne').getBoundingClientRect(); zeigerZiel = {x: e.clientX - r.left, y: e.clientY - r.top}; };
    $('#buehne').addEventListener('pointerdown', e => { if (spielt()) { e.preventDefault(); $('#buehne').setPointerCapture(e.pointerId); zeiger(e); pause(false); } });
    $('#buehne').addEventListener('pointermove', e => { if (zeigerZiel) zeiger(e); });
    ['pointerup', 'pointercancel'].forEach(t => $('#buehne').addEventListener(t, () => { zeigerZiel = null; }));
    function eingabe() {
      if (zeigerZiel) {                                     // Tablet: hinhalten = dorthin laufen, in der Nähe saugt er von selbst
        const o = B.ort(W.p.x, W.p.y), dx = zeigerZiel.x - o.x, dy = zeigerZiel.y - o.y, l = Math.hypot(dx, dy), nah = NachtWelt.abstand(W.p, W.g) < NachtWelt.SAUGWEITE;
        return {x: l > 14 ? dx / l : 0, y: l > 14 ? dy / l : 0, saugen: W.offen && nah};
      }
      const t = k => tasten.has(k) ? 1 : 0;
      return {x: t('r') - t('l'), y: t('u') - t('o'), saugen: tasten.has('s')};
    }

    /* ---------- Bildschleife ---------- */
    function masse() {
      const unten = window.innerHeight - (ns.getBoundingClientRect().top + window.scrollY); ns.style.height = Math.max(440, unten) + 'px';
      const b = ns.clientWidth, h = ns.clientHeight, auf = !ns.classList.contains('ohne-akte'), schmal = matchMedia('(max-width:900px)').matches;
      const oben = $('#hud').hidden ? 0 : 26;
      B.frei = !auf ? {x: 0, y: oben, w: b, h: h - oben} : schmal ? {x: 0, y: 0, w: b, h: h * .46} : {x: 0, y: oben, w: b - 440, h: h - oben};
    }
    let vorher = performance.now(), rest = 0, hudAlt = '';
    function bild(jetzt) {
      const dt = Math.min(.1, (jetzt - vorher) / 1000); vorher = jetzt;
      masse();
      if (kampf && kampf.laeuft && !kampf.pause || W.ende) {
        const mensch = W.art === 'mensch'; rest += dt * (mensch ? ($('#sLangsam').checked ? .75 : 1) : tempo);
        while (rest >= NachtWelt.SCHRITT) { rest -= NachtWelt.SCHRITT; if (W.wartet) { rest = 0; break; } W.tick(mensch ? eingabe() : null); }
      }
      if (kampf) NachtTon.sauger(W.g.gesaugt ? 1 : W.p.saugt ? .5 : 0);
      B.zeige(W, dt, {felder: L && L.befehle.includes('throw')});
      const h = `${W.uhr()}|${W.p.herzen}|${Math.ceil(W.g.leben)}`;
      if (h !== hudAlt) { hudAlt = h; $('#hUhr').textContent = W.uhr(); $('#hHerzen').innerHTML = '♥'.repeat(W.p.herzen) + `<i>${'♥'.repeat(3 - W.p.herzen)}</i>`; $('#hLeben i').style.width = W.g.leben + '%'; $('#hLeben').classList.toggle('knapp', W.g.leben <= NachtWelt.KNAPP); }
      const bl = $('#blase');
      if (!bl.hidden) { if (jetzt > blaseBis) bl.hidden = true; else { const o = B.ort(W.g.x, W.g.y - 88); bl.style.transform = `translate(-50%,-100%) translate(${o.x}px,${Math.max(o.y, bl.offsetHeight + 8)}px)`; } }
      requestAnimationFrame(bild);
    }
    requestAnimationFrame(bild);
    window.NACHT = {stockwerke, befehle, lade, ed, B, get W() { return W; }, get kampf() { return kampf; }, schnell: (code, art, id) => NachtGehirn.schnell(code, art, stockwerke.find(s => s.id === id).befehle)};
  }
  window.NachtSpiel = {start};
})();
