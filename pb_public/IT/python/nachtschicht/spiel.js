/*
  spiel.js – Nachtschicht: Ablauf und Oberfläche (Titel → Aufzug → Gehirn schreiben → Schicht → Unfallbericht)

  NachtSpiel.start({stockwerke, befehle, jammer})   baut alles in <div id="ns">; die Stockwerke (Level) stehen als Daten in der Seite:
    {id, nr, titel, thema, fertig: false}                        gesperrte Taste im Aufzug
    {id, nr, titel, thema, raum, masche, auftrag, befehle: [...], boni: [...], ziel, zeilen: [a, b], start, fest, tipps}
      masche   Verhalten des Azubis (welt.js); sein Programm (NachtWelt.SKRIPT) kann man im zweiten Reiter lesen
      karte    statt raum und masche: Kinder-Stockwerk (kind.js, kindbild.js). Man programmiert das Kind, der Azubi folgt
               KindWelt.SKRIPT[karte]. anders: {befehl: {zeig, setz, text}} ändert die Befehlsknöpfe für dieses Stockwerk.
      boni     Kennungen aus NachtWelt.BONI, die es hier zu sammeln gibt
      ziel     so viele Punkte braucht eine Schicht, damit sie zählt (dann gilt das Stockwerk als geschafft)
      zeilen   Sterne für kurze Programme: höchstens a Zeilen ★★★, höchstens b ★★☆, sonst ★☆☆ (leere und Kommentarzeilen zählen nicht)
               Highscore (Punkte) und beste Sterne werden getrennt gespeichert.
      fest     so viele Zeilen am Anfang sind gesperrt (der graue Rahmen)
    jammer: {treffer, schreck, spruch, sturz, heult, feierabend, stein, gesehen, panik, unmoeglich, lachen, kopf, weg, kauert,
             quietsch, erwischt: [Texte]}   Was der Azubi sagt, reihum
  Gespeichert werden je Stockwerk Code, Name des Geistes (bzw. des Kindes), Highscore und gesammelte Boni (Schlüssel pynacht-…).
  Versteckter Testmodus: Mit #duell an der Adresse steuert man den Azubi selbst (Pfeiltasten, Leertaste saugt). Zählt nicht.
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
  const zahl = n => n.toLocaleString('de-DE'), sterne = n => '★'.repeat(n) + '☆'.repeat(3 - n);
  const GERUEST = `
<canvas id="buehne" role="img" aria-label="Hotel von oben: Geist und Azubi"></canvas>
<div class="hud" id="hud" hidden>
  <div><div class="wer">Der Azubi</div><div class="herzen" id="hHerzen"></div><div class="leben nerven" id="hNerven" title="Nerven"><i></i><span>Nerven</span></div></div>
  <div class="mitte"><div class="uhr" id="hUhr">22:00</div><div class="punkte" id="hPunkte">0</div></div>
  <div class="rechts"><div class="wer" id="hGeist"></div><div class="leben" id="hLeben" title="Kraft des Geistes"><i></i><span>Kraft</span></div></div>
</div>
<div class="blase" id="blase" hidden></div><div class="blase azubi" id="blaseA" hidden></div>
<div class="pops" id="pops" aria-live="polite"></div>
<div class="banner" id="banner" hidden></div>
<div class="hilfe" id="hilfe" hidden><kbd>← ↑ ↓ →</kbd> laufen &nbsp; <kbd>Leertaste</kbd> saugen, wenn der Geist Pause macht</div>
<div class="ecke" id="ecke" hidden><button class="knopf klein" id="bTempo" type="button" aria-pressed="false">⏩ Schneller</button><button class="knopf klein" id="bAbbruch" type="button">Abbrechen</button></div>
<div class="ergebnis" id="ergebnis" aria-live="polite" hidden></div>
<aside class="akte" id="akte" aria-label="Gehirn des Geistes">
  <div class="kopf"><button class="knopf klein" id="bAufzug" type="button">🛎 Aufzug</button><span class="sp"></span><span id="high"></span></div>
  <label class="name">Gehirn von <input id="name" maxlength="22" placeholder="Wie heißt dein Geist?" autocomplete="off" spellcheck="false"></label>
  <div class="auftrag" id="auftrag"></div>
  <div class="reiter" role="tablist"><button type="button" role="tab" id="rGehirn" aria-selected="true">Dein Geist</button><button type="button" role="tab" id="rAzubi" aria-selected="false">So denkt der Azubi</button></div>
  <div class="ed" id="edWrap"><textarea id="code"></textarea></div>
  <div class="skript" id="skript" hidden></div>
  <div class="zeilen" id="zeilen"></div>
  <div id="meld" aria-live="polite"></div>
  <div class="leiste"><button class="knopf haupt" id="bTest" type="button" title="Strg + Enter">▶ Schicht starten</button><button class="knopf" id="bDuell" type="button" hidden>🎮 Selbst spielen</button></div>
  <div class="zuege" id="zuege"></div>
  <div class="leiste"><button class="knopf klein" id="bTipp" type="button">Tipp</button><button class="knopf klein" id="bReset" type="button">Code zurücksetzen</button></div>
  <div id="tipps"></div><div class="boni" id="boni"></div><div class="buch" id="buch"></div>
</aside>
<section class="schirm" id="titel">
  <h1>NACHT<i>SCH</i>ICHT</h1>
  <p>Du programmierst den Hausgeist. Der neue Azubi hat Nachtschicht.<br>Mach sie unvergesslich. Aber er muss überleben.</p>
  <button class="knopf haupt" id="bStart" type="button">Schicht beginnen</button>
  <div class="schalter"><label><input type="checkbox" id="sTon"> Ton</label><label><input type="checkbox" id="sRuhig"> Ruhiges Bild</label><label><input type="checkbox" id="sBlut"> Ohne Blut</label></div>
</section>
<section class="schirm" id="aufzug" hidden><p>Welches Stockwerk?</p><div class="tafel" id="tafel"></div><button class="knopf klein" id="bTitel" type="button">Zurück</button></section>`;

  function start({stockwerke, befehle, jammer}) {
    const ns = $('#ns'); ns.innerHTML = GERUEST; ns.classList.add('ohne-akte');
    const B = NachtBild.erzeugen($('#buehne')), BONI = NachtWelt.BONI;
    const neueWelt = (s, beiEreignis) => s.karte ? new KindWelt({karte: s.karte, beiEreignis}) : new NachtWelt({art: s.masche, beiEreignis});
    const nameKey = () => L && L.karte ? 'name-kind' : 'name';
    let L = null, W = new NachtWelt(), schicht = null, tempo = 1, markiert = [], rechnung = null, blaseBis = 0, blaseABis = 0, geladen = false;

    /* ---------- Einstellungen ---------- */
    const ruhig = ls.get('ruhig');
    $('#sRuhig').checked = B.ruhig = ruhig === null ? matchMedia('(prefers-reduced-motion: reduce)').matches : ruhig === '1';
    $('#sBlut').checked = ls.get('ohneblut') === '1'; B.blut = !$('#sBlut').checked;
    $('#sRuhig').onchange = e => { B.ruhig = e.target.checked; ls.set('ruhig', B.ruhig ? '1' : '0'); };
    $('#sBlut').onchange = e => { B.blut = !e.target.checked; ls.set('ohneblut', B.blut ? '0' : '1'); };
    $('#sTon').onchange = e => { NachtTon.an(e.target.checked); NachtTon.spiele('ping'); };

    /* ---------- Editor ---------- */
    const ed = CodeMirror.fromTextArea($('#code'), {
      mode: {name: 'python', version: 3}, lineNumbers: true, indentUnit: 4, tabSize: 4, indentWithTabs: false, lineWrapping: true,
      extraKeys: {Tab: cm => cm.somethingSelected() ? cm.indentSelection('add') : cm.replaceSelection('    ', 'end'), 'Shift-Tab': cm => cm.indentSelection('subtract'), 'Ctrl-Enter': () => testen(false), 'Cmd-Enter': () => testen(false)}
    });
    ed.getInputField().setAttribute('aria-label', 'Python-Programm des Geistes');
    ed.on('change', () => { if (geladen && !schicht) { ls.set('code-' + L.id, ed.getValue()); markiere(); meldung(''); zeigeZeilen(); } });
    function markiere(nr, klasse) {
      markiert.forEach(([h, k]) => ed.removeLineClass(h, 'background', k)); markiert = [];
      if (nr && nr <= ed.lineCount()) { const h = ed.getLineHandle(nr - 1); ed.addLineClass(h, 'background', klasse); markiert.push([h, klasse]); ed.scrollIntoView({line: nr - 1, ch: 0}, 30); }
    }
    const meldung = html => { $('#meld').innerHTML = html ? `<div class="meld">${html}</div>` : ''; };
    function setzeCode(text) {
      geladen = false; ed.setValue(text); ed.clearHistory();
      for (let i = 0; i < (L.fest || 0); i++) { ed.addLineClass(i, 'background', 'z-fest'); ed.addLineClass(i, 'text', 't-fest'); }
      if (L.fest) ed.markText({line: 0, ch: 0}, {line: L.fest - 1, ch: ed.getLine(L.fest - 1).length}, {readOnly: true, inclusiveLeft: true});
      geladen = true;
    }
    function einfuegen(n) {                                  // Klick auf einen Befehl
      if (schicht) return;
      const b = zug(n), text = b.setz || n + '()';
      if (ed.getCursor().line < (L.fest || 0)) ed.setCursor({line: ed.lineCount() - 1});
      const cur = ed.getCursor(), zeile = ed.getLine(cur.line);
      if (b.wert) ed.replaceSelection(text);
      else if (zeile.trim()) { ed.execCommand('goLineEnd'); ed.execCommand('newlineAndIndent'); ed.replaceSelection(text); }
      else ed.replaceSelection((zeile ? '' : einzug(cur.line)) + text);
      ed.focus();
    }
    const zug = n => Object.assign({}, befehle[n], L && L.anders && L.anders[n]);
    function einzug(nr) { for (let i = nr - 1; i >= 0; i--) { const z = ed.getLine(i); if (z.trim()) return /^\s*/.exec(z)[0] + (/:\s*$/.test(z) ? '    ' : ''); } return ''; }

    /* ---------- Was der Geist gerade denkt: die Bedingung rechnet sich sichtbar aus ---------- */
    const denk = {nr: 0, text: '', werte: []};
    function denkeZeile(nr) {
      if (denk.text) zeigeRechnung(nr === denk.nr + 1);
      const m = /^\s*(?:if|elif|while)\s+(.+):\s*(?:#.*)?$/.exec(ed.getLine(nr - 1) || '');
      denk.nr = nr; denk.text = m && /\w+\(\)/.test(m[1]) ? m[1] : ''; denk.werte = [];
    }
    function zeigeRechnung(ja) {
      let i = 0; const aus = denk.text.replace(/\b(player_\w+|porter_\w+|my_\w+)\(\)/g, () => i < denk.werte.length ? denk.werte[i++] : '…');
      if (!i) return;
      rechnungWeg();
      const s = document.createElement('span'); s.className = 'rechnet' + (ja ? '' : ' nein'); s.textContent = aus + (ja ? ' ✓' : ' ✗');
      rechnung = ed.setBookmark({line: denk.nr - 1, ch: ed.getLine(denk.nr - 1).length}, {widget: s, insertLeft: false});
      blase(aus + (ja ? '  ja' : '  nein'), 1100, true);
    }
    function rechnungWeg() { if (rechnung) rechnung.clear(); rechnung = null; }
    function blase(text, ms, denkt) { const b = $('#blase'); if (denkt && !b.hidden && !b.classList.contains('denkt')) return; b.textContent = text; b.className = 'blase' + (denkt ? ' denkt' : ''); b.hidden = false; blaseBis = performance.now() + ms; }
    const dran = {};
    function jammere(art, ms = 2100) { const l = jammer[art]; if (!l) return; dran[art] = (dran[art] === undefined ? 0 : dran[art] + 1) % l.length; $('#blaseA').textContent = l[dran[art]]; $('#blaseA').hidden = false; blaseABis = performance.now() + ms; }

    /* ---------- Schicht ---------- */
    const geistName = () => ($('#name').value.trim() || (L && L.karte ? 'Das Kind' : 'Namenlos'));
    function ereignis(typ, d) {
      B.ereignis(typ, d);
      if (W.kind) kindEreignis(typ, d);
      if (typ === 'schlag') NachtTon.spiele({stomp: 'wumms', sweep: 'wusch', throw: 'klonk', boo: 'boo'}[d.typ]);
      if (typ === 'treffer' || typ === 'schlaf' || typ === 'sturz') NachtTon.spiele(typ);
      if (typ === 'heult') NachtTon.spiele('heul');
      if (typ === 'ende' && d.wer === 'eingesaugt') NachtTon.spiele('schluerf');
      if (typ === 'sagt') blase(d.wert, 2400);
      if (typ === 'steine') NachtTon.spiele('klacker');
      if (typ === 'treffer' && d.herzen) jammere(d.typ === 'brick' ? 'stein' : 'treffer');
      if (typ === 'schreck' && !W.kind) jammere('schreck');
      if (typ === 'gekraenkt') jammere('spruch');
      if (typ === 'sturz') jammere('sturz');
      if (typ === 'heult') jammere('heult', 3200);
      if (typ === 'ende' && d.gut) jammere('feierabend', 4200);
      if (typ === 'bonus') { const e = document.createElement('div'); e.innerHTML = `<b>${esc(d.name)}</b> +${d.punkte}`; $('#pops').appendChild(e); setTimeout(() => e.remove(), 2600); NachtTon.spiele('fast'); boni(); }
    }
    function kindEreignis(typ, d) {                         // Kinder-Stockwerke: Geräusche und was der Azubi sagt
      const ton = {teleport: 'puff', quietsch: 'quietsch', lachen: 'lachen', kopf: 'knack', unmoeglich: 'stich', erwischt: 'erwischt'}[typ];
      if (ton) NachtTon.spiele(ton);
      if (typ === 'gesehen') jammere(d.flieht ? 'panik' : 'gesehen');
      if (typ === 'unmoeglich') jammere('unmoeglich', 3000);
      if (typ === 'verschwindet') jammere('weg');
      if (typ === 'lachen') jammere('lachen');
      if (typ === 'kopf' && d.treffer) jammere('kopf');
      if (typ === 'kauert') jammere('kauert', 3000);
      if (typ === 'erwischt') jammere('erwischt', 4000);
      if (typ === 'quietsch' && d.folgt && $('#blaseA').hidden) jammere('quietsch', 1500);
    }
    async function banner(text, unter, ms) { const b = $('#banner'); b.hidden = true; void b.offsetWidth; b.innerHTML = `<b>${esc(text)}</b>${unter ? `<span>${esc(unter)}</span>` : ''}`; b.hidden = false; await warte(ms); b.hidden = true; }
    function knoepfe() { ['#bTest', '#bReset', '#bAufzug', '#name'].forEach(s => { $(s).disabled = !!schicht; }); ed.setOption('readOnly', !!schicht); $('#ecke').hidden = !schicht; }
    function buch(b) {
      $('#buch').innerHTML = b && b.length ? '<h3>Schichtbuch</h3>' + b.slice(-60).map(z => `<button type="button" data-z="${z.zeile || ''}"><time>${z.uhr}</time><code>${esc(z.befehl)}</code><span>${esc(z.text)}</span><em>${z.punkte ? '+' + z.punkte : ''}</em></button>`).join('') : '';
    }
    $('#buch').onclick = e => { const b = e.target.closest('button'); if (b && !schicht) markiere(+b.dataset.z || 0, 'z-buch'); };
    const gesammelt = () => (ls.get('boni-' + L.id) || '').split(',').filter(Boolean), high = s => +(ls.get('high-' + s.id) || 0), besteSterne = s => +(ls.get('sterne-' + s.id) || 0);
    const zeilenZahl = c => c.split('\n').filter(z => z.trim() && !z.trim().startsWith('#')).length;
    const sterneFuer = (s, n) => n <= s.zeilen[0] ? 3 : n <= s.zeilen[1] ? 2 : 1;
    function zeigeZeilen() { const n = zeilenZahl(ed.getValue()); $('#zeilen').innerHTML = `<b>${n} Zeilen</b> <span class="st">${sterne(sterneFuer(L, n))}</span> wenn die Schicht ${zahl(L.ziel)} Punkte bringt. ★★★ bis ${L.zeilen[0]} Zeilen, ★★☆ bis ${L.zeilen[1]}.`; }
    function boni() {                                        // ✓ schon einmal geholt, leuchtet: in dieser Schicht geholt
      const alt = gesammelt();
      $('#boni').innerHTML = `<h3>Boni ${alt.length} von ${L.boni.length}</h3>` + L.boni.map(id => { const b = BONI[id], hat = alt.includes(id); return `<div class="${hat ? 'hat' : ''} ${W.boni.includes(id) ? 'neu' : ''}"><b>${hat ? '✓ ' : ''}${esc(b.name)}</b><em>+${b.punkte}</em><span>${esc(b.text)}</span></div>`; }).join('');
      const h = high(L); $('#high').innerHTML = `${h ? `Highscore <b>${zahl(h)}</b> ` : ''}<span class="st" title="beste Sterne (kurze Programme)">${sterne(besteSterne(L))}</span>`;
    }
    function fehlerZeigen(text, zeile) { markiere(zeile, 'z-fehler'); meldung(`${zeile ? `<b>Zeile ${zeile}:</b> ` : ''}${esc(text)}`); }

    async function testen(mensch) {
      if (schicht || !L) return;
      const f = NachtGehirn.pruefe(ed.getValue());
      if (f) { fehlerZeigen(f.text, f.zeile); ed.setCursor({line: f.zeile - 1, ch: f.ch}); return ed.focus(); }
      meldung(''); markiere(); buch(null); $('#ergebnis').hidden = $('#blase').hidden = $('#blaseA').hidden = true; $('#pops').innerHTML = '';
      const k = schicht = {laeuft: false}, st = L; tempo = 1; tempoKnopf();
      const code = ed.getValue();
      W = mensch ? new NachtWelt({art: 'mensch', beiEreignis: ereignis}) : neueWelt(L, ereignis); B.neuerKampf(); boni(); tasten.clear();
      if (mensch) { ns.classList.add('ohne-akte'); $('#hilfe').hidden = false; ed.getInputField().blur(); ns.focus({preventScroll: true}); }
      $('#hGeist').textContent = geistName(); $('#hud').hidden = false; knoepfe(); ns.scrollIntoView({block: 'end'}); $('#akte').scrollTop = 0;
      NachtTon.spiele(W.kind ? 'spieluhr' : 'gong'); await banner('22:00 Uhr', geistName() + ' gegen den Azubi', B.ruhig ? 700 : 1000);
      let erg = {fehler: null};
      if (!W.ende) {
        k.laeuft = true; denk.text = '';
        erg = await NachtGehirn.lauf(code, W, {erlaubt: L.befehle, zeile: nr => { denkeZeile(nr); markiere(nr, 'z-aktiv'); }, fuehler: (n, w) => denk.werte.push(w === true ? 'True' : w === false ? 'False' : w)});
        if (erg.fehler) W.abbrechen();
        markiere(); rechnungWeg(); NachtTon.sauger(0);
        if (W.ende.wer !== 'abbruch') await warte(W.ende.wer === 'tot' ? 2400 : 1500);
      }
      schicht = null; knoepfe(); buch(W.buch); $('#hilfe').hidden = true;
      if (mensch) ns.classList.remove('ohne-akte');
      if (erg.fehler) return fehlerZeigen(erg.fehler, erg.zeile);
      if (W.ende.wer === 'abbruch') return boni();
      if (mensch) return duellBericht(W.ende);
      bericht(st, W.ende, zeilenZahl(code));
    }
    function bericht(st, e, n) {                             // Unfallbericht: Punkte, Sterne für die Kürze, Boni
      const alt = high(st), neu = e.gut && e.punkte > alt, zaehlt = e.gut && e.punkte >= st.ziel, st3 = zaehlt ? sterneFuer(st, n) : 0, altSt = besteSterne(st);
      if (e.gut) {
        ls.set('boni-' + st.id, [...new Set(gesammelt().concat(e.boni))].filter(id => st.boni.includes(id)).join(','));
        if (neu) ls.set('high-' + st.id, e.punkte);
        if (st3 > altSt) { ls.set('sterne-' + st.id, st3); if (window.TrainerSync) TrainerSync.event({modus: 'uebungen', stufe: st.stufe, aufgabe: st.id, titel: st.titel, gesamt: 1, erstmals: !altSt}); }
      }
      boni();
      const zust = e.herzen === 5 && e.nerven > 80 ? 'Dem Azubi geht es prima. Leider.' : `Der Azubi geht mit ${e.herzen === 1 ? '1 Herz' : e.herzen + ' Herzen'} und ${e.nerven} Nerven heim.`;
      const [titel, text] = e.wer === 'tot' ? ['Zu viel.', `Der Azubi spukt jetzt selbst.${e.roh ? ` ${zahl(e.roh)} Punkte futsch.` : ''}`]
        : e.wer === 'erwischt' ? ['Erwischt!', `${geistName()} muss ins Bett.${e.roh ? ` ${zahl(e.roh)} Punkte futsch.` : ''} Ist er nur noch einen Schritt entfernt, hilft nur teleport(). Und nie auf sein Feld springen.`]
        : e.wer === 'eingesaugt' ? ['Eingesaugt!', `${geistName()} steckt im Staubsaugerbeutel.${e.roh ? ` ${zahl(e.roh)} Punkte futsch.` : ''} Pause nur, wenn er am Boden liegt oder Angst hat.`]
        : zaehlt ? [`${zahl(e.punkte)} Punkte ${sterne(st3)}`, `${neu && alt ? 'Neuer Highscore! ' : ''}${zust} ${n} Zeilen${st3 < 3 ? `, für ${sterne(st3 + 1)} höchstens ${st.zeilen[3 - st3 - 1]}` : ''}.`]
        : [`${zahl(e.punkte)} Punkte`, `${zust} Für Sterne braucht die Schicht ${zahl(st.ziel)} Punkte.${neu && alt ? ' Trotzdem: neuer Highscore!' : ''}`];
      const k = $('#ergebnis'), naechstes = stockwerke[stockwerke.indexOf(st) + 1];
      k.innerHTML = `<div class="karte"><small>Unfallbericht</small><h2>${esc(titel)}</h2><p>${esc(text)}</p>${e.gut && e.boni.length ? `<ul>${e.boni.map((id, i) => `<li style="animation-delay:${.2 + i * .16}s"><span>${esc(BONI[id].name)}</span><b>+${BONI[id].punkte}</b></li>`).join('')}</ul>` : ''}<div class="leiste"><button type="button" class="knopf haupt">Gehirn umbauen</button>${zaehlt && naechstes && naechstes.fertig !== false ? '<button type="button" class="knopf">Nächstes Stockwerk</button>' : ''}</div></div>`;
      const [a, b] = k.querySelectorAll('button'); a.onclick = () => { k.hidden = true; ed.focus(); }; if (b) b.onclick = () => lade(naechstes);
      k.hidden = false; a.focus({preventScroll: true});
    }
    function duellBericht(e) {                               // Testmodus: nur sagen, wie es ausging
      const t = {tot: 'Der Geist hat gewonnen.', eingesaugt: 'Der Azubi hat gewonnen.', weg: 'Unentschieden: Das Programm ist zu Ende.', morgen: 'Unentschieden: 6 Uhr.'}[e.wer];
      const k = $('#ergebnis'); k.innerHTML = `<div class="karte"><small>Testmodus</small><h2>${esc(t)}</h2><p>Herzen ${e.herzen}, Kraft des Geistes ${e.leben}.</p><div class="leiste"><button type="button" class="knopf haupt">Zurück</button><button type="button" class="knopf">Nochmal</button></div></div>`;
      const [a, b] = k.querySelectorAll('button'); a.onclick = () => { k.hidden = true; }; b.onclick = () => { k.hidden = true; testen(true); };
      k.hidden = false; a.focus({preventScroll: true});
    }
    /* ---------- Reiter: das Programm des Azubis lesen ---------- */
    let skriptZeilen = [], skriptAn = -1;
    function zeigeSkript() {
      const t = (L.karte ? KindWelt.SKRIPT[L.karte] : NachtWelt.SKRIPT[L.masche]) || '', el = $('#skript'); el.innerHTML = '';
      skriptZeilen = t.replace(/\n$/, '').split('\n').map((z, i) => { const d = document.createElement('div'); d.className = 'cm-s-default'; d.dataset.nr = i + 1; CodeMirror.runMode(z || ' ', {name: 'python', version: 3}, d); el.appendChild(d); return z; });
      skriptAn = -1;
    }
    function markiereSkript(regel) {
      const such = (L.karte ? KindWelt.REGEL : NachtWelt.REGEL)[regel]; let i = -1;
      if (such) for (let j = skriptZeilen.length - 1; j >= 0; j--) if (skriptZeilen[j].includes(such)) { i = j; break; }
      if (i === skriptAn) return;
      const k = $('#skript').children; if (k[skriptAn]) k[skriptAn].classList.remove('an'); if (k[i]) { k[i].classList.add('an'); const el = $('#skript'), z = k[i]; if (z.offsetTop < el.scrollTop || z.offsetTop + z.offsetHeight > el.scrollTop + el.clientHeight) el.scrollTop = z.offsetTop - el.clientHeight / 2; } skriptAn = i;
    }
    function reiter(azubi) {
      $('#rGehirn').setAttribute('aria-selected', !azubi); $('#rAzubi').setAttribute('aria-selected', azubi);
      $('#edWrap').hidden = $('#zeilen').hidden = azubi; $('#skript').hidden = !azubi; if (!azubi) setTimeout(() => ed.refresh(), 0);
    }
    $('#rGehirn').onclick = () => reiter(false); $('#rAzubi').onclick = () => reiter(true);

    /* ---------- Stockwerke ---------- */
    function lade(s) {
      L = s; ls.set('akt', s.id); if (s.raum) B.raum(s.raum); B.neuerKampf(); W = neueWelt(s);
      $('#hLeben').hidden = !!s.karte; $('#rGehirn').textContent = s.karte ? 'Dein Kind' : 'Dein Geist'; $('#name').placeholder = s.karte ? 'Wie heißt das Kind?' : 'Wie heißt dein Geist?';
      $('#bDuell').hidden = !!s.karte || !/duell/.test(location.hash + location.search);
      ['#titel', '#aufzug', '#ergebnis', '#hud', '#blase', '#blaseA'].forEach(x => { $(x).hidden = true; });
      $('#auftrag').innerHTML = s.auftrag; meldung(''); buch(null); $('#tipps').innerHTML = ''; $('#bTipp').hidden = !(s.tipps || []).length;
      $('#name').value = ls.get(nameKey()) || '';
      $('#zuege').innerHTML = s.befehle.map(n => { const b = zug(n); return `<button type="button" class="zug" data-n="${n}"><code>${esc(b.zeig || n + '()')}</code><span>${esc(b.text)}</span></button>`; }).join('');
      const kopf = c => c.split('\n').slice(0, s.fest || 0).join('\n'), alt = ls.get('code-' + s.id);
      setzeCode(alt !== null && kopf(alt) === kopf(s.start) ? alt : s.start); boni(); knoepfe(); zeigeZeilen(); zeigeSkript(); reiter(false);
      ns.classList.remove('ohne-akte'); $('#akte').scrollTop = 0; setTimeout(() => { ed.refresh(); ed.focus(); ed.setCursor(ed.lineCount(), 0); }, 0);
    }
    function aufzug() {
      if (schicht) return;
      ns.classList.add('ohne-akte'); ['#titel', '#ergebnis', '#hud', '#blase', '#blaseA'].forEach(x => { $(x).hidden = true; }); $('#aufzug').hidden = false;
      $('#tafel').innerHTML = stockwerke.slice().reverse().map(s => `<button type="button" class="etage" data-id="${s.id}" ${s.fertig === false ? 'disabled' : ''}><span class="nr">${s.nr}</span><span><b>${esc(s.titel)}</b><small>${esc(s.thema)}${s.fertig === false ? ' · wird renoviert' : ''}</small></span>${s.fertig !== false && high(s) ? `<span class="ok">${sterne(besteSterne(s))}<br>${zahl(high(s))}</span>` : ''}</button>`).join('');
    }
    $('#tafel').onclick = e => { const b = e.target.closest('button[data-id]'); if (b) { NachtTon.spiele('ping'); lade(stockwerke.find(s => s.id === b.dataset.id)); } };
    $('#bStart').onclick = () => { if (stockwerke.some(s => ls.get('high-' + s.id))) aufzug(); else lade(stockwerke.find(s => s.fertig !== false)); };
    $('#bTitel').onclick = () => { $('#aufzug').hidden = true; $('#titel').hidden = false; };
    $('#bAufzug').onclick = aufzug; $('#bTest').onclick = () => testen(false); $('#bDuell').onclick = () => testen(true);
    $('#bDuell').hidden = !/duell/.test(location.hash + location.search);
    $('#name').oninput = e => ls.set(nameKey(), e.target.value);
    $('#zuege').onclick = e => { const b = e.target.closest('button[data-n]'); if (b) einfuegen(b.dataset.n); };
    $('#bTipp').onclick = () => { const n = $('#tipps').children.length; if (n < L.tipps.length) $('#tipps').insertAdjacentHTML('beforeend', `<div class="tipp">${L.tipps[n]}</div>`); $('#bTipp').hidden = n + 1 >= L.tipps.length; };
    $('#bReset').onclick = () => { if (confirm('Code auf den Anfang zurücksetzen?')) { setzeCode(L.start); ls.set('code-' + L.id, L.start); markiere(); meldung(''); } };
    function tempoKnopf() { $('#bTempo').setAttribute('aria-pressed', tempo > 1); $('#bTempo').textContent = tempo > 1 ? '▶ Normal' : '⏩ Schneller'; }
    $('#bTempo').onclick = () => { tempo = tempo === 1 ? 4 : 1; tempoKnopf(); };
    $('#bAbbruch').onclick = () => W.abbrechen();
    const tasten = new Set(), TASTE = {ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'o', ArrowDown: 'u', KeyA: 'l', KeyD: 'r', KeyW: 'o', KeyS: 'u', Space: 's'};
    addEventListener('keydown', e => {
      if (!schicht) return;
      if (e.code === 'Escape') return W.abbrechen();
      const t = TASTE[e.code]; if (!t || W.art !== 'mensch' || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); tasten.add(t);
    });
    addEventListener('keyup', e => { const t = TASTE[e.code]; if (t) tasten.delete(t); });
    addEventListener('blur', () => tasten.clear());
    const eingabe = () => { const t = k => tasten.has(k) ? 1 : 0; return {x: t('r') - t('l'), y: t('u') - t('o'), saugen: tasten.has('s')}; };

    /* ---------- Bildschleife ---------- */
    function masse() {
      const unten = window.innerHeight - (ns.getBoundingClientRect().top + window.scrollY); ns.style.height = Math.max(440, unten) + 'px';
      const b = ns.clientWidth, h = ns.clientHeight, auf = !ns.classList.contains('ohne-akte'), schmal = matchMedia('(max-width:900px)').matches, oben = $('#hud').hidden ? 0 : 44;
      B.frei = !auf ? {x: 0, y: oben, w: b, h: h - oben} : schmal ? {x: 0, y: 0, w: b, h: h * .46} : {x: 0, y: oben, w: b - 440, h: h - oben};
    }
    function haenge(bl, bis, jetzt, x, y, versatz = 0) {     // Sprechblase über einer Figur, immer im sichtbaren Bereich
      if (bl.hidden) return;
      if (jetzt > bis) { bl.hidden = true; return; }
      const o = B.ort(x, y), w = bl.offsetWidth / 2 + 6, f = B.frei; bl.style.transform = `translate(-50%,-100%) translate(${Math.max(f.x + w, Math.min(f.x + f.w - w, o.x + versatz))}px,${Math.max(o.y, bl.offsetHeight + 8)}px)`;
    }
    let vorher = performance.now(), rest = 0, hudAlt = '';
    function bild(jetzt) {
      const dt = Math.min(.1, (jetzt - vorher) / 1000); vorher = jetzt; masse();
      if (schicht && schicht.laeuft || W.ende) {
        rest += dt * (W.ende ? 1 : tempo);
        while (rest >= NachtWelt.SCHRITT) { rest -= NachtWelt.SCHRITT; if (W.wartet) { rest = 0; break; } W.tick(W.art === 'mensch' ? eingabe() : null); }
      }
      if (schicht) NachtTon.sauger(W.g.gesaugt ? 1 : 0);
      B.zeige(W, dt, {felder: L && L.befehle.some(n => NachtWelt.FELDZUG.includes(n))});
      const h = `${W.uhr()}|${W.p.herzen}|${Math.ceil(W.g.leben)}|${Math.ceil(W.p.nerven)}|${W.punkte}`;
      if (h !== hudAlt) {
        hudAlt = h; $('#hUhr').textContent = W.uhr(); $('#hPunkte').textContent = zahl(W.punkte); $('#hHerzen').innerHTML = '♥'.repeat(W.p.herzen) + `<i>${'♥'.repeat(NachtWelt.HERZEN - W.p.herzen)}</i>`;
        $('#hLeben i').style.width = W.g.leben + '%'; $('#hLeben').classList.toggle('knapp', W.g.leben <= NachtWelt.SCHWACH); $('#hNerven i').style.width = W.p.nerven + '%';
      }
      if (schicht && !$('#skript').hidden) markiereSkript(W.p.regel);
      haenge($('#blase'), blaseBis, jetzt, W.g.x, W.g.y - (W.kind ? 64 : 88));
      const nahe = NachtWelt.abstand(W.p, W.g) < NachtWelt.NAH; haenge($('#blaseA'), blaseABis, jetzt, W.p.x, W.p.y - 48, nahe ? (W.p.x >= W.g.x ? 120 : -120) : 0);
      requestAnimationFrame(bild);
    }
    requestAnimationFrame(bild);
    window.NACHT = {reiter, zeilenZahl, stockwerke, befehle, lade, ed, B, get W() { return W; }, get schicht() { return schicht; }, schnell: (code, id) => { const s = stockwerke.find(x => x.id === id); return NachtGehirn.schnell(code, s.karte ? () => neueWelt(s) : s.masche, s.befehle); }};
  }
  window.NachtSpiel = {start};
})();
