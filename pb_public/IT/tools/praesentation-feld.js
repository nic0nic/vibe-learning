/* praesentation-feld.js – Schreiben direkt auf der Folie (Präsentationen-Editor)
 *
 * window.PraesentationFeld = {text, bloecke, skript(leer, verhaeltnis)}
 *   text      reine Funktionen auf Markdown-Text: arten, enter, tab, loesche, zurueck, vor, umbrueche, einfuegen, aufraeumen.
 *             einfuegen(v, a, e, text) → {wert, a}: Text aus der Zwischenablage. Zellen aus Excel werden zur Tabelle oder füllen
 *             die Zellen ab dem Cursor, Aufzählungen aus Word werden Listen, mehrere Zeilen in einer Liste je ein Punkt.
 *             Sie gelten im Feld auf der Folie und in der Markdown-Ansicht.
 *   skript()  Quelltext für den Rahmen der Folie. Er ist abgeschottet (eigene Herkunft), deshalb läuft das Feld dort
 *             und redet mit praesentation.js nur über Nachrichten:
 *     hinein: {art:'schreibe', id, text, a, e, punkt:[x,y], opts, platz, nach, einzeilig, fokus}  Feld an der Stelle des Elements öffnen
 *             {art:'feldtext', wert, a, e} Text ersetzen, {art:'zu'} schließen, {art:'fokus'}, {art:'tasten', an}
 *             {art:'satz', …, leer:[ids]}  ids, die nur einen Platzhalter zeigen (den Satz selbst zeichnet der Kern)
 *             Überschrift eines Arbeitsauftrags: schreibe mit id des Auftrags, kopf:true, einzeilig:true, text = Überschrift,
 *             nach = Zeichen der Sozialform dahinter. text, auswahl und klick tragen dann ebenfalls kopf:true.
 *     heraus: {art:'masse', folie, hoehe, el:{id:[x,y,b,h]}, sp:{id:[[x,y,b,h] je Spalte]}, kopf:{id:[x,y,b,h]}, ende}
 *               el = alle Elemente der Folie, auch die in Spalten und Aufträgen (Unsichtbares hat die Höhe 0),
 *               kopf = Überschriften der Arbeitsaufträge, hoehe = Unterkante des letzten Elements,
 *               ende = hier hört die Folie im Vortrag unten auf. Kommt nach jeder Änderung der Lage und nach zeige und satz.
 *             {art:'frei', x, y, nach, in}  Klick auf freie Fläche (neben einer Liste oder Tabelle: klick). nach = id davor auf derselben Ebene oder null,
 *               in = null oder {id, spalte} (Spalten, spalte ab 0) oder {id, spalte:null} (Arbeitsauftrag)
 *             {art:'text', id, wert, a, e}, {art:'auswahl', id, a, e, y}, {art:'klick', id, x, y},
 *             {art:'loesche', id, zurueck:true} Rücktaste im leeren Feld, {art:'rand', id} Rücktaste ganz vorn im Text,
 *             {art:'ueber', id}, {art:'druck'|'hoch', …Taste}, {art:'zieht', x, y}, {art:'ziehtweg'} Datei wieder draußen,
 *             {art:'dateien', dateien, x, y, text?} abgelegt oder eingefügt (dann ohne x, y); text statt Dateien, wenn Text
 *             von außen neben ein Feld gezogen wurde
 *     Alle Koordinaten sind CSS-Pixel im Rahmen. verhaeltnis = Höhe durch Breite der Folie, z. B. 9 / 16.
 *
 * Das Feld ist ein contenteditable mit denselben HTML-Elementen, die reveal aus dem Markdown macht. So bleiben Größe,
 * Umbruch und Farben gleich. Alle Zeichen des Markdown stehen im DOM (Steuerzeichen in .ph/.pm versteckt oder blass):
 * textContent des Feldes ist immer genau der Text. Jede Eingabe ändert den Text, danach wird neu gezeichnet.
 */
(function () {
  'use strict';
  // ---------- Text ----------
  function textteil() {
    const RE_LISTE = /^(\s*)([-*+]|\d{1,9}[.)])(\s+|$)/, RE_KOPF = /^( {0,3}#{1,6})(\s+|$)/, RE_ZITAT = /^\s{0,3}>\s?/;
    const RE_TRENN = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
    // Art jeder Zeile: leer, kopf, liste, listentext, tabelle, trenn, zaun, code, html, zitat, linie, text
    function arten(z, datei) {
      if (typeof z === 'string') z = z.split('\n');
      const r = []; let zaun = '', html = '', kopf = datei && /^---\s*$/.test(z[0]), inListe = false;
      z.forEach((t, i) => {
        const vor = r[i - 1] || 'leer', dazu = a => { r.push(a); if (a !== 'leer') inListe = /^liste/.test(a); };
        if (kopf) { dazu('code'); if (i && /^---\s*$/.test(t)) kopf = false; return; }
        if (zaun) { const zu = t.trim().startsWith(zaun) && !t.trim().replace(/[`~]/g, ''); dazu(zu ? 'zaun' : 'code'); if (zu) zaun = ''; return; }
        const m = /^\s*(```+|~~~+)/.exec(t);
        if (m) { zaun = m[1]; return dazu('zaun'); }
        if (html === '-->' || html === '</style>') { dazu('html'); if (t.includes(html)) html = ''; return; }
        if (!t.trim()) { html = ''; return dazu('leer'); }
        if (html) return dazu('html');
        if (/^\s*<(!--|\/?[a-z])/i.test(t)) {
          html = /^\s*<!--/.test(t) ? (/-->/.test(t) ? '' : '-->') : /^\s*<style/i.test(t) ? (/<\/style>/i.test(t) ? '' : '</style>') : 'leer';
          return dazu('html');
        }
        if (/^---?\s*$/.test(t) || /^ {0,3}([-*_])(\s*\1){2,}\s*$/.test(t) || (/^=+\s*$/.test(t) && vor === 'text')) return dazu('linie');
        if (RE_KOPF.test(t)) return dazu('kopf');
        if (vor === 'tabelle' && r[i - 2] !== 'tabelle' && r[i - 2] !== 'trenn' && RE_TRENN.test(t)) return dazu('trenn');
        if ((vor === 'trenn' || vor === 'tabelle') && t.includes('|')) return dazu('tabelle');
        const n = z[i + 1];
        if (t.includes('|') && n !== undefined && n.includes('|') && n.includes('-') && RE_TRENN.test(n)) return dazu('tabelle');
        if (RE_LISTE.test(t) && !(vor === 'text' && !/^\s*([-*+]|1[.)])\s+\S/.test(t))) return dazu('liste');
        if (RE_ZITAT.test(t)) return dazu('zitat');
        if (/^liste/.test(vor) || (vor === 'leer' && inListe && /^\s{2,}/.test(t))) return dazu('listentext');
        dazu('text');
      });
      return r;
    }
    const zeileBei = (v, p) => { const a = p > 0 ? v.lastIndexOf('\n', p - 1) + 1 : 0, e = v.indexOf('\n', p); return {a, e: e < 0 ? v.length : e, nr: v.slice(0, a).split('\n').length - 1}; };
    const fliesst = a => a === 'text' || a === 'listentext' || a === 'liste' || a === 'zitat';
    // Stellen der senkrechten Striche einer Tabellenzeile
    function striche(t) { const r = []; let c = false; for (let i = 0; i < t.length; i++) { if (t[i] === '\\') i++; else if (t[i] === '`') c = !c; else if (t[i] === '|' && !c) r.push(i); } return r; }
    // Zellen einer Tabellenzeile: [[von, bis]] ohne Leerzeichen am Rand; vor dem Cursor q zählen sie mit (dort wird geschrieben)
    function zellen(t, q) {
      const s = striche(t), g = []; let p = 0;
      s.concat(t.length).forEach(x => { g.push([p, x]); p = x + 1; });
      if (g.length > 1 && !t.slice(...g[0]).trim()) g.shift();
      if (g.length > 1 && !t.slice(...g[g.length - 1]).trim()) g.pop();
      return g.map(([a, b]) => { const x = t.slice(a, b); if (!x.trim()) { const k = Math.min(a + 1, b); return [k, k]; } const bis = a + x.trimEnd().length; return [a + x.search(/\S/), q > bis && q <= b ? q : bis]; });
    }
    // Eingabetaste: {wert, a, offen}; offen = Stelle der zwei Leerzeichen, falls die neue Zeile leer bleibt
    function enter(v, a, e, weich, datei) {
      if (e > a) v = loesche(v, a, e);
      const l = zeileBei(v, a), art = arten(v, datei), hier = art[l.nr], ganz = v.slice(l.a, l.e), zeile = v.slice(l.a, a), rest = v.slice(a, l.e);
      const fertig = (vor, mitte, nach, offen) => ({wert: vor + mitte + nach, a: vor.length + mitte.length, offen});
      if (hier === 'tabelle' || hier === 'trenn') {
        const n = Math.max(1, zellen(ganz).length), leer = !ganz.replace(/[|\s]/g, '');
        if (leer && l.a && art[l.nr + 1] !== 'tabelle' && art[l.nr + 1] !== 'trenn') return fertig(v.slice(0, l.a), '\n', v.slice(l.e));   // leere letzte Zeile: hinaus
        let bis = l.e; if (art[l.nr + 1] === 'trenn') { bis = v.indexOf('\n', l.e + 1); if (bis < 0) bis = v.length; }
        return {wert: v.slice(0, bis) + '\n|' + '  |'.repeat(n) + v.slice(bis), a: bis + 3};
      }
      const m = hier === 'liste' && RE_LISTE.exec(ganz);
      if (m && zeile.length >= m[0].length) {
        if (!ganz.slice(m[0].length).trim()) return fertig(v.slice(0, l.a), l.a && art[l.nr - 1] !== 'leer' ? '\n' : '', v.slice(l.e));      // leerer Punkt beendet die Liste
        if (weich) { const kern = zeile.trimEnd(); return fertig(v.slice(0, l.a) + kern, '  \n' + ' '.repeat(m[0].length), rest.trimStart() + v.slice(l.e), l.a + kern.length); }
        const n = /\d/.test(m[2]) ? parseInt(m[2], 10) + 1 + m[2].slice(-1) : m[2];
        return fertig(v.slice(0, a), '\n' + m[1] + n + (m[3] || ' '), rest.trimStart() + v.slice(l.e));
      }
      if (hier === 'zitat' && zeile) {
        if (!ganz.replace(RE_ZITAT, '').trim()) return fertig(v.slice(0, l.a), '\n', v.slice(l.e));
        return fertig(v.slice(0, l.a) + zeile.trimEnd(), '  \n> ', rest.trimStart() + v.slice(l.e));
      }
      if ((hier === 'text' || hier === 'listentext') && zeile.trim() && !/^s*notes?:\s*$/i.test(zeile)) {
        const kern = zeile.trimEnd(), ein = hier === 'listentext' ? /^\s*/.exec(zeile)[0] : '';
        return fertig(v.slice(0, l.a) + kern, '  \n' + ein, rest.trimStart() + v.slice(l.e), l.a + kern.length);
      }
      if (l.a && !zeile.trim() && fliesst(art[l.nr - 1])) return fertig(v.slice(0, l.a - 1).replace(/ {2,}$/, '') + '\n', '\n', v.slice(a));  // zweites Enter: neuer Absatz
      return fertig(v.slice(0, a), '\n', v.slice(a));
    }
    // Zwei Leerzeichen wieder entfernen, wenn nach dem Umbruch nichts geschrieben wurde; sonst null
    function aufraeumen(v, offen) {
      if (offen == null || v.substr(offen, 3) !== '  \n') return null;
      return v.slice(offen + 3).split('\n')[0].trim() ? null : v.slice(0, offen) + v.slice(offen + 2);
    }
    // Eingefügter Text: sichtbare Zeilenumbrüche im Fließtext
    function umbrueche(text, datei) {
      const z = text.replace(/\r\n?/g, '\n').split('\n'), art = arten(z, datei);
      return z.map((t, i) => fliesst(art[i]) && !/^s*notes?:\s*$/i.test(t) && (art[i + 1] === 'text' || art[i + 1] === 'listentext' || (art[i] === 'zitat' && art[i + 1] === 'zitat' && z[i + 1].replace(RE_ZITAT, '').trim()))
        && !/( {2,}|\\|<br\s*\/?>\s*)$/i.test(t) ? t.trimEnd() + '  ' : t).join('\n');
    }
    const strichfrei = t => t.replace(/\\?\|/g, '\\|');
    const zeileAus = z => '| ' + z.map(t => t.replace(/\s+/g, ' ').trim()).join(' | ') + ' |';
    function einfuegen(v, a, e, roh) {
      if (e > a) v = loesche(v, a, e);
      let t = roh.replace(/\r\n?/g, '\n').replace(/\n+$/, '').replace(/^([ \t]*)[•·◦▪‣\uf0b7\uf0a7][ \t]+/gm, '$1- ').replace(/^([ \t]*\d{1,3}[.)])\t+/gm, '$1 ');
      const l = zeileBei(v, a), art = arten(v), hier = art[l.nr], zeile = v.slice(l.a, l.e), z = t.split('\n');
      const felder = z.map(x => x.split('\t')), breite = Math.max(...felder.map(f => f.length));
      if (hier === 'tabelle') {
        if (breite < 2 && z.length < 2) { t = strichfrei(t); return {wert: v.slice(0, a) + t + v.slice(a), a: a + t.length}; }
        const alle = v.split('\n'); let von = l.nr, bis = l.nr;                     // Zellen ab dem Cursor füllen, Tabelle bei Bedarf vergrößern
        while (von && /^(tabelle|trenn)$/.test(art[von - 1])) von--;
        while (/^(tabelle|trenn)$/.test(art[bis + 1])) bis++;
        const tab = alle.slice(von, bis + 1).map(x => zellen(x).map(([p, q]) => x.slice(p, q))), strich = art.slice(von, bis + 1).indexOf('trenn');
        const inhalt = tab.filter((_, i) => i !== strich), r0 = l.nr - von - (strich >= 0 && l.nr - von > strich ? 1 : 0), c0 = Math.max(0, zellen(zeile, a - l.a).findIndex(([, q]) => a - l.a <= q));
        const spalten = Math.max(c0 + breite, ...tab.map(x => x.length));
        felder.forEach((f, i) => { const r = inhalt[r0 + i] = inhalt[r0 + i] || []; f.forEach((x, k) => { r[c0 + k] = strichfrei(x); }); });
        const neu = inhalt.map(r => zeileAus(Array.from({length: spalten}, (_, i) => r[i] || ''))), letzte = r0 + felder.length - 1;
        if (strich >= 0) neu.splice(strich, 0, zeileAus(Array.from({length: spalten}, (_, i) => tab[strich][i] || '---')));
        const nr = letzte + (strich >= 0 && letzte >= strich ? 1 : 0), kopf = alle.slice(0, von).concat(neu.slice(0, nr)).join('\n');
        return {wert: alle.slice(0, von).concat(neu, alle.slice(bis + 1)).join('\n'), a: kopf.length + (von + nr ? 1 : 0) + zellen(neu[nr])[c0 + felder[felder.length - 1].length - 1][1]};
      }
      const block = (x, zu) => {                             // als eigener Absatz, mit Leerzeilen davor und danach
        const vor = v.slice(0, a).replace(/[ \t]+$/, ''), nach = v.slice(a), w = !vor ? '' : /\n\n$/.test(vor) ? '' : /\n$/.test(vor) ? '\n' : '\n\n';
        return {wert: vor + w + x + (!nach.trim() ? nach : /^\n\n/.test(nach) ? '' : /^\n/.test(nach) ? '\n' : '\n\n') + (nach.trim() ? nach : ''), a: vor.length + w.length + (zu == null ? x.length : zu)};
      };
      if (z.length > 1 && breite > 1 && felder.every(f => f.length === breite) && !/^(zaun|code|html)$/.test(hier)) {
        const m = felder.map(f => zeileAus(f.map(strichfrei))); m.splice(1, 0, '|' + '---|'.repeat(breite));
        const x = m.join('\n'); return block(x, x.length - 2);
      }
      if (hier === 'zaun' || hier === 'code') return {wert: v.slice(0, a) + t + v.slice(a), a: a + t.length};
      const neueArten = arten(z), m = hier === 'liste' && RE_LISTE.exec(zeile);
      if (m && a - l.a >= m[0].length && z.length + (neueArten[0] === 'liste' ? 1 : 0) > 1 && neueArten.every(x => x === 'text' || x === 'leer' || x === 'liste')) {
        const zeichen = m[1] + (/\d/.test(m[2]) ? '1' + m[2].slice(-1) : m[2]) + ' ', leer = !zeile.slice(m[0].length, a - l.a).trim(); let nr = parseInt(m[2], 10) || 0;
        const punkte = z.filter(x => x.trim()).map((x, i) => {
          const y = RE_LISTE.exec(x); if (!i && leer) return x.slice(y ? y[0].length : 0).trim();
          return y ? m[1] + x.trimEnd() : (/\d/.test(m[2]) ? m[1] + (++nr) + m[2].slice(-1) + ' ' : zeichen) + x.trim();
        });
        if (punkte.length > 1 || neueArten[0] === 'liste') {
          t = (leer ? '' : '\n') + punkte.join('\n'); const vor = v.slice(0, a).trimEnd().length < l.a + m[0].trimEnd().length + 1 ? v.slice(0, a) : v.slice(0, a).trimEnd();
          return {wert: vor + t + v.slice(a), a: vor.length + t.length};
        }
      }
      if (/^(liste|tabelle|kopf|zaun)$/.test(neueArten[0]) && zeile.trim() && hier !== 'zitat') return block(umbrueche(t));
      t = umbrueche(t); return {wert: v.slice(0, a) + t + v.slice(a), a: a + t.length};
    }
    // Bereich löschen, ohne das Gerüst einer Tabelle zu zerreißen
    function loesche(v, a, e) {
      const la = zeileBei(v, a), le = zeileBei(v, e), art = arten(v), tab = i => art[i] === 'tabelle' || art[i] === 'trenn';
      if (!tab(la.nr) && !tab(le.nr)) return v.slice(0, a) + v.slice(e);
      const ganzeA = a === la.a || (tab(la.nr) && !v.slice(la.a, a).replace(/[|\s]/g, '')), ganzeE = e === le.e || (tab(le.nr) && !v.slice(e, le.e).replace(/[|\s]/g, ''));
      if (ganzeA && ganzeE && la.nr !== le.nr && !tab(la.nr - 1) && !tab(le.nr + 1)) return v.slice(0, la.a) + v.slice(le.e);
      let p = a, r = '';
      v.slice(a, e).split('\n').forEach((t, i) => {
        const l = zeileBei(v, p), art1 = art[la.nr + i];
        r += (i ? '\n' : '') + (art1 === 'trenn' ? t : art1 === 'tabelle' ? striche(v.slice(l.a, l.e)).filter(x => l.a + x >= p && l.a + x < p + t.length).map(() => ' |').join(' ') : '');
        p += t.length + 1;
      });
      return v.slice(0, a) + r + v.slice(e);
    }
    // Zeilen nach dem Löschen des Umbruchs an der Stelle nl verbinden: {wert, a} oder null
    function verbinde(v, nl) {
      const art = arten(v), l = zeileBei(v, nl), nach = v.slice(nl + 1), a1 = art[l.nr], a2 = art[l.nr + 1], tab = a => a === 'tabelle' || a === 'trenn';
      if (a1 === 'leer') {
        if (tab(a2) && tab(art[l.nr - 1])) return null;
        if (l.a && fliesst(art[l.nr - 1]) && (a2 === 'text' || a2 === 'listentext') && !/ {2,}\n$/.test(v.slice(0, l.a))) return {wert: v.slice(0, l.a - 1) + '  \n' + nach, a: l.a + 2};
        return {wert: v.slice(0, l.a) + nach, a: l.a};
      }
      if (a2 === 'leer') return {wert: v.slice(0, nl) + nach.replace(/^[^\n]*/, ''), a: nl};
      if (tab(a1) || tab(a2)) return null;
      const kern = l.a + v.slice(l.a, nl).trimEnd().length, vorsatz = (RE_LISTE.exec(nach.split('\n')[0]) || RE_ZITAT.exec(nach) || RE_KOPF.exec(nach) || /^\s*/.exec(nach))[0];
      return {wert: v.slice(0, kern) + nach.slice(vorsatz.length), a: kern};
    }
    const zelleBei = (zeile, q) => zellen(zeile, q).find(([a, b]) => q >= a && q <= b);
    // Rücktaste: {wert, a} oder null (nichts zu tun); breite = so viele Zeichen löscht der Browser
    function zurueck(v, p, breite) {
      const l = zeileBei(v, p), art = arten(v), zeile = v.slice(l.a, l.e), hier = art[l.nr];
      if (hier === 'tabelle') { const c = zelleBei(zeile, p - l.a); if (!c || p - l.a === c[0]) return null; breite = Math.min(breite, p - l.a - c[0]); }
      const m = {liste: RE_LISTE, kopf: RE_KOPF, zitat: RE_ZITAT}[hier], x = m && m.exec(zeile);
      if (x && x[0] && p === l.a + x[0].length) {
        if (hier === 'liste' && x[1]) { const n = Math.min(x[1].length, /\d/.test(x[2]) ? 3 : 2); return {wert: v.slice(0, l.a) + v.slice(l.a + n), a: p - n}; }
        const kern = zeile.slice(x[0].length), oben = hier === 'liste' && /^liste/.test(art[l.nr - 1] || '') ? '\n' : '', unten = hier === 'liste' && kern && art[l.nr + 1] === 'liste' ? '\n' : '';
        return {wert: v.slice(0, l.a) + oben + kern + unten + v.slice(l.e), a: l.a + oben.length};
      }
      if (p === l.a || (hier === 'listentext' && !v.slice(l.a, p).trim())) return l.a ? verbinde(v, l.a - 1) : null;
      breite = Math.min(breite, p - l.a);
      return {wert: v.slice(0, p - breite) + v.slice(p), a: p - breite};
    }
    // Entfernen-Taste
    function vor(v, p, breite) {
      const l = zeileBei(v, p), art = arten(v), zeile = v.slice(l.a, l.e);
      if (art[l.nr] === 'tabelle') { const c = zelleBei(zeile, p - l.a); if (!c || p - l.a === c[1]) return null; breite = Math.min(breite, c[1] - (p - l.a)); }
      if (!v.slice(p, l.e).trim()) return l.e < v.length ? verbinde(v, l.e) : null;
      breite = Math.min(breite, l.e - p);
      return {wert: v.slice(0, p) + v.slice(p + breite), a: p};
    }
    // Tab: in Listen einrücken, in Tabellen zur nächsten Zelle; sonst null
    function tab(v, a, zurueck_) {
      const l = zeileBei(v, a), art = arten(v), zeile = v.slice(l.a, l.e);
      if (art[l.nr] === 'tabelle') {
        const c = zellen(zeile, a - l.a), d = zurueck_ ? -1 : 1; let i = c.findIndex(([, b]) => a - l.a <= b); if (i < 0) i = c.length - 1;
        if (c[i + d]) return {wert: v, a: l.a + c[i + d][0], e: l.a + c[i + d][1]};
        const z = v.split('\n'); let n = l.nr + d; if (art[n] === 'trenn') n += d;
        if (art[n] !== 'tabelle') return zurueck_ ? {wert: v, a} : enter(v, l.e, l.e);
        const start = z.slice(0, n).join('\n').length + (n ? 1 : 0), y = zellen(z[n]), k = y[zurueck_ ? y.length - 1 : 0];
        return {wert: v, a: start + k[0], e: start + k[1]};
      }
      const m = art[l.nr] === 'liste' && RE_LISTE.exec(zeile); if (!m) return null;
      const n = /\d/.test(m[2]) ? 3 : 2;
      if (zurueck_) { const w = Math.min(m[1].length, n); return {wert: v.slice(0, l.a) + v.slice(l.a + w), a: Math.max(l.a, a - w)}; }
      let oben = -1;                                         // höchstens eine Ebene tiefer als der Punkt darüber, sonst würde Code daraus
      for (let i = l.nr - 1; i >= 0 && /^(liste|leer)/.test(art[i]); i--) if (art[i] === 'liste') { const o = RE_LISTE.exec(v.split('\n')[i]); oben = o[1].length + (/\d/.test(o[2]) ? 3 : 2); break; }
      if (m[1].length >= oben) return {wert: v, a};
      return {wert: v.slice(0, l.a) + ' '.repeat(n) + v.slice(l.a), a: a + n};
    }
    // Pfeil hoch und runter in Tabellen: gleiche Spalte; über den Rand hinaus zur nächsten Zeile mit Text, sonst null (dort bleibt der Cursor stehen)
    function senkrecht(v, a, d) {
      const l = zeileBei(v, a), art = arten(v); if (art[l.nr] !== 'tabelle') return null;
      const z = v.split('\n'), k = Math.max(0, zellen(z[l.nr], a - l.a).findIndex(([, b]) => a - l.a <= b)); let n = l.nr + d;
      while (art[n] === 'trenn' || art[n] === 'leer') n += d;
      if (z[n] === undefined) return null;
      const start = z.slice(0, n).join('\n').length + (n ? 1 : 0), c = art[n] === 'tabelle' && zellen(z[n]), x = c && c[Math.min(k, c.length - 1)];
      return start + (x ? Math.min(x[1], x[0] + Math.max(0, a - l.a - zellen(z[l.nr])[k][0])) : d > 0 ? (RE_LISTE.exec(z[n]) || RE_KOPF.exec(z[n]) || RE_ZITAT.exec(z[n]) || [''])[0].length : z[n].trimEnd().length);
    }
    return {arten, senkrecht, zeileBei, zellen, enter, aufraeumen, umbrueche, einfuegen, loesche, zurueck, vor, tab, RE_LISTE, RE_KOPF, RE_ZITAT};
  }

  // ---------- Darstellung: Markdown → HTML mit allen Zeichen ----------
  function darstellung(T) {
    const esc = s => s.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
    const H = s => s ? `<span class="ph">${esc(s)}</span>` : '', M = s => s ? `<span class="pm">${esc(s)}</span>` : '';
    const RE = /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)|(\*\*|__)(?=\S)([\s\S]*?\S)\3|(~~)(?=\S)([\s\S]*?\S)~~|(\*)(?=[^\s*])([\s\S]*?[^\s*])\*(?!\*)|(?<![\p{L}\p{N}])(_)(?=[^\s_])([\s\S]*?[^\s_])_(?![\p{L}\p{N}])|(!?)\[([^\]\n]*)\]\(([^)\n]*)\)|<!--[\s\S]*?-->|<\/?[a-zA-Z][^>\n]*>|\\[\\`*_{}[\]()#+\-.!|~]/gu;
    function inline(s) {
      let r = '', p = 0;
      for (const m of s.matchAll(RE)) {
        r += esc(s.slice(p, m.index)); p = m.index + m[0].length;
        if (m[1]) r += M(m[1]) + `<code>${esc(m[2])}</code>` + M(m[1]);
        else if (m[3]) r += M(m[3]) + `<strong>${inline(m[4])}</strong>` + M(m[3]);
        else if (m[5]) r += M('~~') + `<del>${inline(m[6])}</del>` + M('~~');
        else if (m[7]) r += M('*') + `<em>${inline(m[8])}</em>` + M('*');
        else if (m[9]) r += M('_') + `<em>${inline(m[10])}</em>` + M('_');
        else if (m[13] !== undefined) r += m[11] ? `<span class="pb">${esc(m[0])}</span>` : M('[') + `<span class="pl">${inline(m[12])}</span>` + M(`](${m[13]})`);
        else if (m[0][0] === '\\') r += M('\\') + esc(m[0][1]);
        else r += M(m[0]);
      }
      return r + esc(s.slice(p));
    }
    const rand = {kopf: [0, 20], text: [20, 20], liste: [0, 0], tabelle: [0, 0], code: [20, 20], zitat: [20, 20], html: [0, 0], linie: [10, 10]};
    // → [html je Block]; opt: {einzeilig, platz, nach}, cursor = Stelle, bis zu der Leerzeichen am Rand sichtbar bleiben
    function bloecke(v, opt, cursor) {
      const cz = cursor == null ? {nr: -1} : T.zeileBei(v, cursor), qBei = i => i === cz.nr ? cursor - cz.a : undefined;
      const platz = ` data-platz="${esc(opt.platz || '')}"`;
      if (opt.einzeilig) return [`<h2 class="pz"${v ? '' : platz}${opt.nach ? ` data-nach=" ${opt.nach}"` : ''}>${v ? esc(v) : '<br>'}</h2>`];
      const z = v.split('\n'), art = T.arten(z), letzte = z.length - 1, nl = i => i < letzte ? H('\n') : '';
      const inhalt = (t, i, weg) => { let m = i < letzte && /( {2,}|\\)$/.exec(t); const q = qBei(i) - weg; if (m && m[1] !== '\\' && q > m.index) m = q < t.length ? {index: q, 1: t.slice(q)} : null; return (inline(m ? t.slice(0, m.index) : t) || '<br>') + (m ? H(m[1]) : ''); };
      const out = []; let i = 0;
      const block = (a, html, o) => out.push({a, html, o});          // § steht für den Stil des Blocks
      const solange = f => { const von = i; while (i <= letzte && f(i)) i++; return von; };
      while (i <= letzte) {
        const a = art[i];
        if (a === 'leer') { block('leer', `<div class="pz leer"${letzte ? '' : platz}§>${H(z[i])}<br>${nl(i)}</div>`); i++; continue; }
        if (a === 'kopf') {
          const m = T.RE_KOPF.exec(z[i]), n = m[1].trim().length, r = z[i].slice(m[0].length);
          block('kopf', `<h${n} class="pz"${r || letzte ? '' : platz}§><span class="pm kz">${esc(m[0])}</span>${inline(r) || '<br>'}${nl(i)}</h${n}>`); i++; continue;
        }
        if (/^liste/.test(a)) {
          const folgt = j => { while (art[j] === 'leer') j++; return j <= letzte && /^liste/.test(art[j]); };
          const von = solange(j => /^liste/.test(art[j]) || (art[j] === 'leer' && folgt(j)));
          const tiefen = [], zahlen = []; let d = 0, r = '';
          for (let j = von; j < i; j++) {
            if (art[j] === 'leer') { r += `<li class="pz leer ohne" style="--h:20px">${H(z[j])}<br>${nl(j)}</li>`; continue; }
            const m = art[j] === 'liste' && T.RE_LISTE.exec(z[j]);
            if (!m) { const w = /^\s*/.exec(z[j])[0]; r += `<li class="pz ohne" style="--t:${d}">${H(w)}${inhalt(z[j].slice(w.length), j, w.length)}${nl(j)}</li>`; continue; }
            while (tiefen.length > 1 && m[1].length < tiefen[tiefen.length - 1]) tiefen.pop();
            if (!tiefen.length || m[1].length >= tiefen[tiefen.length - 1] + 2) tiefen.push(m[1].length);
            d = tiefen.length - 1; zahlen.length = Math.min(zahlen.length, d + 1);
            const num = /\d/.test(m[2]); if (num) zahlen[d] = zahlen[d] === undefined ? parseInt(m[2], 10) : zahlen[d] + 1;
            r += `<li class="pz" style="--t:${d};list-style-type:${num ? 'decimal' : ['disc', 'square', 'circle'][Math.min(d, 2)]}"${num ? ` value="${zahlen[d]}"` : ''}>${H(m[0])}${inhalt(z[j].slice(m[0].length), j, m[0].length)}${nl(j)}</li>`;
          }
          block('liste', `<ul§>${r}</ul>`); continue;
        }
        if (a === 'tabelle' || a === 'trenn') {
          const von = solange(j => art[j] === 'tabelle' || art[j] === 'trenn'), t = art[von + 1] === 'trenn' && von + 1 < i ? von + 1 : -1;
          const lage = t < 0 ? [] : T.zellen(z[t]).map(([x, y]) => { const s = z[t].slice(x, y); return /^:.*:$/.test(s) ? 'center' : /:$/.test(s) ? 'right' : /^:/.test(s) ? 'left' : ''; });
          let r = '';
          for (let j = von; j < i; j++) {
            if (j === t) continue;
            const c = T.zellen(z[j], qBei(j)), kopf = j === von && t > 0, tag = kopf ? 'th' : 'td'; let p = 0;
            const ende = z[j].slice(c[c.length - 1][1]), zu = kopf ? H(ende + '\n' + z[t]) + nl(t) : H(ende) + nl(j);
            r += '<tr class="pz">' + c.map(([x, y], k) => { const vor = z[j].slice(p, x); p = y; return `<${tag}${x === y ? ' class="lz"' : ''}${lage[k] ? ` align="${lage[k]}"` : ''}>${H(vor)}${inline(z[j].slice(x, y)) || '<br>'}${k === c.length - 1 ? zu : ''}</${tag}>`; }).join('') + '</tr>';
          }
          block('tabelle', `<table§><tbody>${r}</tbody></table>`); continue;
        }
        if (a === 'zaun' || a === 'code') {
          const von = i++; while (i <= letzte && art[i] === 'code') i++; if (art[i] === 'zaun') i++;
          block('code', `<pre class="code-wrapper"§><code class="hljs">${z.slice(von, i).map((t, k) => `<span class="pz${art[von + k] === 'zaun' ? ' zaun' : ''}">${esc(t) || '<br>'}${nl(von + k)}</span>`).join('')}</code></pre>`); continue;
        }
        if (a === 'zitat') { const von = solange(j => art[j] === 'zitat'); block('zitat', `<blockquote§><p>${z.slice(von, i).map((t, k) => { const m = T.RE_ZITAT.exec(t)[0]; return `<span class="pz">${H(m)}${inhalt(t.slice(m.length), von + k, m.length)}${nl(von + k)}</span>`; }).join('')}</p></blockquote>`); continue; }
        if (a === 'html' || a === 'linie') { block(a, `<div class="pz roh"§>${esc(z[i])}${nl(i)}</div>`); i++; continue; }
        const von = solange(j => art[j] === 'text');
        block('text', `<p§>${z.slice(von, i).map((t, k) => `<span class="pz">${inhalt(t, von + k, 0)}${nl(von + k)}</span>`).join('')}</p>`);
      }
      // Abstände wie zwischen den fertigen Absätzen: entweder die Leerzeile oder der Rand über dem Block
      let davor = null, leer = false;
      return out.map((b, k) => {
        let stil = '';
        if (b.a === 'leer') {
          const n = out.slice(k).find(x => x.a !== 'leer');
          stil = `--h:${davor && n ? leer ? 20 : Math.max(rand[davor][1], rand[n.a][0]) : 0}px`; leer = true;
        } else { const o = davor && !leer ? Math.max(rand[davor][1], rand[b.a][0]) : 0; if (o) stil = `--o:${o}px`; davor = b.a; leer = false; }
        return b.html.replace('§', stil && ` style="${stil}"`);
      });
    }
    return {bloecke, inline};
  }

  // ---------- Im Rahmen ----------
  const CSS = v => `
html,html.reveal-full-page{height:auto!important;overflow:hidden!important}
body,body.reveal-viewport{height:${v * 100}vw!important;overflow:visible!important}
.bearbeiten .reveal{height:${v * 100}vw!important;overflow:visible!important}
.bearbeiten .controls,.bearbeiten .progress{display:none!important}
.bearbeiten .slides [data-pe]{cursor:text}
.bearbeiten .pe-platz{opacity:.38}
.bearbeiten img.pe-fehlt{min-width:320px;min-height:180px;border:3px dashed #93a1a1;font-size:30px;box-sizing:border-box}
.pe-weg{display:none!important}
.pe-feld{outline:0!important;position:relative;caret-color:#268bd2;overflow-wrap:break-word}
.reveal .pe-feld>*{margin-top:var(--o,0px)!important;margin-bottom:0!important}
.reveal .pe-feld blockquote p{margin:0;display:block}
.pe-feld .pz{white-space:pre-wrap;position:relative}
.pe-feld p .pz,.pe-feld pre .pz{display:block}
.pe-feld li.pz{margin-left:calc(var(--t,0)*80px)}
.pe-feld li.ohne{list-style:none}
.pe-feld .leer{height:var(--h);line-height:var(--h);overflow:hidden}
.pe-feld .leer.an,.pe-feld .leer[data-platz]{height:auto;line-height:inherit;overflow:visible}
.pe-feld .ph{display:none}
.pe-feld .pm{display:none;opacity:.42;font-weight:400;font-style:normal;font-size:.8em}
.pe-feld .an .pm{display:inline}
.reveal .pe-feld .an .kz{display:inline-block;width:4em;margin-left:-4em;text-align:right;font:400 26px/1 monospace;text-transform:none;vertical-align:.25em;white-space:pre}
.pe-feld .pb{opacity:.6;font-size:.7em}
.pe-feld .pl{color:var(--r-link-color,#268bd2)}
.pe-feld .roh{font:24px/1.35 monospace;opacity:.55;text-align:left}
.pe-feld .zaun{opacity:.4}
.pe-feld [data-platz]::before{content:attr(data-platz);position:absolute;left:0;right:0;opacity:.35;pointer-events:none}
.pe-feld [data-nach]::after{content:attr(data-nach)}
.pe-feld .lz{min-width:1.2em}
`;
  function rahmen(T, D, start) {
    let ed = null, F = null, v = '', b = [], weg = [], leer = start.leer, warten = 0, auftrag = null, komp = false, maus = false, tasten = false, altR = false, offen = null, letzteAuswahl = '', ganz = null, anZ = null, hoehe = 0, not = null;
    const doc = document, senden = n => parent.postMessage(n, '*'), an = () => !!doc.body && doc.body.classList.contains('bearbeiten');
    const st = doc.createElement('style'); st.textContent = start.css; doc.addEventListener('DOMContentLoaded', () => doc.head.append(st));
    const da = () => window.Reveal && Reveal.isReady && Reveal.isReady(), jetzt = () => da() ? Reveal.getCurrentSlide() : null;

    // Lage aller Elemente der Folie
    let geplant = false, gemessen = '';
    const messen = () => { if (geplant) return; geplant = true; requestAnimationFrame(messe); };
    const rund = r => [r.left, r.top, r.width, r.height].map(x => Math.round(x * 10) / 10);
    const spaltenVon = e => [...e.children].filter(k => !/^(STYLE|SCRIPT)$/.test(k.tagName));
    const dazu = (o, id, n) => {                             // mehrere Teile eines Elements: gemeinsames Rechteck
      const a = o[id]; if (!a) { o[id] = n; return; }
      const x = Math.min(a[0], n[0]), y = Math.min(a[1], n[1]);
      o[id] = [x, y, Math.max(a[0] + a[2], n[0] + n[2]) - x, Math.max(a[1] + a[3], n[1] + n[3]) - y].map(z => Math.round(z * 10) / 10);
    };
    function messe() {
      geplant = false;
      const s = jetzt(); if (!s || warten) return;
      const el = {}, sp = {}, kopf = {};
      let unten = 0;
      s.querySelectorAll('[data-pe],[data-pe-kopf]').forEach(e => {
        const r = e.getBoundingClientRect(); if (!r.width && !r.height) return;
        const id = e.dataset.pe; unten = Math.max(unten, r.bottom);
        if (!id) return dazu(kopf, e.dataset.peKopf, rund(r));
        dazu(el, id, rund(r));
        if (e.dataset.peArt === 'spalten' && !sp[id]) sp[id] = spaltenVon(e).map(k => rund(k.getBoundingClientRect()));
      });
      const n = {art: 'masse', folie: +s.dataset.folie, hoehe: Math.ceil(unten), el, sp, kopf, ende: Math.round(doc.querySelector('.reveal .slides').getBoundingClientRect().bottom * 10) / 10};
      const k = JSON.stringify(n); if (k === gemessen) return; gemessen = k;
      senden(n);
    }
    // Klick neben alle Elemente: In welchem Behälter liegt er, und hinter welchem Element?
    function freieStelle(ziel, x, y) {
      const s = jetzt(), h = ziel.closest && ziel.closest('[data-pe]'); if (!s) return {nach: null, in: null};
      let wo = h || s, drin = null;
      if (h) {
        drin = {id: h.dataset.pe, spalte: null};
        if (h.dataset.peArt === 'spalten') {                 // zwischen zwei Spalten zählt die nähere
          const l = spaltenVon(h), weit = k => { const r = k.getBoundingClientRect(); return Math.max(r.left - x, x - r.right, 0); };
          drin.spalte = l.reduce((m, k, i) => weit(k) < weit(l[m]) ? i : m, 0); wo = l[drin.spalte] || h;
        }
      }
      const el = {}, uhr = [];
      [wo, ...wo.querySelectorAll('[data-pe]')].forEach(e => {
        if (e === h || !e.dataset.pe || e.parentElement.closest('[data-pe]') !== h) return;
        const r = e.getBoundingClientRect(); if (!r.width && !r.height) return;
        dazu(el, e.dataset.pe, rund(r)); if (e.dataset.peArt === 'countdown') uhr.push(e.dataset.pe);
      });
      const ids = Object.keys(el); let nach = null, vorn = true;
      ids.forEach(id => {                                    // der Countdown schwebt, seine Lage sagt nichts; steht er ganz vorn, bleibt er dort
        if (uhr.includes(id)) { if (vorn) nach = id; return; }
        vorn = false; if (el[id][1] + el[id][3] / 2 <= y) nach = id;
      });
      // Listen und Tabellen sind nur so breit wie ihr Inhalt: Ein Klick daneben meint trotzdem sie
      const w = wo.getBoundingClientRect(), neben = x >= w.left && x <= w.right && ids.find(id => y >= el[id][1] && y <= el[id][1] + el[id][3] && [...wo.querySelectorAll('[data-pe]')].some(e => e.dataset.pe === id && /^(text|titel)$/.test(e.dataset.peArt)));
      return neben ? {klick: neben} : {nach, in: drin};
    }
    const seher = window.ResizeObserver && new ResizeObserver(() => messen());
    // Der Kern ruft das nach jedem Zeichnen auf (vor layout)
    window.PraesNach = function () {
      doc.querySelectorAll('.slides [data-pe]').forEach(e => { if (leer.includes(e.dataset.pe)) e.classList.add('pe-platz'); });
      doc.querySelectorAll('.slides img').forEach(i => { const f = () => { i.classList.add('pe-fehlt'); neuLayout(); }; if (i.complete && !i.naturalWidth) i.classList.add('pe-fehlt'); else i.addEventListener('error', f); });
      ed = null; F = null; warten = Math.max(0, warten - 1);
      Promise.resolve().then(() => { if (!warten && auftrag) { const a = auftrag; auftrag = null; oeffne(a); } messen(); });
      if (seher) { seher.disconnect(); doc.querySelectorAll('.slides section, .slides [data-pe]').forEach(s => seher.observe(s)); }
      doc.querySelectorAll('.slides img').forEach(i => { if (!i.complete) i.addEventListener('load', neuLayout); });
      gemessen = '';
    };
    function neuLayout() { if (da() && !warten) { Reveal.layout(); const s = jetzt(); hoehe = s ? s.scrollHeight : 0; } messen(); }

    // ---- Feld öffnen und schließen ----
    function oeffne(n) {
      schliesse(true);
      const s = jetzt(); if (!s) return;
      const k = [...s.querySelectorAll('[data-pe],[data-pe-kopf]')].filter(e => (n.kopf ? e.dataset.peKopf : e.dataset.pe) === n.id), h0 = s.scrollHeight, y0 = k.length ? k[0].getBoundingClientRect().top : 0;
      ed = doc.createElement('div'); ed.className = 'pe-feld'; ed.contentEditable = 'true'; ed.spellcheck = true; ed.lang = 'de';
      if (n.kopf) ed.dataset.peKopf = n.id; else { ed.dataset.pe = n.id; ed.dataset.peArt = k.length ? k[0].dataset.peArt : 'text'; }
      const o = n.opts || {};
      if (o.ausrichtung) ed.style.textAlign = {links: 'left', mitte: 'center', rechts: 'right'}[o.ausrichtung];
      if (o.groesse && o.groesse !== 1) ed.style.fontSize = o.groesse + 'em';
      if (k.length) k[0].before(ed); else s.append(ed);
      if (seher) seher.observe(ed);
      weg = k; k.forEach(e => e.classList.add('pe-weg'));
      F = n; v = n.text; b = []; offen = null; anZ = null; letzteAuswahl = '';
      zeichne();
      if (k.length) {                                          // Ränder so setzen, dass beim Öffnen nichts springt
        const m = Reveal.getScale() || 1, dy = (y0 - ed.getBoundingClientRect().top) / m;
        if (Math.abs(dy) < 80) ed.style.marginTop = dy + 'px';
        const dh = h0 - s.scrollHeight; if (Math.abs(dh) < 80) ed.style.marginBottom = dh + 'px';
      }
      let a = n.a, e = n.e;
      if (n.punkt) { const p = stelleBei(n.punkt[0], n.punkt[1]); a = e = p == null ? v.length : p; }
      if (a == null) a = e = v.length; if (e == null) e = a;
      a = Math.min(a, v.length); e = Math.min(e, v.length);
      F.a = a; F.e = e;
      if (n.fokus !== false) { ed.focus({preventScroll: true}); setzeAuswahl(a, e); }
      neuLayout(); meldeAuswahl();
    }
    function schliesse(still) {
      if (!ed) return;
      const w = weg, e = ed; ed = null; F = null; weg = []; anZ = null;
      w.forEach(x => x.classList.remove('pe-weg')); e.remove(); if (!still) neuLayout();
    }
    function stelleBei(x, y) {
      let n, o;
      if (doc.caretPositionFromPoint) { const p = doc.caretPositionFromPoint(x, y); if (p) { n = p.offsetNode; o = p.offset; } }
      else if (doc.caretRangeFromPoint) { const r = doc.caretRangeFromPoint(x, y); if (r) { n = r.startContainer; o = r.startOffset; } }
      return n && ed.contains(n) ? zahl(n, o) : null;
    }

    // ---- Zeichnen, Auswahl ----
    function zeichne(cursor) {
      const neu = D.bloecke(v, F, cursor), alt = b; let i = 0, j = 0;
      while (i < neu.length && i < b.length && neu[i] === b[i]) i++;
      while (j < neu.length - i && j < b.length - i && neu[neu.length - 1 - j] === b[b.length - 1 - j]) j++;
      b = neu;
      if (neu.length - i - j === 1 && alt.length - i - j === 1 && nurZeilen(ed.children[i], alt[i], neu[i])) return;
      tausche(ed, [...ed.children].slice(i, alt.length - j), neu.slice(i, neu.length - j).join(''), ed.children[alt.length - j]);
    }
    function tausche(wo, weg, html, vor) {
      const t = doc.createElement('template'); t.innerHTML = html; wo.insertBefore(t.content, vor || null); weg.forEach(k => k.remove());
    }
    // Lange Tabellen und Listen: nur die geänderten Zeilen neu zeichnen
    function nurZeilen(e, alt, neu) {
      const m = /^<(table|ul)[^>]*>(<tbody>)?/, x = m.exec(alt), y = m.exec(neu); if (!x || !y || x[0] !== y[0]) return false;
      const zu = x[1] === 'ul' ? '</ul>' : '</tbody></table>', teile = (s, k) => s.slice(k.length, -zu.length).split(/(?=<tr class="pz">|<li class="pz)/);
      const a = teile(alt, x[0]), n = teile(neu, y[0]), wo = x[2] ? e.firstChild : e; if (wo.children.length !== a.length) return false;
      let i = 0, j = 0;
      while (i < n.length && i < a.length && n[i] === a[i]) i++;
      while (j < n.length - i && j < a.length - i && n[n.length - 1 - j] === a[a.length - 1 - j]) j++;
      const html = n.slice(i, n.length - j).join('');
      tausche(wo, [...wo.children].slice(i, a.length - j), html, wo.children[a.length - j]);
      return true;
    }
    const zahl = (n, o) => { const r = doc.createRange(); r.setStart(ed, 0); r.setEnd(n, o); return r.toString().length; };
    function ort(p) {
      const w = doc.createTreeWalker(ed, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let n = 0, pm = null, danach = null, davor = null;
      while (w.nextNode()) {
        const k = w.currentNode;
        if (k.nodeType === 1) { if (k.tagName === 'BR') { const s = [k.parentNode, [...k.parentNode.childNodes].indexOf(k)]; if (n === p) return s; if (n > p) { danach = danach || s; break; } davor = s; } continue; }
        const l = k.length, x = k.parentElement;
        if (!x.closest('.ph')) {
          if (p >= n && p <= n + l) { if (!x.closest('.pm')) return [k, p - n]; pm = pm || [k, p - n]; }
          else if (n > p) { danach = [k, 0]; break; } else davor = [k, l];
        }
        n += l;
      }
      return pm || danach || davor || [ed, 0];
    }
    function setzeAuswahl(a, e) {
      const setz = () => { const x = ort(a), y = e === a ? x : ort(e); getSelection().setBaseAndExtent(x[0], x[1], y[0], y[1]); };
      setz(); markiereZeile(); setz();
    }
    function auswahl() {
      const s = getSelection();
      if (!s.rangeCount || !ed.contains(s.anchorNode) || !ed.contains(s.focusNode)) return [F.a, F.e];
      if (ganz && [s.anchorNode, s.anchorOffset, s.focusNode, s.focusOffset].every((x, i) => x === ganz[i])) return [ganz[4], v.length];
      const r = s.getRangeAt(0); return [zahl(r.startContainer, r.startOffset), zahl(r.endContainer, r.endOffset)];
    }
    // Steuerzeichen (**, ##) nur in der Zeile mit dem Cursor zeigen
    function markiereZeile() {
      const f = getSelection().focusNode, n = ed && f && ed.contains(f) && doc.activeElement === ed && doc.hasFocus() ? (f.nodeType === 1 ? f : f.parentElement).closest('.pz') : null;
      if (n === anZ) { if (n) n.classList.add('an'); return false; }
      if (anZ) anZ.classList.remove('an'); anZ = n; if (n) n.classList.add('an');
      return true;
    }
    function meldeAuswahl() {
      if (!ed) return;
      const [a, e] = auswahl(), k = a + ',' + e; F.a = a; F.e = e;
      if (k === letzteAuswahl) return; letzteAuswahl = k;
      const s = getSelection(); let y = null;
      if (s.rangeCount) { let r = s.getRangeAt(0).getBoundingClientRect(); if (!r.height) r = (anZ || ed).getBoundingClientRect(); y = [r.top, r.bottom]; }
      senden(Object.assign({art: 'auswahl', id: F.id, a, e, y}, F.kopf && {kopf: true}));
    }
    function setze(wert, a, e) {
      const anders = wert !== v; v = wert; if (e == null) e = a;
      ganz = null; if (anders) zeichne(a);
      setzeAuswahl(a, e);
      const s = jetzt(), h = s.scrollHeight; if (h !== hoehe) { hoehe = h; Reveal.layout(); }
      if (anders) { F.a = a; F.e = e; letzteAuswahl = ''; senden(Object.assign({art: 'text', id: F.id, wert: v, a, e}, F.kopf && {kopf: true})); messen(); }
      meldeAuswahl();
    }
    function fuegeEin(a, e, t) { if (F.einzeilig) return ersetze(a, e, t.trim()); const r = T.einfuegen(v, a, e, t); offen = null; setze(r.wert, r.a); }
    function ersetze(a, e, text) {
      if (F.einzeilig) text = text.replace(/\s*\n\s*/g, ' ');
      else if (T.arten(v)[T.zeileBei(v, a).nr] === 'tabelle') text = text.replace(/\s*\n\s*/g, ' ').replace(/(?<!\\)\|/g, '\\|');
      const w = e > a ? F.einzeilig ? v.slice(0, a) + v.slice(e) : T.loesche(v, a, e) : v;
      setze(w.slice(0, a) + text + w.slice(a), a + text.length);
    }
    // Umbruch ohne Text dahinter: Leerzeichen wieder weg, sobald der Cursor die Zeile verlässt
    function raeume() {
      if (offen == null || !ed) return;
      const [a] = auswahl(); if (T.zeileBei(v, a).a === offen + 3) return;
      const o = offen, w = T.aufraeumen(v, o); offen = null;
      if (w != null) setze(w, a > o ? Math.max(o, a - 2) : a);
    }
    function eingabe(ev) {
      if (!ed || !ed.contains(ev.target)) return;
      const t = ev.inputType;
      if (ev.isComposing || t === 'insertCompositionText') return;
      ev.preventDefault();
      let [a, e] = auswahl(); const z = ev.getTargetRanges ? ev.getTargetRanges()[0] : null;
      if (t === 'insertParagraph' || t === 'insertLineBreak') return neueZeile(t === 'insertLineBreak');
      if (t === 'insertText' || t === 'insertReplacementText') {
        const d = ev.data != null ? ev.data : ev.dataTransfer ? ev.dataTransfer.getData('text/plain') : '';
        if (t !== 'insertText' && z) { a = zahl(z.startContainer, z.startOffset); e = zahl(z.endContainer, z.endOffset); }
        return ersetze(a, e, d);
      }
      if (/^delete/.test(t)) {
        if (e > a) return setze(F.einzeilig ? v.slice(0, a) + v.slice(e) : T.loesche(v, a, e), a);
        const rueck = /Backward/.test(t), n = z ? Math.abs(rueck ? a - zahl(z.startContainer, z.startOffset) : zahl(z.endContainer, z.endOffset) - a) : 1;
        if (rueck && a === 0) return;                          // siehe keydown
        const zeichen = rueck ? [...v.slice(Math.max(0, a - 2), a)].pop() || '' : [...v.slice(a, a + 2)][0] || '', w = Math.max(n, zeichen.length);
        if (F.einzeilig) return rueck ? setze(v.slice(0, a - w) + v.slice(a), a - w) : setze(v.slice(0, a) + v.slice(a + w), a);
        const r = (rueck ? T.zurueck : T.vor)(v, a, w);
        if (r) setze(r.wert, r.a);
      }
    }
    function neueZeile(weich) {
      if (F.einzeilig) return senden({art: 'druck', key: 'Tab', code: 'Tab'});
      const [a, e] = auswahl(), r = T.enter(v, a, e, weich);
      offen = null; setze(r.wert, r.a); offen = r.offen == null ? null : r.offen;
    }
    window.addEventListener('beforeinput', eingabe, true);
    window.addEventListener('compositionstart', () => { komp = true; }, true);
    window.addEventListener('compositionend', () => {
      komp = false; if (!ed) return;
      const [a, e] = auswahl(), w = ed.textContent; ed.textContent = ''; b = []; if (w === v) { zeichne(); setzeAuswahl(a, e); } else setze(w, a, e);
    }, true);
    window.addEventListener('dragstart', e => e.preventDefault(), true);
    // Von außen gezogen: Dateien und Text
    let ziehStelle = '';
    ['dragenter', 'dragover'].forEach(t => window.addEventListener(t, e => {
      e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      const k = e.clientX + ',' + e.clientY; if (k === ziehStelle) return; ziehStelle = k;
      senden({art: 'zieht', x: e.clientX, y: e.clientY});
    }, true));
    window.addEventListener('dragleave', e => { if (!e.relatedTarget) { ziehStelle = ''; senden({art: 'ziehtweg'}); } }, true);
    window.addEventListener('drop', e => {
      e.preventDefault(); ziehStelle = '';
      const x = e.clientX, y = e.clientY, d = [...e.dataTransfer.files], t = d.length ? '' : e.dataTransfer.getData('text/plain').replace(/\r\n?/g, '\n');
      if (t && ed && ed.contains(e.target)) { const p = stelleBei(x, y); senden({art: 'ziehtweg'}); if (p != null) { ed.focus({preventScroll: true}); fuegeEin(p, p, t); } return; }
      senden(d.length || !t ? {art: 'dateien', dateien: d, x, y} : {art: 'dateien', dateien: d, text: t, x, y});
    }, true);
    ['copy', 'cut'].forEach(t => window.addEventListener(t, e => {
      if (!ed) return; const [x, y] = auswahl(); if (x === y) return;
      e.preventDefault(); e.clipboardData.setData('text/plain', v.slice(x, y)); if (t === 'cut') setze(F.einzeilig ? v.slice(0, x) + v.slice(y) : T.loesche(v, x, y), x);
    }, true));
    window.addEventListener('paste', e => {
      if (!an() || (e.target.closest && e.target.closest('.klasse'))) return;
      e.preventDefault();
      const c = e.clipboardData, t = c.getData('text/plain').replace(/\r\n?/g, '\n'), d = [...c.files];
      if (d.length && !t) return senden({art: 'dateien', dateien: d});
      if (ed && t) fuegeEin(...auswahl(), t);
    }, true);
    doc.addEventListener('selectionchange', () => {
      if (!ed || komp) return;
      if (!maus && markiereZeile()) neuLayout();
      meldeAuswahl(); if (!maus) raeume();
    });
    window.addEventListener('blur', () => { altR = false; if (ed && markiereZeile()) neuLayout(); });
    window.addEventListener('focus', () => { if (ed && markiereZeile()) neuLayout(); });

    // ---- Maus: Klick öffnet das Element, auf freier Fläche entsteht eines ----
    const idVon = t => { const e = t.closest && t.closest('[data-pe]'); return e ? e.dataset.pe : null; };
    window.addEventListener('mousedown', e => {
      if (!an() || e.button) return;
      e.stopPropagation();
      if (ed && ed.contains(e.target)) { maus = true; return; }
      e.preventDefault();
      const x = e.clientX, y = e.clientY, k = e.target.closest && e.target.closest('[data-pe],[data-pe-kopf]');
      if (k && k.dataset.peKopf) return senden({art: 'klick', id: k.dataset.peKopf, kopf: true, x, y});
      if (k && !/^(auftrag|spalten)$/.test(k.dataset.peArt)) return senden({art: 'klick', id: k.dataset.pe, x, y});
      const f = freieStelle(e.target, x, y);
      senden(f.klick ? {art: 'klick', id: f.klick, x, y} : Object.assign({art: 'frei', x, y}, f));
    }, true);
    window.addEventListener('mouseup', () => { if (maus) { maus = false; if (ed && markiereZeile()) neuLayout(); raeume(); } }, true);
    ['click', 'dblclick'].forEach(t => window.addEventListener(t, e => { if (an()) { if (!(ed && ed.contains(e.target)) || (e.target.closest && e.target.closest('a'))) e.preventDefault(); e.stopImmediatePropagation(); } }, true));
    window.addEventListener('mousemove', e => { if (an()) senden({art: 'ueber', id: idVon(e.target)}); }, {capture: true, passive: true});
    doc.addEventListener('mouseleave', () => senden({art: 'ueber', id: null}));

    // ---- Tasten: Befehle gehen an die Seite, Schreiben bleibt hier ----
    const altGr = e => altR || e.key === 'AltGraph' || e.getModifierState('AltGraph');
    const melde = (art, e) => senden({art, key: e.key, code: e.code, altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, repeat: e.repeat});
    window.addEventListener('keydown', e => {
      if (!an() || (e.target.closest && e.target.closest('.klasse'))) return;
      const strg = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      e.stopPropagation();
      if (e.code === 'AltRight') altR = true;
      if (altGr(e)) { if (tasten) melde('druck', {key: 'Escape', code: 'Escape'}); return; }
      if (komp || e.isComposing) return;
      const befehl = e.key === 'Alt' || (e.altKey && !strg && (/^(Digit\d|Key[NVWISREOMPQD])$/.test(e.code) || /^(Arrow(Up|Down)|Page(Up|Down)|Enter|Delete|[+\-−])$/.test(e.key)));
      if (befehl || e.key === 'Escape' || (tasten && !strg && !/^(Shift|Control|Meta|CapsLock)$/.test(e.key)) || (strg && !e.altKey && /^[sozybik]$/.test(k))) { e.preventDefault(); melde('druck', e); return; }
      if (strg && k === 'a' && !e.altKey && ed && ed.contains(e.target)) {              // auch das versteckte "- " vor dem ersten Punkt, bei Titeln ohne ##
        e.preventDefault();
        const m = ed.dataset.peArt === 'titel' && T.RE_KOPF.exec(v), von = m ? m[0].length : 0, s = getSelection();
        setzeAuswahl(von, v.length); ganz = [s.anchorNode, s.anchorOffset, s.focusNode, s.focusOffset, von]; meldeAuswahl(); return;
      }
      if (/^Arrow(Up|Down)$/.test(e.key) && !strg && !e.altKey && !e.shiftKey && ed && ed.contains(e.target)) {
        const d = e.key === 'ArrowUp' ? -1 : 1, [a, x] = auswahl(), s = getSelection(), f = s.focusNode, q = f && (f.nodeType === 1 ? f : f.parentElement).closest('td,th');
        if (q && a === x) {
          const r = s.getRangeAt(0).getBoundingClientRect(), g = q.getBoundingClientRect(), weiter = r.height && (d > 0 ? g.bottom - r.bottom : r.top - g.top) > r.height;   // mehrzeilige Zelle
          const p = weiter ? null : T.senkrecht(v, a, d);
          if (!weiter) { e.preventDefault(); if (p != null) setze(v, p); return; }
        }
      }
      if (e.key === 'Backspace' && !e.altKey && ed && ed.contains(e.target)) {
        const [a, x] = auswahl(), leeres = !v || (ed.dataset.peArt === 'titel' && /^\s*#{1,6}\s*$/.test(v));
        if (x === a && (leeres || a === 0)) {
          e.preventDefault();
          if (!e.repeat && !F.kopf) senden(leeres ? {art: 'loesche', id: F.id, zurueck: true} : {art: 'rand', id: F.id});
          return;
        }
      }
      if (e.key === 'Tab' && !strg && ed) {
        e.preventDefault();
        const r = F.einzeilig ? null : T.tab(v, auswahl()[0], e.shiftKey);
        if (r) setze(r.wert, r.a, r.e); else melde('druck', e);
      }
    }, true);
    window.addEventListener('keyup', e => {
      if (!an()) return; e.stopPropagation();
      if (e.code === 'AltRight') { altR = false; return; }
      if (e.key === 'Alt') { e.preventDefault(); melde('hoch', e); }
    }, true);

    window.addEventListener('message', e => {
      const n = e.data; if (e.source !== parent || !n) return;
      if (n.art === 'satz') { warten++; clearTimeout(not); not = setTimeout(() => { warten = 0; }, 3000); auftrag = null; leer = n.leer || []; }
      if (n.art === 'zeige') { gemessen = ''; schliesse(true); setTimeout(neuLayout); }
      if (n.art === 'schreibe') { if (warten) auftrag = n; else oeffne(n); }
      if (n.art === 'feldtext' && ed) { ed.focus({preventScroll: true}); offen = null; setze(n.wert, n.a, n.e); }
      if (n.art === 'zu') { auftrag = null; schliesse(); }
      if (n.art === 'fokus' && ed) { const x = F.a, y = F.e; ed.focus({preventScroll: true}); setzeAuswahl(x, y); neuLayout(); }
      if (n.art === 'tasten') tasten = n.an;
    });
    window.addEventListener('resize', () => setTimeout(messen, 60));
    if (doc.fonts) doc.fonts.ready.then(() => neuLayout());
  }

  const text = textteil();
  window.PraesentationFeld = {
    text, bloecke: darstellung(text).bloecke,
    skript: (leer, verhaeltnis) => `(function(){var T=(${textteil})(),D=(${darstellung})(T);(${rahmen})(T,D,${JSON.stringify({leer, css: CSS(verhaeltnis)}).replace(/</g, '\\u003c')})})()`.replace(/<(?=\/script|!--)/gi, '\\x3c')
  };
})();
