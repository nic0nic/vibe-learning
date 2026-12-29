/* praesentation.js – Oberfläche des Präsentationen-Editors (praesentation.html)
 *
 * Datenmodell, Lesen und Schreiben der Markdown-Datei und die Vorschau kommen aus praesentation-kern.js
 * (window.Praesentation = K, dort beschrieben). Diese Datei hält den Zustand S und zeichnet daraus:
 *   S = {satz, bilder: {pfad: dataURL}, name, nr (Folie), aktiv (id des Elements)}
 * Jede Änderung läuft über aendere(fn) (Aufbau der Folie) oder getippt(objekt) (Text in einem Feld).
 * Beide melden dem Kern geaendert(), merken sich ein Abbild für Rückgängig und erneuern gebündelt Vorschau und Entwurf.
 *
 * Tasten: Alt halten zeigt Nummern und Kürzel (modus 'halten'), Alt antippen lässt sie stehen (modus 'stehen',
 * dann ohne Alt). Befehle stehen in BEFEHLE. AltGr ist nie Alt (istAltGr).
 * Felder ab dem neunten heißen 91, 92 …: So wirkt jede Ziffer sofort, ohne auf eine zweite zu warten.
 */
(function () {
  'use strict';
  const K = window.Praesentation, T = window.PraesentationFeld && window.PraesentationFeld.text;
  const $ = s => document.querySelector(s), $$ = (s, w) => [...(w || document).querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  let standTimer = null;
  const stand = (text, warn) => { const s = $('#stand'); clearTimeout(standTimer); if (text && !warn && !/…$/.test(text)) standTimer = setTimeout(() => stand(''), 8000); s.textContent = text || ''; s.classList.toggle('warn', !!warn); s.title = text || ''; };
  if (!K || !T) { stand('praesentation-kern.js oder praesentation-feld.js fehlt.', true); return; }

  const IK = {
    rueck: '<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>', vor: '<path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3"/>',
    links: '<path d="M4 6h16M4 11h10M4 16h16M4 21h8"/>', mitte: '<path d="M4 6h16M7 11h10M4 16h16M8 21h8"/>', rechts: '<path d="M4 6h16M10 11h10M4 16h16M12 21h8"/>',
    liste: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>', nummern: '<path d="M10 6h10M10 12h10M10 18h10M4 4.500 5.500 4v5M4 14h2.500L4 18h2.500"/>',
    tabelle: '<path d="M3 5h18v14H3zM3 10h18M9 5v14M15 5v14"/>', link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
    kode: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>', auf: '<path d="m6 15 6-6 6 6"/>', ab: '<path d="m6 9 6 6 6-6"/>', weg: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    doppelt: '<path d="M8 8h12v12H8zM16 8V4H4v12h4"/>', zurueck: '<path d="m15 6-6 6 6 6"/>', weiter: '<path d="m9 6 6 6-6 6"/>'
  };
  const ik = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${IK[n]}</svg>`;

  const NAMEN = {titel: 'Überschrift', text: 'Text', bild: 'Bild', spalten: 'Spalten', auftrag: 'Arbeitsauftrag', wortspeicher: 'Wortspeicher', gruppen: 'Gruppen', countdown: 'Countdown', html: 'HTML'};
  const BAUSTEINE = [
    {typ: 'titel', name: 'Überschrift'}, {typ: 'text', name: 'Text', hilfe: 'Markdown: Listen, Tabellen …'}, {typ: 'bild', name: 'Bild', hilfe: 'Datei auswählen'},
    {typ: 'spalten', name: 'Zwei Spalten', zahl: 2}, {typ: 'spalten', name: 'Drei Spalten', zahl: 3},
    {typ: 'auftrag', name: 'Arbeitsauftrag'}, {typ: 'wortspeicher', name: 'Wortspeicher'}, {typ: 'gruppen', name: 'Gruppen', hilfe: 'Einteilung der Klasse'},
    {typ: 'countdown', name: 'Countdown'}, {typ: 'notizen', name: 'Notizen', hilfe: 'nur für dich'}
  ];

  const S = {satz: null, bilder: {}, name: 'slides', nr: 0, aktiv: null};
  let F = null, veraltet = false;   // F: offenes Feld auf der Folie {id, a, e}; veraltet: der Rahmen kennt den Text noch nicht als Satz
  let ansicht = 'folien', gespeichert = true, istBeispiel = false, praes = false;
  const folie = () => S.satz.folien[S.nr];

  /* ---------- Elemente finden ---------- */
  // Listen, in denen Elemente liegen: Folie, Spalten, Arbeitsauftrag
  function listen(liste, eltern, out) {
    out.push({liste, eltern});
    liste.forEach(el => {
      if (el.kinder) listen(el.kinder, el, out);
      if (el.spalten) el.spalten.forEach(sp => listen(sp.elemente, el, out));
    });
    return out;
  }
  function finde(id, f) {
    f = f || folie();
    for (const {liste, eltern} of listen(f.elemente, null, [])) {
      const i = liste.findIndex(e => e.id === id);
      if (i >= 0) return {el: liste[i], liste, i, eltern};
    }
    return null;
  }
  const alleElemente = f => listen(f.elemente, null, []).flatMap(l => l.liste);
  const aktiv = () => (S.aktiv && finde(S.aktiv)) || null;
  const darfIn = (typ, eltern) => {
    if (!eltern) return true;
    if (typ === 'spalten') return false;
    return !(typ === 'auftrag' && (eltern.typ === 'auftrag'));
  };
  const leerText = el => (el.typ === 'text' || el.typ === 'titel') && !String(el.text || '').replace(/^#{1,6}\s*$/gm, '').trim();

  /* ---------- Rückgängig: Liste von Abbildern des ganzen Zustands ---------- */
  const kopie = x => structuredClone(x);
  let verlauf = [], zeiger = -1, merkTimer = null;
  function abbild() {
    const f = document.activeElement, feld = f && f.dataset && f.dataset.feld;
    return {satz: kopie(S.satz), bilder: S.bilder, name: S.name, nr: S.nr, aktiv: S.aktiv, feld, pos: feld && f.selectionStart != null ? f.selectionStart : null};
  }
  function merke() {
    clearTimeout(merkTimer); merkTimer = null;
    verlauf.length = zeiger + 1;
    verlauf.push(abbild());
    if (verlauf.length > 150) verlauf.shift();
    zeiger = verlauf.length - 1;
    knoepfe();
  }
  const merkeOffenes = () => { if (merkTimer) merke(); };
  function verlaufNeu() { verlauf = []; zeiger = -1; merke(); }
  function springe(d) {
    if (ansicht === 'md') mdUebernehmen();
    merkeOffenes();
    if (!verlauf[zeiger + d]) return;
    F = null;
    // Zur Folie, auf der geändert wurde; kamen Folien dazu, weg oder an andere Stelle, zählt der Platz in diesem Abbild
    const jetzt = verlauf[zeiger], z = verlauf[zeiger += d], ids = a => a.satz.folien.map(f => f.id).join();
    const ort = d < 0 && ids(jetzt) === ids(z) ? jetzt : z;
    Object.assign(S, {satz: kopie(z.satz), bilder: z.bilder, name: z.name, aktiv: z.aktiv});
    S.nr = Math.min(ort.nr, S.satz.folien.length - 1);
    if (!finde(S.aktiv)) S.aktiv = null;
    gespeichert = false;
    alles();
    if (ansicht === 'md') mdFuellen();
    else if (z.feld && z.nr === S.nr) { const f = $(`[data-feld="${z.feld}"]`); if (f) { window.focus(); f.focus(); if (z.pos != null && f.setSelectionRange) try { f.setSelectionRange(z.pos, z.pos); } catch (e) {} } }
  }
  function knoepfe() { $('#rueck').disabled = zeiger < 1 && !merkTimer; $('#vor').disabled = zeiger >= verlauf.length - 1; }

  /* ---------- Änderungen ---------- */
  function folgen() { gespeichert = false; istBeispiel = false; $('#beispiel').hidden = true; if (F) veraltet = true; else vorschauBald(); entwurfBald(); }
  // fn ändert den Satz und gibt die id des Elements zurück, das danach den Cursor bekommt (oder nichts)
  function aendere(fn, fokus) {
    if (ansicht === 'md') mdUebernehmen();
    merkeOffenes();
    const id = fn();
    if (F && (!finde(F.id) || (id && fokus !== false))) F = null;
    if (id) S.aktiv = id;
    S.nr = Math.max(0, Math.min(S.nr, S.satz.folien.length - 1));
    zeichne();
    folgen(); if (F) vorschau();
    if (ansicht === 'md') mdFuellen();
    else if (id && fokus !== false) fokussiere(id);
    merke();
  }
  function getippt(objekt) {
    K.geaendert(objekt);
    clearTimeout(merkTimer); merkTimer = setTimeout(merke, 700);
    knoepfe();
    folgen();
    listeBald();
  }

  /* ---------- Folienliste ---------- */
  const klar = t => t.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/:[a-z_]+:/g, '').replace(/[*_`]{1,3}/g, '').replace(/^\s*(#{1,6}|[-*>]|\d+\.)\s+/, '').replace(/\s+/g, ' ').trim();
  function folienTitel(f) {
    const auftrag = f.elemente.find(e => e.typ === 'auftrag'), at = auftrag && !f.elemente.some(e => e.typ === 'titel') && auftrag.daten.titel;
    if (at && at !== 'Arbeitsauftrag') return klar(at);
    const texte = alleElemente(f).filter(e => typeof e.text === 'string').map(e => e.text);
    for (const t of texte) { const m = t.match(/^#{1,6}\s+(.+)$/m) || t.match(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i); if (m && klar(m[1])) return klar(m[1]); }
    for (const t of texte) { const z = t.replace(/<style[\s\S]*?<\/style>/gi, '').split('\n').map(klar).find(Boolean); if (z) return z.slice(0, 80); }
    return '';
  }
  const folienArt = f => [...new Set(alleElemente(f).map(e => e.typ === 'spalten' ? e.spalten.length + ' Spalten' : ['titel', 'text', 'html'].includes(e.typ) ? '' : NAMEN[e.typ]))].filter(Boolean).join(', ');
  const eintrag = (f, i) => {
    const t = folienTitel(f);
    return `<span class="zahl">${i + 1}</span><span><span class="titel${t ? '' : ' leer'}">${esc(t || 'leer')}</span><span class="art">${esc(folienArt(f))}</span></span>
      <span class="tun"><button class="mini" type="button" tabindex="-1" data-tun="doppelt" title="Duplizieren (Strg+D)">${ik('doppelt')}</button><button class="mini" type="button" tabindex="-1" data-tun="weg" title="Löschen (Entf)">${ik('weg')}</button></span>`;
  };
  function zeichneListe() {
    const ol = $('#folienliste');
    ol.innerHTML = S.satz.folien.map((f, i) => `<li data-i="${i}" draggable="true" tabindex="${i === S.nr ? 0 : -1}" class="${i === S.nr ? 'an' : ''}${f.trenner === '--' && i ? ' unter' : ''}"${i === S.nr ? ' aria-current="true"' : ''}>${eintrag(f, i)}</li>`).join('');
    const an = ol.children[S.nr]; if (an) an.scrollIntoView({block: 'nearest'});
  }
  let listeTimer = null;
  const listeBald = () => { clearTimeout(listeTimer); listeTimer = setTimeout(() => { const li = $('#folienliste').children[S.nr]; if (li) li.innerHTML = eintrag(folie(), S.nr); zeichneReihenfolge(); zeichneLeiste(); }, 300); };

  function geheZu(i, opt) {
    i = Math.max(0, Math.min(i, S.satz.folien.length - 1));
    if (i === S.nr && !(opt && opt.immer)) return;
    F = null; S.nr = i; S.aktiv = null;
    zeichne();
    if (veraltet) vorschau();
    if (!(opt && opt.still)) zeige();
    if (ansicht === 'md' && !(opt && opt.ausMd)) mdCursor();
    entwurfBald();
  }
  function neueFolie() {
    aendere(() => {
      const f = K.neueFolie([K.neuesElement('titel', {text: '## '}), K.neuesElement('text')]);
      S.satz.folien.splice(S.nr + 1, 0, f);
      S.nr++;
      return f.elemente[0].id;
    });
    $('#mitte').scrollTop = 0;
  }
  function folieDoppelt(i) {
    aendere(() => {
      S.satz.folien.splice(i + 1, 0, K.kopie(S.satz.folien[i])); S.nr = i + 1; S.aktiv = null;
    });
  }
  function folieWeg(i) {
    aendere(() => {
      S.satz.folien.splice(i, 1);
      if (!S.satz.folien.length) S.satz.folien = [leereFolie()];
      if (S.nr > i || S.nr >= S.satz.folien.length) S.nr--;
      S.aktiv = null;
    });
    stand('Folie gelöscht – Strg+Z holt sie zurück.');
  }
  function folieNach(von, nach) {
    if (nach < 0 || nach > S.satz.folien.length - 1 || von === nach) return;
    aendere(() => { const [f] = S.satz.folien.splice(von, 1); S.satz.folien.splice(nach, 0, f); K.geaendert(f); S.nr = nach; });
  }
  const leereFolie = () => K.neueFolie([K.neuesElement('titel', {text: '# '}), K.neuesElement('text')]);

  /* ---------- Mitte: Elemente der Folie ---------- */
  const SOZIAL = [['', 'ohne'], ['einzel', 'Einzel 👤'], ['partner', 'Partner 👥'], ['gruppe', 'Gruppe 👥👥']];
  const segment = (tun, werte, wert) => `<span class="seg" data-seg="${tun}">${werte.map(([w, t]) => `<button type="button" data-wert="${w}" class="${w === wert ? 'an' : ''}" aria-pressed="${w === wert}">${t}</button>`).join('')}</span>`;

  function marken(el) {
    const o = el.opts || {}, m = [];
    if (o.ausrichtung) m.push({links: 'links', mitte: 'mittig', rechts: 'rechts'}[o.ausrichtung]);
    if (o.groesse && o.groesse !== 1) m.push(Math.round(o.groesse * 100) + ' %');
    if (o.einblenden) m.push(o.einblenden.art === 'punkte' ? 'Punkt für Punkt' : 'erscheint');
    return m.map(t => `<span class="marke">${t}</span>`).join('');
  }
  function innenHtml(el) {
    const d = el.daten || {}, feld = t => `data-feld="${el.id}:${t}" data-id="${el.id}" data-teil="${t}"`;
    switch (el.typ) {
      case 'spalten':
        return `<div class="spaltenreihe" style="grid-template-columns:repeat(${el.spalten.length},minmax(0,1fr))">${el.spalten.map((sp, i) =>
          `<div class="spalte" data-spalte="${i}">${sp.elemente.map(karteHtml).join('')}<button class="plus" type="button" data-tun="plus">+ Baustein</button></div>`).join('')}</div>`;
      case 'auftrag':
        return `<div class="innen"><input class="feld auftragstitel" ${feld('titel')} value="${esc(d.titel)}" placeholder="ohne Überschrift" aria-label="Überschrift">${el.kinder.map(karteHtml).join('')}<button class="plus" type="button" data-tun="plus">+ Baustein</button></div>`;
      case 'bild': {
        const q = S.bilder[bildPfad(d.quelle)];
        return `<div class="bildfeld"><button type="button" class="thumb" data-tun="bildwahl" title="Anderes Bild wählen">${q ? `<img src="${q}" alt="">` : /^(https?|data):/.test(d.quelle || '') ? 'Bild aus dem Netz' : 'Bild fehlt'}</button>
          <div class="form"><span>Beschreibung</span><input class="feld" ${feld('alt')} value="${esc(d.alt)}"><span>Höhe</span><span class="zeile"><input class="feld kurz" type="number" min="40" max="1080" step="20" ${feld('hoehe')} value="${esc(parseInt(d.hoehe, 10) || '')}" placeholder="wie Bild"><small>Folie: ${esc((S.satz.kopf || {}).hoehe || 1080)}</small></span></div></div>`;
      }
      case 'wortspeicher':
        return `<div class="form"><span>Titel</span><input class="feld" ${feld('titel')} value="${esc(d.titel)}"><span>Begriffe</span><textarea class="feld" rows="2" ${feld('begriffe')} placeholder="ein Begriff je Zeile">${esc((d.begriffe || []).join('\n'))}</textarea></div>`;
      case 'countdown':
        return `<div class="form"><span>Zeit</span><span class="zeile"><input class="feld kurz" ${feld('zeit')} value="${esc(d.zeit)}" placeholder="5, 5,5 oder 7:30"><small>Minuten</small><label><input type="checkbox" data-id="${el.id}" data-teil="ton" ${d.ton !== false ? 'checked' : ''}> Signalton</label></span></div>`;
      case 'gruppen':
        return `<div class="form"><span>Klasse</span><span class="zeile"><input class="feld kurz" ${feld('klasse')} value="${esc(d.klasse === 'KLASSE_ANPASSEN' ? '' : d.klasse)}" placeholder="z. B. 9a"><span>Gruppen</span><input class="feld kurz" type="number" min="2" max="20" ${feld('gruppen')} value="${esc((d.namen && d.namen.length) || d.gruppen || '')}"><button class="btn" type="button" data-tun="mischen" title="Andere Einteilung (Startzahl ${esc(d.seed)})">Neu mischen</button></span>
          <span>Themen</span><textarea class="feld" rows="1" ${feld('namen')} placeholder="ein Thema je Zeile, sonst Gruppe 1, 2 …">${esc((d.namen || []).join('\n'))}</textarea></div>`;
      default:
        return `<textarea rows="1" ${feld('text')} spellcheck="${el.typ !== 'html'}" placeholder="${el.typ === 'titel' ? 'Überschrift' : 'Text'}">${esc(el.text)}</textarea>`;
    }
  }
  function karteHtml(el) {
        return `<div class="karte ${el.typ}${el.id === S.aktiv ? ' aktiv' : ''}" data-id="${el.id}" tabindex="-1">${el.typ === 'spalten' ? '' : '<span class="nr"></span>'}
      <div class="kopf" draggable="true"><span class="was">${el.typ === 'spalten' ? el.spalten.length + ' Spalten' : NAMEN[el.typ] || el.typ}</span>${el.typ === 'auftrag' ? segment('sozial', SOZIAL, (el.daten || {}).sozialform || '') : ''}<span class="marken">${marken(el)}</span>
      <span class="tun"><button class="mini" type="button" tabindex="-1" data-tun="auf" title="Nach oben (Alt+↑)">${ik('auf')}</button><button class="mini" type="button" tabindex="-1" data-tun="ab" title="Nach unten (Alt+↓)">${ik('ab')}</button><button class="mini" type="button" tabindex="-1" data-tun="weg" title="Löschen (Alt+Entf)">${ik('weg')}</button></span></div>${innenHtml(el)}</div>`;
  }
  const wachse = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
  function zeichneFolie() {
    $('#elemente').innerHTML = folie().elemente.map(karteHtml).join('');
    const n = $('#notizen'); n.value = folie().notizen || '';
    $$('#mitte textarea:not(#mdText)').forEach(wachse);
    nummern();
  }
  function markiere() {
    $$('#elemente .karte').forEach(k => k.classList.toggle('aktiv', k.dataset.id === String(S.aktiv)));
    zeichneLeiste(); zeichneReihenfolge();
    if (!vTimer) zeige();
  }
  function fokussiere(id, stelle) {
    const k = $(`.karte[data-id="${id}"]`);
    if (!k) return;
    const f = k.querySelector('[data-feld]') || k;
    f.focus(); k.scrollIntoView({block: 'nearest'});
    if (f.tagName === 'TEXTAREA') { const p = stelle == null ? f.value.length : stelle; f.setSelectionRange(p, p); }
    else if (f.select) f.select();
  }
  function zeichne() { zeichneListe(); zeichneFolie(); zeichneLeiste(); zeichneReihenfolge(); }
  function alles() { $('#docName').value = S.name; zeichne(); zeichneFehlend(); knoepfe(); vorschauBald(0); entwurfBald(); }

  // Eingaben in den Feldern
  function eingabe(t) {
    if (t.id === 'notizen') { folie().notizen = t.value; wachse(t); getippt(folie()); return; }
    const f = t.dataset.id && finde(t.dataset.id);
    if (!f) return;
    const el = f.el, teil = t.dataset.teil, d = el.daten = el.daten || {}, zeilen = () => t.value.split('\n').map(z => z.trim()).filter(Boolean);
    if (teil === 'text') {
      const ein = el.opts && el.opts.einblenden, fest = ein && ein.art === 'punkte' && ein.index != null, zahl = () => K.einblendungen(folie()).filter(x => x.elementId === el.id).length;
      const vorher = fest ? zahl() : 0;
      el.text = t.value;
      if (fest) {                                               // mehr oder weniger Punkte: spätere Schritte rücken mit
        const d = zahl() - vorher;
        if (d) alleElemente(folie()).forEach(x => { const e = x !== el && x.opts && x.opts.einblenden; if (e && e.index > ein.index) e.index += d; });
      }
      if (el.typ !== 'html') setzeTyp(el);
    } else if (teil === 'begriffe') d.begriffe = zeilen();
    else if (teil === 'namen') { const z = zeilen(); if (z.length) { d.namen = z; d.gruppen = z.length; const g = $(`[data-feld="${el.id}:gruppen"]`); if (g) g.value = z.length; } else delete d.namen; }
    else if (teil === 'gruppen') {
      const n = parseInt(t.value, 10); t.classList.toggle('falsch', !(n > 0)); if (!(n > 0)) return;
      d.gruppen = n;
      if (d.namen && d.namen.length !== n) { while (d.namen.length < n) d.namen.push('Gruppe ' + (d.namen.length + 1)); d.namen.length = n; const x = $(`[data-feld="${el.id}:namen"]`); if (x) { x.value = d.namen.join('\n'); wachse(x); } }
    }
    else if (teil === 'klasse') d.klasse = t.value.trim() || 'KLASSE_ANPASSEN';
    else if (teil === 'zeit') { t.classList.toggle('falsch', !K.zeitLesen(t.value)); return; }        // gilt beim Verlassen, siehe zeitFertig
    else if (teil === 'hoehe') { const n = parseInt(t.value, 10); d.hoehe = n > 0 ? n : null; }
    else if (teil === 'ton') d.ton = t.checked;
    else d[teil] = t.value;
    if (t.tagName === 'TEXTAREA') wachse(t);
    getippt(el);
  }
  // Countdown: „5,5“ wird zu 5:30, bei ungültiger Eingabe bleibt die alte Zeit
  function zeitFertig(t) {
    t = t || document.activeElement; const x = t && t.dataset && t.dataset.teil === 'zeit' && finde(t.dataset.id); if (!x) return;
    const neu = K.zeitLesen(t.value); t.classList.remove('falsch');
    if (neu && neu !== x.el.daten.zeit) { x.el.daten.zeit = neu; getippt(x.el); }
    t.value = x.el.daten.zeit;
  }
  // Nur Überschriften im Text → Typ titel, sonst text
  function setzeTyp(el) {
    const z = el.text.split('\n').filter(x => x.trim());
    const typ = z.length && z.length <= 2 && z.every(x => /^#{1,6}(\s|$)/.test(x)) ? 'titel' : z.length || el.typ === 'text' ? 'text' : el.typ;
    if (typ === el.typ) return;
    el.typ = typ;
    const k = $(`.karte[data-id="${el.id}"]`);
    if (k) { k.classList.toggle('titel', typ === 'titel'); k.classList.toggle('text', typ === 'text'); k.querySelector('.was').textContent = NAMEN[typ]; }
  }

  /* ---------- Elemente einfügen, verschieben, löschen ---------- */
  // Stelle hinter dem aktiven Element, notfalls eine Ebene höher (kein Arbeitsauftrag im Arbeitsauftrag)
  function stelleFuer(typ) {
    let a = aktiv();
    if (!a) return {liste: folie().elemente, i: folie().elemente.length, eltern: null};
    while (a.eltern && !darfIn(typ, a.eltern)) a = finde(a.eltern.id);
    const ersetzt = leerText(a.el) && typ !== 'titel' && typ !== 'text' && !(a.el.typ === 'titel');
    return {liste: a.liste, i: a.i + (ersetzt ? 0 : 1), eltern: a.eltern, ersetzt};
  }
  function setzeEin(el, ort) {
    ort = ort || stelleFuer(el.typ);
    ort.liste.splice(ort.i, ort.ersetzt ? 1 : 0, el);
    K.geaendert(el); if (ort.eltern) K.geaendert(ort.eltern); K.geaendert(folie());
    return el.id;
  }
  const erstesFeld = (el, titel) => el.typ === 'auftrag' && el.kinder.length && !titel ? (el.kinder.find(leerText) || el.kinder[el.kinder.length - 1]).id
    : el.typ === 'spalten' ? (el.spalten[0].elemente[0] || el).id : el.id;
  let bildZiel = null;
  function neuerBaustein(b, ort) {
    if (b.typ === 'notizen') { if (ansicht === 'md') ansichtWechsel('folien'); $('#notizen').focus(); return; }
    if (b.typ === 'bild') { bildZiel = {ort}; $('#bildWahl').value = ''; $('#bildWahl').click(); return; }
    aendere(() => {
      const el = K.neuesElement(b.typ, vorgaben(b));
      if (el.spalten) el.spalten.forEach(sp => { if (!sp.elemente.length) sp.elemente.push(K.neuesElement('text')); });
      setzeEin(el, ort);
      return erstesFeld(el);
    });
  }
  function vorgaben(b) {
    const leer = () => ({elemente: [K.neuesElement('text')]});
    switch (b.typ) {
      case 'titel': return {text: '## '};
      case 'spalten': return {spalten: Array.from({length: b.zahl || 2}, leer)};
      case 'countdown': return {daten: {zeit: '5'}};
    }
    return {};
  }
  const wuerfel = () => 1 + Math.floor(Math.random() * 9999);

  // Baustein-Auswahl: tippen filtert, Pfeile wählen, Eingabe fügt ein
  function auswahl(ort) {
    const ziel = ort || null;
    const d = $('#dlg');
    d.innerHTML = '<h3>Baustein einfügen</h3><input class="feld" id="suche" placeholder="tippen oder ↑ ↓" aria-label="Baustein suchen" autocomplete="off"><ul class="wahl" role="listbox"></ul>';
    let treffer = [], an = 0;
    const ul = d.querySelector('ul'), suche = d.querySelector('#suche');
    const mal = () => {
      const q = suche.value.trim().toLowerCase();
      treffer = BAUSTEINE.filter(b => b.name.toLowerCase().split(' ').some(w => w.startsWith(q)) || b.name.toLowerCase().includes(q));
      an = Math.max(0, Math.min(an, treffer.length - 1));
      ul.innerHTML = treffer.map((b, i) => `<li role="option" data-i="${i}" class="${i === an ? 'an' : ''}" aria-selected="${i === an}"><span>${b.name}</span><small>${b.hilfe || ''}</small></li>`).join('') || '<li><small>nichts gefunden</small></li>';
      const li = ul.children[an]; if (li) li.scrollIntoView({block: 'nearest'});
    };
    const nimm = i => { const b = treffer[i]; if (!b) return; d.close(); neuerBaustein(b, ziel); };
    suche.oninput = () => { an = 0; mal(); };
    suche.onkeydown = e => {
      if (e.key === 'ArrowDown') { an = (an + 1) % treffer.length; mal(); } else if (e.key === 'ArrowUp') { an = (an - 1 + treffer.length) % treffer.length; mal(); }
      else if (e.key === 'Enter') nimm(an); else return;
      e.preventDefault();
    };
    ul.onclick = e => { const li = e.target.closest('[data-i]'); if (li) nimm(+li.dataset.i); };
    mal(); d.onclose = fokusZurueck; d.showModal(); suche.focus();
  }
  function fokusZurueck() { if (ansicht === 'md') cm.focus(); else if (S.aktiv && !(document.activeElement && document.activeElement.dataset.feld)) fokussiere(S.aktiv); }

  function verschiebe(id, d, hinein) {
    const a = finde(id); if (!a) return;
    const j = a.i + d, nachbar = a.liste[j];
    let ziel = null;
    if (nachbar) {
      const in_ = hinein && (nachbar.kinder || (nachbar.spalten && nachbar.spalten[d > 0 ? 0 : nachbar.spalten.length - 1].elemente));
      ziel = in_ && darfIn(a.el.typ, nachbar) ? {liste: in_, i: d > 0 ? 0 : in_.length, eltern: nachbar} : {liste: a.liste, i: j, eltern: a.eltern};
    } else if (a.eltern) {                                    // am Rand: nächste Spalte, dann hinaus
      const sp = a.eltern.spalten, s = sp ? sp.findIndex(x => x.elemente === a.liste) + d : -1;
      if (sp && sp[s]) ziel = {liste: sp[s].elemente, i: d > 0 ? 0 : sp[s].elemente.length, eltern: a.eltern};
      else { const e = finde(a.eltern.id); ziel = {liste: e.liste, i: e.i + (d > 0 ? 1 : 0), eltern: e.eltern}; }
    }
    if (!ziel) return;
    versetze(a, ziel);
  }
  function versetze(a, ziel) {
    aendere(() => {
      a.liste.splice(a.i, 1);
      let i = ziel.i;
      if (ziel.nachEntfernen && ziel.liste === a.liste && a.i < i) i--;
      ziel.liste.splice(i, 0, a.el);
      [a.eltern, ziel.eltern, a.el, folie()].forEach(x => x && K.geaendert(x));
      return a.el.id;
    });
  }
  function loesche(id) {
    const a = finde(id); if (!a) return;
    aendere(() => {
      a.liste.splice(a.i, 1);
      if (a.eltern) K.geaendert(a.eltern);
      K.geaendert(folie());
      const n = a.liste[a.i] || a.liste[a.i - 1] || a.eltern;
      S.aktiv = n ? n.id : null;
      return n && n.id;
    });
  }

  /* ---------- Spalten der Folie ---------- */
  const spaltenEl = () => folie().elemente.find(e => e.typ === 'spalten');
  function setzeSpalten(n) {
    const f = folie(), sp = spaltenEl(), alt = sp ? sp.spalten.length : 1;
    if (n === alt) return;
    const fuell = l => { if (!l.length) l.push(K.neuesElement('text')); return l; };
    aendere(() => {
      const vorher = S.aktiv;
      if (!sp) {
        const oben = f.elemente.filter(e => e.typ === 'titel'), rest = f.elemente.filter(e => e.typ !== 'titel' && darfIn(e.typ, {typ: 'spalten'}));
        // Je Spalte ein Element, überzählige bleiben links: Text, Text, Bild → links die Texte, rechts das Bild
        const teile = Array.from({length: n}, () => []), links = Math.max(0, rest.length - n);
        rest.forEach((e, i) => teile[Math.max(0, i - links)].push(e));
        const neu = K.neuesElement('spalten', {spalten: teile.map(t => ({elemente: fuell(t)}))});
        f.elemente = [...oben, neu];
        K.geaendert(neu);
      } else if (n === 1) {
        const i = f.elemente.indexOf(sp), inhalt = sp.spalten.flatMap(s => s.elemente), voll = inhalt.filter(e => !leerText(e));
        f.elemente.splice(i, 1, ...(voll.length ? voll : inhalt.slice(0, 1)));
      } else {
        while (sp.spalten.length < n) sp.spalten.push({elemente: fuell([])});
        while (sp.spalten.length > n) { const l = sp.spalten.pop().elemente.filter(e => !leerText(e)); sp.spalten[sp.spalten.length - 1].elemente.push(...l); }
        sp.spalten.forEach(s => { delete s.breite; });
        K.geaendert(sp);
      }
      K.geaendert(f);
      return finde(vorher) ? vorher : f.elemente[0] && f.elemente[0].id;
    });
  }

  /* ---------- Formatleiste ---------- */
  function baueLeiste() {
    const b = (tun, inhalt, titel) => `<button type="button" data-tun="${tun}" title="${titel}" aria-label="${titel}">${inhalt}</button>`;
    $('#leiste').innerHTML =
      `<span class="seg">${b('h1', 'H1', 'Überschrift 1')}${b('h2', 'H2', 'Überschrift 2')}${b('h3', 'H3', 'Überschrift 3')}${b('p', 'Text', 'Normaler Text')}</span>
      <span class="seg">${b('fett', '<b>F</b>', 'Fett (Strg+B)')}${b('kursiv', '<i>K</i>', 'Kursiv (Strg+I)')}</span>
      <span class="seg">${b('liste', ik('liste'), 'Aufzählung')}${b('nummern', ik('nummern'), 'Nummerierte Liste')}${b('tabelle', ik('tabelle'), 'Tabelle')}${b('link', ik('link'), 'Link (Strg+K)')}${b('kode', ik('kode'), 'Code')}</span>
      <span class="seg" data-taste="R" id="ausr">${['links', 'mitte', 'rechts'].map(a => b('a-' + a, ik(a), {links: 'Linksbündig', mitte: 'Zentriert', rechts: 'Rechtsbündig'}[a])).join('')}</span>
      <span class="seg" data-taste="+ −">${b('kleiner', 'A−', 'Schrift kleiner')}<output id="groesse">100 %</output>${b('groesser', 'A+', 'Schrift größer')}</span>
      <span class="name">Spalten</span><span class="seg" data-taste="S" id="spaltenWahl">${b('s1', '1', 'Eine Spalte')}${b('s2', '2', 'Zwei Spalten')}${b('s3', '3', 'Drei Spalten')}</span>
      <span class="name">Einblenden</span><span data-taste="E" style="position:relative"><select class="feld" id="einblenden" aria-label="Einblenden"><option value="">sofort</option><option value="ganz">als Ganzes</option><option value="punkte">Punkt für Punkt</option></select></span>`;
  }
  const textFeld = () => { const a = document.activeElement; return a && a.tagName === 'TEXTAREA' && a.dataset.teil === 'text' ? a : (S.aktiv && $(`[data-feld="${S.aktiv}:text"]`)) || null; };
  function zeichneLeiste() {
    const md = ansicht === 'md', a = md ? null : aktiv(), el = a && a.el, o = (el && el.opts) || {}, l = $('#leiste');
    const text = el && (el.typ === 'text' || el.typ === 'titel' || el.typ === 'html'), zeile = text ? aktZeile() : '';
    l.hidden = md;
    const h = (zeile.match(/^(#{1,3})(\s|$)/) || [])[1];
    $$('[data-tun]', l).forEach(k => {
      const t = k.dataset.tun;
      if (/^(h\d|p|fett|kursiv|liste|nummern|tabelle|link|kode)$/.test(t)) k.disabled = !text;
      if (/^h\d$/.test(t)) k.classList.toggle('an', !!h && h.length === +t[1]);
      if (t === 'p') k.classList.toggle('an', !!text && !h && !/^\s*([-*+]|\d+[.)])\s/.test(zeile));
      if (t === 'liste') k.classList.toggle('an', /^\s*[-*+]\s/.test(zeile));
      if (t === 'nummern') k.classList.toggle('an', /^\s*\d+[.)]\s/.test(zeile));
      if (/^a-/.test(t)) { k.disabled = !gestaltbar(el); k.classList.toggle('an', o.ausrichtung === t.slice(2)); }
      if (/^(kleiner|groesser)$/.test(t)) k.disabled = !gestaltbar(el);
      if (/^s\d$/.test(t)) { const s = spaltenEl(); k.classList.toggle('an', (s ? s.spalten.length : 1) === +t[1]); }
    });
    $('#groesse').textContent = Math.round((o.groesse || 1) * 100) + ' %';
    const s = $('#einblenden');
    s.disabled = !einblendbar(el);
    s.value = o.einblenden ? o.einblenden.art : '';
    s.options[2].disabled = !(el && el.typ === 'text');
  }
  const gestaltbar = el => !!el && el.typ !== 'html' && el.typ !== 'countdown' && el.typ !== 'gruppen';
  const einblendbar = el => !!el && el.typ !== 'countdown';
  function aktZeile() { const t = textFeld(); if (!t) return ''; const v = t.value, p = t.selectionStart, a = v.lastIndexOf('\n', p - 1) + 1; const e = v.indexOf('\n', p); return v.slice(a, e < 0 ? v.length : e); }

  function setze(t, wert, a, e) {
    if (e == null) e = a;
    t.value = wert; if (!F) t.focus(); t.setSelectionRange(a, e); eingabe(t); zeichneLeiste();
    if (F) { F.a = a; F.e = e; sende({art: 'feldtext', wert, a, e}); rahmen.focus(); }
  }
  function zeilen(t, art) {
    const v = t.value, a = v.lastIndexOf('\n', t.selectionStart - 1) + 1, ende = v.indexOf('\n', Math.max(t.selectionEnd - (t.selectionEnd > t.selectionStart ? 1 : 0), a)), e = ende < 0 ? v.length : ende;
    const alt = v.slice(a, e).split('\n'), kern = z => z.replace(/^\s*(#{1,6}(\s+|$)|[-*+]\s+|\d+[.)]\s+)/, '');
    const muster = {h1: /^#\s/, h2: /^##\s/, h3: /^###\s/, liste: /^\s*[-*+]\s/, nummern: /^\s*\d+[.)]\s/}[art];
    const schon = muster && alt.filter(z => z.trim()).length > 0 && alt.filter(z => z.trim()).every(z => muster.test(z));
    let n = 0;
    const neu = alt.map(z => {
      if (!z.trim() && alt.length > 1) return z;
      const k = kern(z);
      if (art === 'p' || schon) return k;
      return art === 'liste' ? '- ' + k : art === 'nummern' ? `${++n}. ${k}` : '#'.repeat(+art[1]) + ' ' + k;
    }).join('\n');
    // Eine Liste braucht im Markdown eine Leerzeile vor sich, wenn davor eine Zeile Text steht
    const davor = (art === 'liste' || art === 'nummern') && !schon && a > 0 && /\S/.test(v.slice(v.lastIndexOf('\n', a - 2) + 1, a - 1)) && !muster.test(v.slice(v.lastIndexOf('\n', a - 2) + 1, a - 1)) ? '\n' : '';
    const einzeln = alt.length === 1, p = a + davor.length + neu.length;
    setze(t, v.slice(0, a) + davor + neu + v.slice(e), einzeln ? Math.max(a, p - (e - t.selectionEnd)) : a + davor.length, einzeln ? undefined : p);
  }
  function umklammern(t, z) {
    let a = t.selectionStart, e = t.selectionEnd; const v = t.value, n = z.length;
    if (a === e) { const l = v.slice(0, a).match(/[\p{L}\p{N}]*$/u)[0].length, r = v.slice(a).match(/^[\p{L}\p{N}]*/u)[0].length; a -= l; e += r; }
    while (e > a && /\s/.test(v[e - 1])) e--;
    while (a < e && /\s/.test(v[a])) a++;
    const innen = v.slice(a, e), stern = z === '*';
    const drum = v.slice(a - n, a) === z && v.slice(e, e + n) === z && (!stern || v[a - 2] !== '*' || v.slice(a - 3, a) === '***');
    if (drum) setze(t, v.slice(0, a - n) + innen + v.slice(e + n), a - n, e - n);
    else if (innen.length > 2 * n && innen.startsWith(z) && innen.endsWith(z) && !(stern && innen[1] === '*')) setze(t, v.slice(0, a) + innen.slice(n, -n) + v.slice(e), a, e - 2 * n);
    else setze(t, v.slice(0, a) + z + innen + z + v.slice(e), a + n, e + n);
  }
  function blockEin(t, block, a, e) {
    const v = t.value, p = t.selectionEnd, vor = v.slice(0, p).replace(/\s*$/, ''), nach = v.slice(p).replace(/^\s*/, ''), kopf = vor ? vor + '\n\n' : '';
    setze(t, kopf + block + (nach ? '\n\n' + nach : ''), kopf.length + a, kopf.length + e);
  }
  function formatiere(tun) {
    if (/^s\d$/.test(tun)) return setzeSpalten(+tun[1]);
    if (/^a-/.test(tun)) return ausrichten(tun.slice(2));
    if (tun === 'kleiner' || tun === 'groesser') return groesse(tun === 'groesser' ? 1 : -1);
    const t = textFeld(); if (!t) return;
    if (!F && document.activeElement !== t) t.focus();
    if (/^(h\d|p|liste|nummern)$/.test(tun)) return zeilen(t, tun);
    if (tun === 'fett') return umklammern(t, '**');
    if (tun === 'kursiv') return umklammern(t, '*');
    if (tun === 'kode') return t.value.slice(t.selectionStart, t.selectionEnd).includes('\n') ? kodeblock(t) : umklammern(t, '`');
    if (tun === 'tabelle') return blockEin(t, '| Spalte 1 | Spalte 2 |\n|---|---|\n|  |  |\n|  |  |', 2, 10);
    if (tun === 'link') {
      const a = t.selectionStart, e = t.selectionEnd, v = t.value, s = v.slice(a, e), adresse = /^(https?:\/\/|www\.)\S+$/.test(s), txt = adresse ? 'Text' : s || 'Text', url = adresse ? s : 'https://';
      const neu = `[${txt}](${url})`;
      return adresse || !s ? setze(t, v.slice(0, a) + neu + v.slice(e), a + 1, a + 1 + txt.length) : setze(t, v.slice(0, a) + neu + v.slice(e), a + txt.length + 3, a + neu.length - 1);
    }
  }
  function kodeblock(t) { const v = t.value, a = t.selectionStart, e = t.selectionEnd; setze(t, v.slice(0, a) + '```\n' + v.slice(a, e).replace(/\n$/, '') + '\n```' + v.slice(e), a + 4, e + 4); }

  function opts(fn, taugt) {
    const a = aktiv(); if (!a || !(taugt || gestaltbar)(a.el)) return;
    if (F) return aendere(() => { a.el.opts = a.el.opts || {}; fn(a.el.opts, a.el); K.geaendert(a.el); }, false);
    const fokus = document.activeElement, feld = fokus && fokus.dataset.feld, p = feld && fokus.selectionStart;
    aendere(() => { a.el.opts = a.el.opts || {}; fn(a.el.opts, a.el); K.geaendert(a.el); }, false);
    const f = feld && $(`[data-feld="${feld}"]`); if (f) { f.focus(); try { f.setSelectionRange(p, p); } catch (e) {} } else { const k = $(`.karte[data-id="${S.aktiv}"]`); if (k) k.focus(); }
  }
  const ausrichten = w => opts(o => { o.ausrichtung = o.ausrichtung === w ? '' : w; });
  const groesse = d => opts(o => { const g = Math.round(((o.groesse || 1) + d * 0.1) * 10) / 10; o.groesse = Math.max(0.4, Math.min(3, g)); if (o.groesse === 1) delete o.groesse; });
  function einblenden(art) { opts(o => { const alt = o.einblenden; o.einblenden = art ? Object.assign({}, alt, {art}) : null; }, einblendbar); }

  /* ---------- Reihenfolge des Einblendens ---------- */
  // Schritte je Element zusammengefasst: [{id, von, bis, el}], von und bis ab 1; gleiche Zahlen erscheinen gleichzeitig
  function schritte() {
    const out = [];
    K.einblendungen(folie()).forEach(s => {
      const l = out.find(x => x.id === s.elementId), n = s.index + 1;
      if (l) { l.von = Math.min(l.von, n); l.bis = Math.max(l.bis, n); } else { const f = finde(s.elementId); out.push({id: s.elementId, von: n, bis: n, el: f && f.el}); }
    });
    return out;
  }
  const stueck = el => !el ? 'Element' : /^(text|titel|html)$/.test(el.typ) ? (el.text || '').split('\n').map(klar).find(Boolean) || NAMEN[el.typ] : NAMEN[el.typ] + (el.daten && el.daten.alt ? ': ' + el.daten.alt : '');
  function zeichneReihenfolge() {
    const l = schritte(), box = $('#reihenfolge'), fokus = box.contains(document.activeElement) && document.activeElement.dataset.id;
    box.hidden = ansicht === 'md' || !l.length;
    if (box.hidden) { box.innerHTML = ''; return; }
    box.innerHTML = '<h3>Reihenfolge beim Einblenden</h3><ol>' + l.map(s =>
      `<li tabindex="0" data-id="${s.id}"><b>${s.bis > s.von ? s.von + '–' + s.bis : s.von}</b><span>${esc(stueck(s.el))}</span><span class="tun"><button class="mini" type="button" tabindex="-1" data-tun="auf" title="Früher (Alt+↑)">${ik('auf')}</button><button class="mini" type="button" tabindex="-1" data-tun="ab" title="Später (Alt+↓)">${ik('ab')}</button></span></li>`).join('') + '</ol>';
    if (fokus) { const li = box.querySelector(`[data-id="${fokus}"]`); if (li) li.focus(); }
  }
  function schrittNach(id, d) {
    const ids = schritte().map(s => s.id), i = ids.indexOf(id), j = i + d;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    aendere(() => { K.reihenfolge(folie(), ids); }, false);
    const li = $(`#reihenfolge [data-id="${id}"]`); if (li) li.focus();
  }

  /* ---------- Vorschau ---------- */
  let rahmen = null, rahmenBereit = false, vTimer = null, schritt = 0, schrittMax = 0, bilderGesendet = null, spielt = false, vorschauEingabe = false;
  // Rahmen ohne allow-same-origin: Skripte in fremden Dateien kommen so nicht an die Anmeldung der Plattform
  function neuerRahmen(optionen, zusatz, rechte) {
    const f = document.createElement('iframe');
    f.tabIndex = -1; f.allow = 'fullscreen; autoplay';
    f.setAttribute('sandbox', 'allow-scripts allow-popups ' + (rechte || ''));
    f.srcdoc = K.html(S.satz, Object.assign({bilder: S.bilder}, optionen)).replace('<head>', () => '<head><script>' + zusatz + '</' + 'script>');
    return f;
  }
  // Leere Felder zeigen auf der Folie „Titel“ und „Text“. Die Wörter stehen nur in der Kopie für den Rahmen, nie im Satz.
  function mitPlatz(fn) {
    const leer = S.satz.folien.flatMap(alleElemente).filter(leerText), alt = leer.map(e => e.text);
    leer.forEach(e => { e.text = e.typ === 'titel' ? (/^#{1,6}/.exec((e.text || '').trim()) || ['##'])[0] + ' Titel' : 'Text'; });
    try { return fn(leer.map(e => e.id)); } finally { leer.forEach((e, i) => { e.text = alt[i]; }); }
  }
  // Schreiben auf der Folie: Der Rahmen öffnet das Feld an der Stelle des Elements und meldet jeden Text zurück
  const istText = el => !!el && (el.typ === 'text' || el.typ === 'titel');
  function sendeFeld(mehr) { const el = finde(F.id).el; sende(Object.assign({art: 'schreibe', id: el.id, text: el.text || '', opts: el.opts, a: F.a, e: F.e, platz: el.typ === 'titel' ? 'Titel' : 'Text'}, mehr)); }
  function schreibe(id, mehr) {
    F = null; if (veraltet || vTimer) vorschau();
    S.aktiv = id; F = {id, a: null, e: null};
    $$('#elemente .karte').forEach(k => k.classList.toggle('aktiv', k.dataset.id === id)); zeichneLeiste();
    sende({art: 'markiere', elementId: ''}); rahmen.focus(); sendeFeld(mehr);
  }
  function verlasse() { if (!F) return; F = null; if (veraltet) vorschau(); else sende({art: 'zu'}); }
  function vomFeld(n) {
    if (n.art === 'masse' && n.folie === S.nr) rahmen.style.height = Math.max($('#buehne').clientHeight, n.hoehe + 24) + 'px';
    if (n.art === 'text' && F && F.id === n.id) {
      const t = $(`[data-feld="${n.id}:text"]`); F.a = n.a; F.e = n.e;
      if (t) { t.value = n.wert; eingabe(t); }
    }
    if (n.art === 'auswahl' && F && F.id === n.id) { F.a = n.a; F.e = n.e; const t = $(`[data-feld="${n.id}:text"]`); if (t) { t.setSelectionRange(n.a, n.e); zeichneLeiste(); } }
    if ((n.art === 'klick' || n.art === 'frei') && modus) endeTasten();
    if (n.art === 'klick') {
      if (ansicht === 'md') return cm.focus();
      const el = (finde(n.id) || {el: alleElemente(folie()).find(x => (x._kopf ? x._kopf.id : 'kopf' + x.id) === n.id)}).el;
      if (istText(el)) schreibe(el.id, {punkt: [n.x, n.y]}); else if (el) { window.focus(); fokussiere(erstesFeld(el, true)); }
    }
    if (n.art === 'frei' && ansicht === 'folien') {
      if (F) { verlasse(); return; }
      const l = folie().elemente, letztes = l[l.length - 1];
      if (letztes && leerText(letztes)) return schreibe(letztes.id);
      let neu; aendere(() => { neu = K.neuesElement('text'); setzeEin(neu, {liste: l, i: l.length, eltern: null}); }); schreibe(neu.id);
    }
    if (n.art === 'dateien') dateienRein(n.dateien.map(f => ({name: f.name, file: f})));
    if (n.art === 'druck' || n.art === 'hoch') { const e = Object.assign({}, n, {vomFeld: true, preventDefault() {}, stopPropagation() {}}); if (n.art === 'druck') tasteRunter(e); else tasteHoch(e); }
  }
  function vorschauNeu() {
    if (rahmen) rahmen.remove();
    rahmenBereit = false; veraltet = false; F = null; bilderGesendet = S.bilder;
    // Beim Durchspielen blenden die Elemente ein, beim Schreiben sind alle zu sehen (Klasse bearbeiten)
    rahmen = mitPlatz(leer => neuerRahmen({folie: S.nr, bearbeiten: true, namen: false},
      window.PraesentationFeld.skript(leer, 9 / 16, []) + ";addEventListener('message',function(e){if(e.source===parent&&e.data.art==='spielen')document.body.classList.toggle('bearbeiten',!e.data.an)})"));
    rahmen.title = 'Vorschau';
    $('#buehne').append(rahmen);
  }
  const sende = d => { if (rahmen && rahmenBereit) rahmen.contentWindow.postMessage(d, '*'); };
  function spiele(an) { if (spielt === an) return; spielt = an; sende({art: 'spielen', an}); }
  function zeige(s) { spiele(s != null); schritt = s || 0; sende({art: 'zeige', folie: S.nr, schritt}); sende({art: 'markiere', elementId: spielt ? '' : S.aktiv || ''}); zeichneSchritt(); }
  function vorschauBald(ms) { clearTimeout(vTimer); vTimer = setTimeout(vorschau, ms == null ? 300 : ms); }
  function vorschau() {
    clearTimeout(vTimer); vTimer = null;
    if (!rahmen) return vorschauNeu();
    if (!rahmenBereit) { vorschauBald(100); return; }
    spiele(false); veraltet = false;
    const d = {art: 'satz', satz: S.satz, folie: S.nr, schritt: 0};
    if (bilderGesendet !== S.bilder) { d.bilder = S.bilder; bilderGesendet = S.bilder; }
    sende({art: 'markiere', elementId: S.aktiv || ''}); mitPlatz(leer => sende(Object.assign(d, {leer}))); if (F) sendeFeld(); zeichneSchritt();
  }
  function zeichneSchritt() {
    schrittMax = schritte().reduce((m, x) => Math.max(m, x.bis), 0);
    schritt = Math.min(schritt, schrittMax);
    $('#schrittText').textContent = `Folie ${S.nr + 1} von ${S.satz.folien.length}` + (!schrittMax ? '' : spielt ? `, Schritt ${schritt} von ${schrittMax}` : `, ${schrittMax} ${schrittMax === 1 ? 'Einblendung' : 'Einblendungen'}`);
    $('#schrittZ').disabled = S.nr === 0 && (!spielt || schritt === 0);
    $('#schrittV').disabled = S.nr === S.satz.folien.length - 1 && spielt && schritt >= schrittMax;
  }
  // Der erste Druck auf „weiter“ stellt die Folie auf Anfang, danach kommt Schritt für Schritt alles dazu
  function schrittWeiter(d) {
    verlasse();
    if (d > 0 && !spielt && schrittMax) zeige(0);
    else if (d > 0 && schritt < schrittMax) zeige(schritt + 1);
    else if (d < 0 && spielt && schritt > 0) zeige(schritt - 1);
    else if (S.satz.folien[S.nr + d]) { geheZu(S.nr + d, {still: true}); zeichneSchritt(); zeige(d > 0 ? 0 : schrittMax); }
  }
  window.addEventListener('message', e => {
    const n = e.data;
    if (!n || typeof n !== 'object') return;
    if (rahmen && e.source === rahmen.contentWindow) {
      if (n.art === 'bereit') { rahmenBereit = true; spielt = vorschauEingabe = false; if (bilderGesendet !== S.bilder || vTimer) vorschauBald(0); zeige(); }
      vomFeld(n);
      if (n.art === 'eingabe') { vorschauEingabe = n.an; if (!n.an) fokusAusVorschau(); }
      if (n.art === 'wahl') {                                     // Klick in die Vorschau setzt den Cursor ins passende Feld
        window.focus();
        if (n.folie !== S.nr) geheZu(n.folie);
        const el = n.elementId && (finde(n.elementId) || {el: alleElemente(folie()).find(x => x._kopf && (x._kopf.id === n.elementId) || 'kopf' + x.id === n.elementId)}).el;
        if (el && ansicht === 'folien') fokussiere(erstesFeld(el, true)); else fokusZurueck();
      }
      return;
    }
    if (vortrag && e.source === vortrag.contentWindow) {
      if (n.art === 'folie') { praes.folie = n.folie; praes.stand = n; zeichneSprecher(); }
      if (n.art === 'notizen') oeffneSprecher();
      if (n.art === 'eingabe' && praes) praes.eingabe = n.an;                  // Countdown-Zeit wird gerade geändert
      if (n.art === 'bereit') { vortrag.blur(); vortrag.focus(); }           // erst jetzt nimmt der Rahmen Tasten an
      if (n.art === 'namen') merkeNamen(n);
    }
    if (druck && e.source === druck.contentWindow && n.art === 'gedruckt') { druck.remove(); druck = null; stand(''); }
  });

  /* ---------- Präsentieren und Drucken ---------- */
  let vortrag = null, druck = null;
  // Der Kern merkt sich eingetippte Schülernamen im Speicher des Browsers. Den gibt es im abgeschotteten Rahmen nicht,
  // deshalb reicht diese Seite die Namen hinein und hebt sie auf: bis zum Schließen, mit „merken“ dauerhaft.
  const NAMEN_ORT = 'stunde-klassen';
  let namen = {sessionStorage: null, localStorage: null};
  try { namen.localStorage = localStorage.getItem(NAMEN_ORT); } catch (e) {}
  function merkeNamen(n) {
    if (!(n.ort in namen)) return;
    namen[n.ort] = n.wert;
    if (n.ort === 'localStorage') try { if (n.wert == null) localStorage.removeItem(NAMEN_ORT); else localStorage.setItem(NAMEN_ORT, n.wert); } catch (e) {}
  }
  const namenSpeicher = () => `(function(n){Object.keys(n).forEach(function(ort){var s={getItem:function(){return n[ort]},setItem:function(k,w){n[ort]=w;m()},removeItem:function(){n[ort]=null;m()}};
    function m(){parent.postMessage({art:'namen',ort:ort,wert:n[ort]},'*')}Object.defineProperty(window,ort,{value:s,configurable:true})})})(${JSON.stringify(namen).replace(/</g, '\\u003c')})`;

  function praesentiere() {
    fertigZumSpeichern();
    const b = document.createElement('div'); b.className = 'vortrag';
    praes = {folie: S.nr, ort: b};
    vortrag = neuerRahmen({folie: S.nr, namen: true}, S.satz.folien.some(f => alleElemente(f).some(e => e.typ === 'gruppen')) ? namenSpeicher() : '', 'allow-modals');
    vortrag.title = 'Präsentation';
    b.append(vortrag); document.body.append(b);
    vollbild();
  }
  function vollbild() {
    const b = praes.ort;
    if (b.requestFullscreen) b.requestFullscreen().then(() => praesLeiste(false), () => praesLeiste(true)); else praesLeiste(true);
    if (vortrag) vortrag.focus();
  }
  // Knöpfe nur, solange die Präsentation nicht im Vollbild ist
  function praesLeiste(an) {
    if (!praes) return;
    let l = praes.ort.querySelector('.vknoepfe');
    if (l) l.remove();
    if (!an) return;
    l = document.createElement('div'); l.className = 'vknoepfe';
    [['Vollbild', vollbild], ['Beenden', praesEnde]].forEach(([text, tun]) => { const x = document.createElement('button'); x.className = 'btn'; x.type = 'button'; x.textContent = text; x.onclick = tun; l.append(x); });
    praes.ort.append(l);
  }
  // Sprecheransicht (Taste S): eigenes Fenster für den zweiten Bildschirm. Die Notizen bleiben auf dieser Seite, im Vortrag selbst stehen sie nie.
  function oeffneSprecher() {
    if (!praes) return;
    if (praes.fenster && !praes.fenster.closed) return praes.fenster.focus();
    const w = window.open('', '', 'width=900,height=640');
    if (!w) return praesLeiste(true);
    praes.fenster = w; praes.start = Date.now();
    w.document.title = 'Notizen';
    w.document.body.innerHTML = `<style>body{font:20px/1.45 system-ui,sans-serif;margin:0;padding:20px 26px;color:#222;background:#fff}header{display:flex;gap:20px;align-items:baseline;border-bottom:1px solid #bbb;padding-bottom:10px;color:#555}
      #uhr{margin-left:auto;font-variant-numeric:tabular-nums}h1{font-size:24px;margin:16px 0 8px}#text{white-space:pre-wrap;font-size:26px}#danach{color:#555;margin-top:24px}button{font:inherit;padding:4px 14px}</style>
      <header><button type="button" data-w="zurueck">Zurück</button><button type="button" data-w="weiter">Weiter</button><span id="wo"></span><span id="uhr"></span></header><h1></h1><div id="text"></div><p id="danach"></p>`;
    const gehe = art => vortrag && vortrag.contentWindow.postMessage({art}, '*');
    w.document.querySelectorAll('button').forEach(k => { k.onclick = () => { k.blur(); gehe(k.dataset.w); }; });
    w.document.addEventListener('keydown', e => {
      const art = /^(ArrowRight|ArrowDown|PageDown| |Enter)$/.test(e.key) ? 'weiter' : /^(ArrowLeft|ArrowUp|PageUp)$/.test(e.key) ? 'zurueck' : '';
      if (art) { e.preventDefault(); gehe(art); }
    });
    const uhr = w.setInterval(() => {
      if (!praes || praes.fenster !== w) return w.clearInterval(uhr);
      const s = Math.floor((Date.now() - praes.start) / 1000);
      w.document.getElementById('uhr').textContent = `${new Date().toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit'})} Uhr, ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`;
    }, 500);
    zeichneSprecher();
  }
  function zeichneSprecher() {
    const w = praes && praes.fenster;
    if (!w || w.closed) return;
    const n = praes.stand || {folie: praes.folie}, f = S.satz.folien, d = w.document;
    const titel = x => { const e = x && alleElemente(x).find(y => (y.text || '').trim()); return e ? e.text.trim().split('\n')[0].replace(/^#+\s*|[*_`]|<[^>]*>/g, '').slice(0, 90) : 'ohne Titel'; };
    d.getElementById('wo').textContent = `Folie ${n.folie + 1} von ${f.length}` + (n.schritte ? `, Schritt ${n.schritt} von ${n.schritte}` : '');
    d.querySelector('h1').textContent = titel(f[n.folie]);
    d.getElementById('text').textContent = (f[n.folie] || {}).notizen || 'Keine Notizen zu dieser Folie.';
    d.getElementById('danach').textContent = f[n.folie + 1] ? 'Danach: ' + titel(f[n.folie + 1]) : 'Letzte Folie';
  }
  function praesEnde() {
    const z = praes; if (!z) return;
    if (z.fenster && !z.fenster.closed) z.fenster.close();
    praes = false; vortrag = null; z.ort.remove();
    window.focus();
    if (z.folie !== S.nr) geheZu(z.folie); else fokusZurueck();
  }
  // Eigener Rahmen mit der Druckansicht von reveal: eine Seite je Folie, alle Einblendungen sichtbar
  function drucke() {
    if (druck) druck.remove();
    stand('Druckansicht wird vorbereitet …');
    druck = neuerRahmen({folie: 0, drucken: true}, "var b=setInterval(function(){if(window.Reveal&&Reveal.isReady()&&document.querySelector('.pdf-page')){clearInterval(b);setTimeout(function(){print();parent.postMessage({art:'gedruckt'},'*')},400)}},100)", 'allow-modals');
    druck.className = 'druck';
    document.body.append(druck);
  }
  document.addEventListener('fullscreenchange', () => { 
    if (document.fullscreenElement || !praes) return;
    // Esc beim Ändern der Countdown-Zeit verwirft nur die Eingabe. Das Vollbild beendet der Browser dabei trotzdem.
    if (praes.eingabe) { vortrag.contentWindow.postMessage({art: 'verwerfen'}, '*'); return praesLeiste(true); }
    // Der Browser verlässt das Vollbild, wenn das Fenster mit den Notizen aufgeht. Dann läuft die Präsentation weiter.
    if (praes.fenster && !praes.fenster.closed) praesLeiste(true); else praesEnde();
  });

  /* ---------- Markdown-Ansicht ---------- */
  let cm = null, mdTimer = null, mdStarts = [], mdStill = false;
  CodeMirror.defineMode('folien', () => ({
    startState: () => ({erste: true, kopf: false, code: false, huelle: false}),
    token(s, z) {
      if (s.sol()) {
        const erste = z.erste; z.erste = false;
        if (s.match(/^---\s*$/)) { if (erste) { z.kopf = true; return 'huelle'; } if (z.kopf) { z.kopf = false; return 'huelle'; } if (!z.code) return 'trenner'; }
        if (z.kopf) { s.skipToEnd(); return 'huelle'; }
        if (!z.code && s.match(/^--\s*$/)) return 'trenner';
        if (s.match(/^\s*```/)) { z.code = !z.code; s.skipToEnd(); return 'kode'; }
        if (z.code) { s.skipToEnd(); return 'kode'; }
        if (s.match(/^#{1,6}\s/)) { s.skipToEnd(); return 'kopfzeile'; }
        if (s.match(/^\s*([-*+]|\d+[.)])\s/)) return 'zeichen';
      }
      if (z.huelle) { if (s.skipTo(z.huelle)) { s.match(z.huelle); z.huelle = false; } else s.skipToEnd(); return 'huelle'; }
      if (s.match('<!--')) { z.huelle = '-->'; return 'huelle'; }
      if (s.match(/^<style/i)) { z.huelle = '</style>'; return 'huelle'; }
      if (s.match(/^<\/?[a-zA-Z][^>]*>?/)) return 'huelle';
      if (s.match(/^\*\*[^*]+\*\*/)) return 'fett';
      if (s.match(/^`[^`]+`/)) return 'kode';
      s.next(); s.eatWhile(/[^<*`]/); return null;
    },
    blankLine() {}
  }));
  // Zeichenposition, an der jede Folie in der Datei beginnt
  function anfaenge() { return S.satz.folien.map((f, i) => K.schreiben(Object.assign({}, S.satz, {folien: S.satz.folien.slice(0, i)})).length); }
  function mdFuellen() {
    mdStill = true;
    const text = K.schreiben(S.satz), pos = cm.getCursor(), oben = cm.getScrollInfo().top;
    if (cm.getValue() !== text) { cm.setValue(text); cm.setCursor(pos); cm.scrollTo(null, oben); }
    cm.clearHistory(); mdStarts = anfaenge(); mdStill = false;
    mdCursor();
  }
  function mdFolie() { const p = cm.indexFromPos(cm.getCursor()); let i = mdStarts.length - 1; while (i > 0 && mdStarts[i] > p) i--; return i; }
  function mdCursor() {
    if (mdFolie() === S.nr) return;
    mdStill = true;
    let p = mdStarts[S.nr] || 0; const v = cm.getValue();
    const m = v.slice(p).match(/^(\s|---?\s*\n)*/); p += m ? m[0].length : 0;
    cm.setCursor(cm.posFromIndex(p)); cm.scrollIntoView({from: cm.getCursor(), to: cm.getCursor()}, 120); mdStill = false;
  }
  function mdUebernehmen() {
    if (!mdTimer) return;
    clearTimeout(mdTimer); mdTimer = null;
    S.satz = K.lesen(cm.getValue()); S.aktiv = null;
    if (!S.satz.folien.length) S.satz.folien = [leereFolie()];
    mdStarts = anfaenge();
    S.nr = Math.min(mdFolie(), S.satz.folien.length - 1);
    zeichneListe(); zeichneFehlend(); folgen();
    clearTimeout(merkTimer); merkTimer = setTimeout(merke, 700); knoepfe();
  }
  // Eingabetaste: sichtbarer Umbruch im Fließtext, Listen gehen weiter
  function mdEnter(c) {
    if (c.somethingSelected()) c.replaceSelection('');
    const v = c.getValue(), p = c.indexFromPos(c.getCursor()), art = T.arten(v, true)[c.getCursor().line];
    if (art === 'tabelle' || art === 'trenn') return CodeMirror.Pass;
    const x = T.enter(v, p, p, false, true), w = x.wert; let i = 0, j = 0;
    while (i < v.length && v[i] === w[i]) i++;
    while (j < v.length - i && j < w.length - i && v[v.length - 1 - j] === w[w.length - 1 - j]) j++;
    c.replaceRange(w.slice(i, w.length - j), c.posFromIndex(i), c.posFromIndex(v.length - j)); c.setCursor(c.posFromIndex(x.a)); c.scrollIntoView(null);
  }
  function ansichtWechsel(neu) {
    neu = neu || (ansicht === 'md' ? 'folien' : 'md');
    if (neu === ansicht) return;
    if (ansicht === 'md') mdUebernehmen(); else { zeitFertig(); verlasse(); }
    merkeOffenes();
    ansicht = neu;
    $('#mitte').hidden = neu === 'md'; $('#mdPane').hidden = neu !== 'md';
    $('#ansFolien').classList.toggle('an', neu === 'folien'); $('#ansMd').classList.toggle('an', neu === 'md');
    if (neu === 'md') {
      if (!cm) {
        cm = CodeMirror.fromTextArea($('#mdText'), {mode: 'folien', lineNumbers: true, lineWrapping: true, extraKeys: {Enter: mdEnter, 'Ctrl-Z': () => springe(-1), 'Cmd-Z': () => springe(-1), 'Ctrl-Y': () => springe(1), 'Shift-Ctrl-Z': () => springe(1), 'Shift-Cmd-Z': () => springe(1), Tab: false, 'Shift-Tab': false}});
        cm.on('change', () => { if (mdStill) return; clearTimeout(mdTimer); mdTimer = setTimeout(mdUebernehmen, 400); });
        cm.on('cursorActivity', () => { if (mdStill || mdTimer) return; const i = mdFolie(); if (i !== S.nr) geheZu(i, {ausMd: true}); });
      }
      zeichneLeiste(); zeichneReihenfolge(); mdFuellen(); cm.refresh(); mdCursor(); cm.focus();
    } else { zeichne(); fokussiere((folie().elemente[0] || {}).id); }
  }

  /* ---------- Bilder ---------- */
  const bildPfad = q => { let p = String(q || '').replace(/^\.\//, ''); try { p = decodeURIComponent(p); } catch (e) {} return p; };
  const alsDataUrl = blob => new Promise((ok, nein) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => nein(r.error); r.readAsDataURL(blob); });
  function bytes(dataUrl) { const [k, d] = [dataUrl.slice(0, dataUrl.indexOf(',')), dataUrl.slice(dataUrl.indexOf(',') + 1)]; if (!/;base64$/.test(k)) return new TextEncoder().encode(decodeURIComponent(d)); const b = atob(d), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  const MIME = {png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp'};
  const endung = n => (String(n).match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || '';
  const istBild = f => /^image\//.test(f.type) || !!MIME[endung(f.name)];
  // Bilder, auf die der Satz verweist
  function verweise() {
    const md = K.schreiben(S.satz), out = new Set();
    for (const m of md.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)|<img\b[^>]*?\bsrc="([^"]+)"/g)) { const q = m[1] || m[2]; if (!/^([a-z]+:|\/\/)/i.test(q)) out.add(bildPfad(q)); }
    return [...out];
  }
  function zeichneFehlend() {
    const f = verweise().filter(p => !S.bilder[p]), box = $('#fehlend');
    box.hidden = !f.length;
    if (f.length) box.innerHTML = `<span title="${esc(f.join('\n'))}">${f.length === 1 ? '1 Bild fehlt' : f.length + ' Bilder fehlen'}: Ordner „assets“ hierher ziehen</span><button class="btn" type="button" id="assetsWahl">Ordner wählen</button>`;
  }
  async function legeAb(blob, name) {
    const url = await alsDataUrl(blob.type ? blob : new Blob([blob], {type: MIME[endung(name)] || 'image/png'}));
    const schon = Object.keys(S.bilder).find(p => S.bilder[p] === url); if (schon) return schon;
    const art = endung(name) || (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
    const stamm = String(name || 'bild').replace(/\.[a-z0-9]+$/i, '').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'bild';
    let p = `assets/${stamm}.${art}`, n = 2;
    while (S.bilder[p]) p = `assets/${stamm}_${n++}.${art}`;
    S.bilder = Object.assign({}, S.bilder, {[p]: url});
    return p;
  }
  async function bilderRein(dateien, ort) {
    const fehlen = verweise().filter(p => !S.bilder[p]);
    for (const d of dateien) {
      const passt = fehlen.find(p => p.split('/').pop() === d.name);
      if (passt) { const url = await alsDataUrl(d.type ? d : new Blob([d], {type: MIME[endung(d.name)]})); S.bilder = Object.assign({}, S.bilder, {[passt]: url}); continue; }
      const pfad = await legeAb(d, d.name === 'image.png' ? 'bild' : d.name);
      const o = ort; ort = null;
      aendere(() => setzeEin(K.neuesElement('bild', {daten: {quelle: './' + pfad, alt: '', hoehe: null}}), o || undefined));
    }
    zeichneFolie(); zeichneFehlend(); folgen(); merke();
  }

  /* ---------- Hineinziehen und Einfügen ---------- */
  function textRein(text, ort) {
    const neu = K.ausText(T.umbrueche(text));
    if (!neu.length) return;
    aendere(() => {
      const erste = neu.shift().elemente;
      const o = ort || stelleFuer('spalten');
      const ziel = o.eltern && erste.some(e => !darfIn(e.typ, o.eltern)) ? stelleFuer('spalten') : o;
      const a = aktiv(), leer = !ort && a && leerText(a.el) && a.el.typ === 'text' && ziel.liste === a.liste;
      ziel.liste.splice(leer ? a.i : ziel.i, leer ? 1 : 0, ...erste);
      erste.concat(ziel.eltern || [], folie()).forEach(K.geaendert);
      neu.forEach((f, i) => { S.satz.folien.splice(S.nr + 1 + i, 0, f); K.geaendert(f); });
      return erste.length ? erste[erste.length - 1].id : null;
    });
  }
  // Ordner beim Ablegen auflösen → [{name (Pfad), file}]
  async function ausAblage(dt) {
    const wurzeln = [...dt.items].filter(i => i.kind === 'file').map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()), dateien = [...dt.files];
    if (!wurzeln.some(w => w && w.isDirectory)) return dateien.map(f => ({name: f.name, file: f}));
    const out = [];
    const lies = async (e, pfad) => {
      if (e.isFile) out.push({name: pfad + e.name, file: await new Promise((a, b) => e.file(a, b))});
      else { const r = e.createReader(); for (;;) { const t = await new Promise((a, b) => r.readEntries(a, b)); if (!t.length) break; for (const x of t) await lies(x, pfad + e.name + '/'); } }
    };
    for (const w of wurzeln) if (w) await lies(w, '');
    return out;
  }
  async function dateienRein(liste, ort) {
    try {
      const zip = liste.find(d => /\.zip$/i.test(d.name)), md = liste.filter(d => /\.(md|markdown|txt)$/i.test(d.name));
      if (zip) return await oeffneZip(zip.file);
      if (md.length) return await oeffneDateien(liste);
      const b = liste.filter(d => istBild(d.file));
      if (b.length) return await bilderRein(b.map(d => d.file), ort);
      stand('Diese Datei kann der Editor nicht öffnen (möglich: .md, .zip, Bilder, Text).', true);
    } catch (e) { stand('Öffnen fehlgeschlagen: ' + e.message, true); }
  }

  let gezogen = null;           // {art: 'folie', i} oder {art: 'element', id}
  function ablageOrt(e) {
    const k = e.target.closest ? e.target.closest('.spalte,.innen') : null;
    const behaelter = k || $('#elemente'), karte = k && k.closest('.karte'), eltern = karte ? finde(karte.dataset.id).el : null;
    const liste = !eltern ? folie().elemente : eltern.kinder || eltern.spalten[+k.dataset.spalte].elemente;
    const karten = $$(':scope > .karte', behaelter);
    let i = karten.findIndex(x => { const r = x.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
    if (i < 0) i = karten.length;
    return {liste, i, eltern, karten, behaelter};
  }
  const marken0 = () => $$('.davor,.danach,.ziel,.drueber').forEach(x => x.classList.remove('davor', 'danach', 'ziel', 'drueber'));
  function ziehen() {
    const ol = $('#folienliste'), m = $('#mitte');
    document.addEventListener('dragstart', e => {
      const li = e.target.closest && e.target.closest('#folienliste li'), k = e.target.closest && e.target.closest('.kopf');
      gezogen = li ? {art: 'folie', i: +li.dataset.i} : k ? {art: 'element', id: k.parentNode.dataset.id} : null;
      if (gezogen) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-folien', '1'); (li || k.parentNode).classList.add('zieht'); if (k) e.dataTransfer.setDragImage(k, 10, 10); }
    });
    document.addEventListener('dragend', () => { gezogen = null; marken0(); $$('.zieht').forEach(x => x.classList.remove('zieht')); });
    ol.addEventListener('dragover', e => {
      if (!gezogen || gezogen.art !== 'folie') return;
      e.preventDefault(); marken0();
      const li = e.target.closest('li'); if (!li) return;
      const r = li.getBoundingClientRect(); li.classList.add(e.clientY < r.top + r.height / 2 ? 'davor' : 'danach');
    });
    ol.addEventListener('drop', e => {
      if (!gezogen || gezogen.art !== 'folie') return;
      e.preventDefault(); e.stopPropagation();
      const li = ol.querySelector('.davor,.danach'); if (!li) return;
      let z = +li.dataset.i + (li.classList.contains('danach') ? 1 : 0); if (z > gezogen.i) z--;
      const v = gezogen.i; marken0(); folieNach(v, z);
    });
    document.addEventListener('dragover', e => {
      if (gezogen && gezogen.art === 'folie') return;
      const imFeld = !gezogen && e.target.closest && e.target.closest('textarea,input,.CodeMirror') && ![...e.dataTransfer.types].includes('Files');
      marken0();
      if (imFeld) return;                                       // Text in ein Feld ziehen: macht der Browser selbst
      e.preventDefault();
      if (ansicht === 'md' || !m.contains(e.target)) return;
      const z = ablageOrt(e);
      if (!gezogen) m.classList.add('drueber');
      if (z.behaelter.id !== 'elemente') z.behaelter.classList.add('ziel');
      if (z.karten[z.i]) z.karten[z.i].classList.add('davor'); else if (z.karten.length) z.karten[z.karten.length - 1].classList.add('danach');
    });
    document.addEventListener('dragleave', e => { if (!e.relatedTarget) marken0(); });
    document.addEventListener('drop', async e => {
      const imFeld = !gezogen && e.target.closest && e.target.closest('textarea,input,.CodeMirror') && !e.dataTransfer.files.length;
      marken0();
      if (imFeld) return;
      e.preventDefault();
      const z = ansicht === 'folien' && m.contains(e.target) ? ablageOrt(e) : null, ort = z && {liste: z.liste, i: z.i, eltern: z.eltern};
      if (gezogen) {
        const a = gezogen.art === 'element' && finde(gezogen.id); gezogen = null;
        if (!a || !ort || !darfIn(a.el.typ, ort.eltern) || ort.eltern === a.el || (ort.liste === a.liste && (ort.i === a.i || ort.i === a.i + 1))) return;
        if (listen([a.el], null, []).slice(1).some(l => l.liste === ort.liste)) return;      // nicht in sich selbst
        return versetze(a, Object.assign(ort, {nachEntfernen: true}));
      }
      if (e.dataTransfer.files.length) { const l = await ausAblage(e.dataTransfer); return dateienRein(l, ort); }
      const t = e.dataTransfer.getData('text/plain'); if (t.trim()) textRein(t, ort);
    });
    document.addEventListener('paste', e => {
      if ($('#dlg').open) return;
      const c = e.clipboardData, text = c.getData('text/plain'), dateien = [...c.files];
      const imFeld = e.target.closest && e.target.closest('textarea,input');
      if (dateien.length && !text) { e.preventDefault(); dateienRein(dateien.map(f => ({name: f.name, file: f}))); return; }
      if (imFeld && e.target.dataset.teil === 'text' && e.target.closest('.karte:not(.html)') && /\n/.test(text.trim())) {
        const t = e.target, a = t.selectionStart, neu = T.umbrueche(text); e.preventDefault();
        return setze(t, t.value.slice(0, a) + neu + t.value.slice(t.selectionEnd), a + neu.length);
      }
      if (imFeld || ansicht === 'md' || !text.trim()) return;
      e.preventDefault(); textRein(text);
    });
  }

  /* ---------- Öffnen und Speichern ---------- */
  function fenster(html, knoepfe, danach) {
    const d = $('#dlg');
    d.innerHTML = html + `<div class="knopfreihe">${knoepfe.map(([w, t, h]) => `<button class="btn${h ? ' haupt' : ''}" type="button" value="${w}">${t}</button>`).join('')}</div>`;
    d.returnValue = '';
    if (danach) danach(d);
    return new Promise(ok => {
      const zu = w => { d.onclose = null; if (d.open) d.close(); d.onkeydown = null; ok(w); };
      $$('.knopfreihe button', d).forEach(b => { b.onclick = () => zu(b.value); });
      d.onclose = () => zu('');
      d.onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); const h = d.querySelector('.knopfreihe .haupt'); if (h) h.click(); } };
      d.showModal();
      const f = d.querySelector('[autofocus],.knopfreihe .haupt'); if (f) f.focus();
    });
  }
  async function darfErsetzen() {
    if (ansicht === 'md') mdUebernehmen();
    if (gespeichert || istBeispiel) return true;
    const w = await fenster(`<h3>„${esc(S.name)}“ ist nicht gespeichert</h3><p>Der Entwurf wird ersetzt.</p>`, [['', 'Abbrechen'], ['weg', 'Verwerfen'], ['sichern', 'Erst speichern', true]]);
    if (w === 'sichern') await speichere();
    return !!w;
  }
  function lade(md, bilder, name, opt) {
    S.satz = typeof md === 'string' ? K.lesen(md) : md; S.bilder = bilder || {}; S.name = name || 'slides'; S.nr = 0; S.aktiv = null;
    if (!S.satz.folien.length) S.satz.folien = [leereFolie()];
    istBeispiel = !!(opt && opt.beispiel); gespeichert = !(opt && opt.offen);
    $('#beispiel').hidden = !istBeispiel;
    if (rahmen) { rahmen.remove(); rahmen = null; }
    clearTimeout(mdTimer); mdTimer = null;
    alles();
    if (ansicht === 'md') mdFuellen();
    verlaufNeu();
  }
  async function oeffneDateien(liste) {          // [{name: Pfad, file}], darin eine .md
    const md = liste.filter(d => /\.(md|markdown|txt)$/i.test(d.name)).sort((a, b) => a.name.split('/').length - b.name.split('/').length || (/(^|\/)slides\.md$/i.test(b.name) - /(^|\/)slides\.md$/i.test(a.name)))[0];
    if (!md) throw new Error('keine .md-Datei gefunden');
    if (!await darfErsetzen()) return;
    const basis = md.name.replace(/[^/]*$/, ''), bilder = {};
    for (const d of liste) if (d !== md && d.name.startsWith(basis)) {
      const pfad = d.name.slice(basis.length), typ = MIME[endung(pfad)] || 'application/octet-stream';
      bilder[pfad] = await alsDataUrl(new Blob([d.file], {type: typ}));
    }
    const text = await md.file.text(), eigen = md.name.split('/').pop().replace(/\.[^.]+$/, '');
    lade(text, bilder, eigen);
    stand('Geöffnet: ' + md.name);
  }
  async function oeffneZip(datei) {
    const inhalt = (await Zip.lese(datei)).filter(d => !/(^|\/)(__MACOSX|\.DS_Store)/.test(d.name));
    await oeffneDateien(inhalt.map(d => ({name: d.name, file: new Blob([d.daten])})));
  }
  async function neu() { if (await darfErsetzen()) { leere(); } }
  function leere() {
    const satz = K.neuerSatz();
    satz.folien = [leereFolie()];
    lade(satz, {}, 'slides'); if (ansicht === 'folien') fokussiere(folie().elemente[0].id);
  }

  const dateiname = () => (S.name.trim() || 'slides').replace(/[\\/:*?"<>|]+/g, '_');
  function herunter(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
  function fertigZumSpeichern() { if (ansicht === 'md') mdUebernehmen(); else zeitFertig(); merkeOffenes(); }
  // Leere Überschriften („##“) sind nur Platzhalter im Editor
  function mdFertig() {
    const leer = S.satz.folien.flatMap(alleElemente).filter(e => e.typ === 'titel' && leerText(e)), alt = leer.map(e => e.text);
    leer.forEach(e => { e.text = ''; });
    try { return K.schreiben(S.satz); } finally { leer.forEach((e, i) => { e.text = alt[i]; }); }
  }
  async function speichere(art) {
    fertigZumSpeichern();
    const n = dateiname(), hatDateien = Object.keys(S.bilder).length > 0;
    art = art || (hatDateien ? 'zip' : 'md');
    try {
      if (art === 'md' || art === 'zip') {
        const md = mdFertig();
        if (art === 'md') herunter(new Blob([md], {type: 'text/markdown'}), n + '.md');
        else herunter(await Zip.erstelle([['slides.md', md], ...Object.keys(S.bilder).map(p => [p, bytes(S.bilder[p])])]), n + '.zip');
        gespeichert = true; entwurfBald();
        stand('Gespeichert: ' + n + '.' + art);
      } else if (art === 'html') herunter(new Blob([exportHtml()], {type: 'text/html'}), n + '.html');
      else if (art === 'pptx') {
        stand('PowerPoint wird erstellt …');
        const e = await window.PraesentationPptx.exportieren(S.satz, {bilder: S.bilder});
        herunter(e.blob, n + '.pptx'); stand('Gespeichert: ' + n + '.pptx');
        if (e.hinweise && e.hinweise.length) fenster(`<h3>In PowerPoint anders</h3><ul>${e.hinweise.map(h => `<li>${esc(h)}</li>`).join('')}</ul>`, [['ok', 'OK', true]]);
      } else if (art === 'pdf') drucke();
    } catch (e) { stand('Speichern fehlgeschlagen: ' + e.message, true); console.error(e); }
  }
  const exportHtml = () => K.html(S.satz, {bilder: S.bilder});

  async function angaben() {
    const k = S.satz.kopf || {}, f = (n, t, h) => `<span>${t}</span><input class="feld" name="${n}" value="${esc(k[n])}" ${h || ''}>`;
    const w = await fenster(`<h3>Angaben zur Präsentation</h3><div class="form">${f('titel', 'Titel', 'autofocus')}${f('autor', 'Name')}${f('datum', 'Datum')}
</div>`, [['', 'Abbrechen'], ['ok', 'Übernehmen', true]]);
    if (!w) return;
    const neu = {}; $$('#dlg [name]').forEach(i => { neu[i.name] = i.value.trim(); });
    if (Object.keys(neu).every(n => (k[n] || '') === neu[n])) return;
    aendere(() => { S.satz.kopf = Object.assign(k, neu); }, false);
  }

  /* ---------- Entwurf im Browser (IndexedDB) ---------- */
  const TAB = Math.random().toString(36).slice(2);
  let dbP = null, eTimer = null, bilderGesichert = null, fremd = false, entwurfGeht = true;
  function db() {
    return dbP = dbP || new Promise((ok, nein) => {
      const r = indexedDB.open('praesentation', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('entwurf');
      r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error);
    });
  }
  async function dbTun(modus_, fn) {
    const d = await db();
    return new Promise((ok, nein) => { const t = d.transaction('entwurf', modus_), r = fn(t.objectStore('entwurf')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => nein(t.error); });
  }
  const entwurfBald = () => { clearTimeout(eTimer); eTimer = setTimeout(sichere, 800); };
  async function sichere() {
    clearTimeout(eTimer); eTimer = null;
    if (!entwurfGeht || !S.satz) return;
    try {
      const alt = await dbTun('readonly', s => s.get('satz'));
      if (alt && alt.tab !== TAB && !fremd && Date.now() - alt.zeit < 86400000 && alt.zeit > start) {     // ein anderes Fenster schreibt gerade mit
        fremd = true; entwurfGeht = false;
        const w = await fenster('<h3>In einem anderen Fenster geöffnet</h3><p>Dort liegt ein neuerer Entwurf. Hier wird er sonst überschrieben.</p>', [['', 'Hier nicht sichern'], ['ja', 'Überschreiben']]);
        if (!w) { stand('Kein Entwurf in diesem Fenster – bitte speichern.', true); return; }
        entwurfGeht = true;
      }
      if (bilderGesichert !== S.bilder) { const b = S.bilder; await dbTun('readwrite', s => s.put(b, 'bilder')); bilderGesichert = b; }
      const e = {md: K.schreiben(S.satz), name: S.name, nr: S.nr, gespeichert, beispiel: istBeispiel, zeit: Date.now(), tab: TAB};
      await dbTun('readwrite', s => s.put(e, 'satz'));
    } catch (e) { entwurfGeht = false; stand('Der Browser sichert hier keinen Entwurf – bitte selbst speichern.', true); }
  }
  const start = Date.now();
  window.addEventListener('beforeunload', e => { if (eTimer) sichere(); if (!entwurfGeht && !gespeichert) e.preventDefault(); });

  /* ---------- Tasten ---------- */
  let modus = '', altAllein = false, altZeit = 0, altRechts = false, vorsilbe = '';
  const istAltGr = e => altRechts || e.key === 'AltGraph' || (e.getModifierState && e.getModifierState('AltGraph'));
  const BEFEHLE = {
    n: ['neue Folie', () => neueFolie()], v: ['vorige Folie', () => geheZu(S.nr - 1), 1], w: ['nächste Folie', () => geheZu(S.nr + 1), 1],
    i: ['Baustein einfügen', () => auswahl()], s: ['Spalten 1, 2, 3', () => { const s = spaltenEl(); setzeSpalten(((s ? s.spalten.length : 1) % 3) + 1); }, 1],
    r: ['Ausrichtung', () => { const a = aktiv(), o = a && a.el.opts && a.el.opts.ausrichtung; const w = ['', 'links', 'mitte', 'rechts']; const n = w[(w.indexOf(o || '') + 1) % 4]; opts(x => { x.ausrichtung = n; }); }, 1],
    e: ['Einblenden', () => { const a = aktiv(); if (!a) return; const w = a.el.typ === 'text' ? ['', 'ganz', 'punkte'] : ['', 'ganz']; const o = (a.el.opts || {}).einblenden; einblenden(w[(w.indexOf(o ? o.art : '') + 1) % w.length]); }, 1],
    o: ['Reihenfolge', () => { const li = $('#reihenfolge li'); if (li) li.focus(); else stand('Auf dieser Folie wird nichts nacheinander eingeblendet.'); }],
    m: ['Folien / Markdown', () => ansichtWechsel()], p: ['Präsentieren', () => praesentiere()], q: ['Folienliste', () => { const li = $('#folienliste li.an'); if (li) li.focus(); }]
  };
  const ZEIGEN = [['1 … 9', 'ins Feld'], ['0', 'Notizen'], ['N'], ['V'], ['W'], ['I'], ['↑ ↓', 'Element verschieben'], ['Entf', 'Element löschen'], ['S'], ['R'], ['+ −', 'Schriftgröße'], ['E'], ['O'], ['↵', 'Schritt in der Vorschau'], ['Q'], ['M'], ['P']];

  function nummern() {
    const f = $$('#elemente .karte > .nr'), viele = f.length > 9;
    f.forEach((n, i) => { n.dataset.nr = !viele || i < 8 ? i + 1 : zahl(i - 8); n.textContent = n.dataset.nr.split('').join(' '); });
    function zahl(k) { return k < 8 ? '9' + (k + 1) : '9' + zahl(k - 8); }
  }
  function zeigeTasten(m) {
    modus = m; vorsilbe = '';
    document.body.classList.add('tasten');
    const h = $('#tastenhilfe');
    h.innerHTML = ZEIGEN.map(([t, x]) => `<div><kbd>${t}</kbd> ${x || BEFEHLE[t.toLowerCase()][0]}</div>`).join('') + `<div class="fuss">${m === 'stehen' ? 'Taste ohne Alt drücken, Esc schließt' : 'Alt nur kurz antippen: Die Tasten bleiben stehen'}</div>`;
    h.hidden = false; sende({art: 'tasten', an: m === 'stehen'});
  }
  function endeTasten() { modus = ''; vorsilbe = ''; document.body.classList.remove('tasten'); $('#tastenhilfe').hidden = true; sende({art: 'tasten', an: false}); $$('.nr.weg').forEach(n => n.classList.remove('weg')); }
  function ziffer(z) {
    if (ansicht === 'md') return 'ende';
    if (z === '0' && !vorsilbe) { $('#notizen').focus(); return 'ende'; }
    vorsilbe += z;
    const alle = $$('#elemente .nr'), treffer = alle.filter(n => n.dataset.nr.startsWith(vorsilbe));
    const genau = alle.find(n => n.dataset.nr === vorsilbe);
    if (genau) { const id = genau.parentNode.dataset.id; if (istText(finde(id).el)) schreibe(id); else { window.focus(); fokussiere(id); } return 'ende'; }
    if (!treffer.length) return 'ende';
    alle.forEach(n => n.classList.toggle('weg', !treffer.includes(n)));
    return 'bleib';
  }
  // Rückgabe: '' unbekannt, 'ende' erledigt, 'bleib' Anzeige bleibt für weitere Tasten
  function befehl(e, mitAlt) {
    const d = /^(Digit|Numpad)(\d)$/.exec(e.code || '');
    if (d && !e.shiftKey && !(mitAlt && d[1] === 'Numpad')) return ziffer(d[2]);        // Alt + Ziffernblock schreibt unter Windows Sonderzeichen
    const inReihe = $('#reihenfolge').contains(document.activeElement) && document.activeElement.dataset.id, inListe = document.activeElement && document.activeElement.closest('#folienliste');
    switch (e.key) {
      case 'ArrowUp': case 'ArrowDown': {
        const r = e.key === 'ArrowUp' ? -1 : 1;
        if (inReihe) schrittNach(inReihe, r); else if (inListe) { folieNach(S.nr, S.nr + r); $('#folienliste li.an').focus(); } else if (S.aktiv && ansicht === 'folien') verschiebe(S.aktiv, r, e.shiftKey);
        return 'bleib';
      }
      case 'PageUp': geheZu(S.nr - 1); return 'bleib';
      case 'PageDown': geheZu(S.nr + 1); return 'bleib';
      case 'Enter': schrittWeiter(e.shiftKey ? -1 : 1); return 'bleib';
      case 'Delete': if (S.aktiv && ansicht === 'folien') loesche(S.aktiv); return 'ende';
      case '+': groesse(1); return 'bleib';
      case '-': case '−': groesse(-1); return 'bleib';
    }
    let k = e.key.length === 1 ? e.key.toLowerCase() : '';
    if (!/^[a-z]$/.test(k)) k = mitAlt && /^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : '';
    const b = BEFEHLE[k];
    if (!b) return '';
    b[1]();
    return b[2] ? 'bleib' : 'ende';
  }
  function tasteRunter(e) {
    if (e.code === 'AltRight') altRechts = true;
    if (praes || $('#dlg').open) return;
    if (e.key === 'Alt' && !istAltGr(e) && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();                                       // sonst öffnet Firefox seine Menüleiste
      if (e.repeat) return;
      if (modus === 'stehen') { endeTasten(); altAllein = false; } else { zeigeTasten('halten'); altAllein = true; altZeit = Date.now(); }
      return;
    }
    if (istAltGr(e)) { if (modus) endeTasten(); return; }
    if (['Shift', 'Control', 'Meta', 'CapsLock'].includes(e.key)) return;
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      altAllein = false;
      const w = befehl(e, true);
      if (w) { e.preventDefault(); e.stopPropagation(); if (w === 'ende') endeTasten(); }
      return;
    }
    if (modus === 'stehen') {
      if (e.ctrlKey || e.metaKey) { endeTasten(); return; }
      if (e.key === 'Escape') { endeTasten(); e.preventDefault(); e.stopPropagation(); return; }
      const w = befehl(e, false);
      if (w) { e.preventDefault(); e.stopPropagation(); }
      if (w !== 'bleib') endeTasten();
      return;
    }
    const strg = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (strg && k === 's') { e.preventDefault(); speichere(); return; }
    if (strg && k === 'o') { e.preventDefault(); $('#dateiWahl').click(); return; }
    if (strg && ansicht === 'folien') {
      if (k === 'z') { e.preventDefault(); springe(e.shiftKey ? 1 : -1); return; }
      if (k === 'y') { e.preventDefault(); springe(1); return; }
      if (textFeld() && (F || document.activeElement === textFeld())) { const t = {b: 'fett', i: 'kursiv', k: 'link'}[k]; if (t) { e.preventDefault(); formatiere(t); return; } }
    }
    if (!strg) nebenbei(e);
  }
  // Pfeile, Eingabe, Entf und Esc in Listen und auf Karten; Listen im Text fortsetzen
  function nebenbei(e) {
    const a = document.activeElement; if (!a) return;
    if (e.vomFeld) { if (F && (e.key === 'Escape' || e.key === 'Tab')) { const id = F.id; verlasse(); window.focus(); $(`.karte[data-id="${id}"]`).focus(); } return; }
    if (a.closest('#folienliste')) {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { geheZu(S.nr + (e.key === 'ArrowUp' ? -1 : 1)); $('#folienliste li.an').focus(); }
      else if (e.key === 'Delete') { folieWeg(S.nr); $('#folienliste li.an').focus(); }
      else if (e.key === 'Enter') { const el = folie().elemente[0]; if (el && ansicht === 'folien') fokussiere(erstesFeld(el)); }
      else return;
      e.preventDefault(); return;
    }
    if (a.closest('#reihenfolge') && a.dataset.id) {
      const n = e.key === 'ArrowUp' ? a.previousElementSibling : e.key === 'ArrowDown' ? a.nextElementSibling : null;
      if (n) n.focus(); else if (e.key === 'Enter') fokussiere(a.dataset.id); else return;
      e.preventDefault(); return;
    }
    if (a.classList.contains('karte')) {
      const karten = $$('#elemente .karte'), i = karten.indexOf(a);
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { const n = karten[i + (e.key === 'ArrowUp' ? -1 : 1)]; if (n) n.focus(); }
      else if (e.key === 'Enter') fokussiere(a.dataset.id, null);
      else if (e.key === 'Delete' || e.key === 'Backspace') loesche(a.dataset.id);
      else if (e.key === 'Escape') { const f = finde(a.dataset.id); if (f && f.eltern) $(`.karte[data-id="${f.eltern.id}"]`).focus(); }
      else return;
      e.preventDefault(); return;
    }
    if (e.key === 'Escape' && a.dataset.feld) { a.closest('.karte').focus(); e.preventDefault(); return; }
    if (a.tagName === 'TEXTAREA' && a.dataset.teil === 'text' && !a.closest('.karte.html')) {
      if (e.key === 'Enter') { e.preventDefault(); const x = T.enter(a.value, a.selectionStart, a.selectionEnd, e.shiftKey); setze(a, x.wert, x.a); }
      else if (e.key === 'Tab') { const x = T.tab(a.value, a.selectionStart, e.shiftKey); if (x) { e.preventDefault(); setze(a, x.wert, x.a, x.e); } }
    }
  }
  window.addEventListener('keydown', tasteRunter, true);
  function tasteHoch(e) {
    if (e.code === 'AltRight') { altRechts = false; return; }
    if (e.key !== 'Alt') return;
    if (modus) e.preventDefault();
    if (modus === 'halten') { if (altAllein && Date.now() - altZeit < 500) zeigeTasten('stehen'); else endeTasten(); }
    altAllein = false;
  }
  window.addEventListener('keyup', tasteHoch, true);
  // Ausnahme: beim Durchspielen wird im Countdown gerade eine Zeit eingetippt
  function fokusAusVorschau() { if (!vorschauEingabe && !praes && !F && rahmen && document.activeElement === rahmen) { rahmen.blur(); window.focus(); fokusZurueck(); } }
  window.addEventListener('blur', () => {
    altRechts = false; if (modus) endeTasten();
    // Die Vorschau soll die Tasten nicht schlucken: Fokus zurück zum Text
    if (!praes) setTimeout(fokusAusVorschau, spielt ? 150 : 0);
  });
  document.addEventListener('mousedown', e => { if (modus && !e.target.closest('#tastenhilfe')) endeTasten(); }, true);

  /* ---------- Menüs und Klicks ---------- */
  const mnZu = () => $$('.mn.offen').forEach(m => m.classList.remove('offen'));
  function menue(wo, eintraege) {
    const m = $(wo), l = m.querySelector('.mn-liste');
    const mal = () => { l.innerHTML = eintraege.map((x, i) => { if (!x) return '<hr>'; const t = typeof x[2] === 'function' ? x[2]() : x[2]; return `<button type="button" role="menuitem" data-i="${i}"><span>${x[0]}${x[3] ? `<small>${x[3]}</small>` : ''}</span>${t ? `<kbd>${t}</kbd>` : ''}</button>`; }).join(''); };
    m.firstElementChild.onclick = () => { const auf = m.classList.contains('offen'); mnZu(); if (!auf) { mal(); m.classList.add('offen'); l.querySelector('button').focus(); } };
    l.onclick = e => { const b = e.target.closest('[data-i]'); if (b) { mnZu(); eintraege[+b.dataset.i][1](); } };
    m.onkeydown = e => {
      if (!m.classList.contains('offen')) return;
      const b = $$('button', l), i = b.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') b[(i + 1) % b.length].focus(); else if (e.key === 'ArrowUp') b[(i - 1 + b.length) % b.length].focus();
      else if (e.key === 'Escape') { mnZu(); m.firstElementChild.focus(); } else return;
      e.preventDefault(); e.stopPropagation();
    };
  }
  function verdrahte() {
    $('#rueck').innerHTML = ik('rueck'); $('#vor').innerHTML = ik('vor'); $('#schrittZ').innerHTML = ik('zurueck'); $('#schrittV').innerHTML = ik('weiter');
    baueLeiste(); $('#ansFolien').classList.add('an');
    menue('#mnDatei', [['Neu', neu], ['Öffnen …', () => $('#dateiWahl').click(), 'Strg+O', '.md oder .zip'], ['Ordner öffnen …', () => $('#ordnerWahl').click(), '', 'slides.md mit den Bildern aus assets'], null,
      ['Angaben zur Präsentation …', angaben], ['Beispiel laden', async () => { if (await darfErsetzen()) beispiel(); }]]);
    menue('#mnSpeichern', [['Markdown (.md)', () => speichere('md'), () => Object.keys(S.bilder).length ? '' : 'Strg+S', 'Nur der Text, für mkslides. Bilder sind nicht dabei.'], ['ZIP mit Bildern', () => speichere('zip'), () => Object.keys(S.bilder).length ? 'Strg+S' : '', 'slides.md und Ordner assets, passend für build_stunde.py.'], null,
      ['Webseite (.html)', () => speichere('html'), '', 'Für Kollegen: eine Datei, Doppelklick startet die Präsentation.'],
      ...(window.PraesentationPptx ? [['PowerPoint (.pptx)', () => speichere('pptx'), '', 'Zum Weiterbearbeiten in PowerPoint oder LibreOffice.']] : []),
      ['PDF über Drucken', () => speichere('pdf'), '', 'Zum Verschicken oder Ausdrucken, ohne Einblendungen.']]);
    document.addEventListener('mousedown', e => { if (!e.target.closest('.mn')) mnZu(); });
    $('#rueck').onclick = () => springe(-1); $('#vor').onclick = () => springe(1);
    $('#docName').oninput = e => { S.name = e.target.value; entwurfBald(); };
    $('#tastenBtn').onclick = () => modus ? endeTasten() : zeigeTasten('stehen');
    $('#ansFolien').onclick = () => ansichtWechsel('folien'); $('#ansMd').onclick = () => ansichtWechsel('md');
    $('#praesBtn').onclick = praesentiere; $('#neueFolie').onclick = neueFolie; $('#einfuegen').onclick = () => { S.aktiv = null; auswahl(); }; $('#leeren').onclick = leere;
    $('#schrittZ').onclick = () => schrittWeiter(-1); $('#schrittV').onclick = () => schrittWeiter(1);
    $('#leiste').addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });      // Cursor bleibt im Text
    $('#leiste').addEventListener('click', e => { const b = e.target.closest('[data-tun]'); if (b && !b.disabled) formatiere(b.dataset.tun); });
    $('#einblenden').onchange = e => einblenden(e.target.value);
    $('#folienliste').addEventListener('click', e => {
      const li = e.target.closest('li'), b = e.target.closest('[data-tun]'); if (!li) return;
      const i = +li.dataset.i;
      if (b) return b.dataset.tun === 'weg' ? folieWeg(i) : folieDoppelt(i);
      geheZu(i); const n = $('#folienliste li.an'); if (n && ansicht === 'folien') n.focus(); else if (cm) cm.focus();
    });
    $('#folienliste').addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'd') { e.preventDefault(); folieDoppelt(S.nr); $('#folienliste li.an').focus(); } });
    $('#reihenfolge').addEventListener('click', e => { const li = e.target.closest('li'), b = e.target.closest('[data-tun]'); if (!li) return; if (b) schrittNach(li.dataset.id, b.dataset.tun === 'auf' ? -1 : 1); else { S.aktiv = li.dataset.id; markiere(); li.focus(); } });
    const m = $('#mitte');
    m.addEventListener('input', e => eingabe(e.target));
    m.addEventListener('focusin', e => { verlasse(); const k = e.target.closest('.karte'); const id = k ? k.dataset.id : null; if (id && id !== S.aktiv) { S.aktiv = id; markiere(); } });
    m.addEventListener('focusout', e => { const f = e.target; if (f.dataset.teil === 'zeit') return zeitFertig(f); if (f.classList.contains('falsch')) { const x = finde(f.dataset.id); if (x) { f.value = x.el.daten[f.dataset.teil]; f.classList.remove('falsch'); } } });
    document.addEventListener('selectionchange', () => { if (!F && textFeld() && document.activeElement === textFeld()) zeichneLeiste(); });
    m.addEventListener('click', e => {
      const k = e.target.closest('.karte'), b = e.target.closest('[data-tun]'), s = e.target.closest('[data-seg] button');
      if (e.target.closest('#assetsWahl')) return $('#ordnerWahl').click();
      if (!k) return;
      const a = finde(k.dataset.id); if (!a) return;
      if (s) return aendere(() => { a.el.daten = Object.assign({}, a.el.daten, {sozialform: s.dataset.wert}); K.geaendert(a.el); }, false);
      if (!b) { if (e.target.closest('.kopf') === k.querySelector('.kopf')) k.focus(); return; }
      const t = b.dataset.tun;
      if (t === 'weg') loesche(a.el.id); else if (t === 'auf' || t === 'ab') verschiebe(a.el.id, t === 'auf' ? -1 : 1);
      else if (t === 'mischen') { aendere(() => { a.el.daten.seed = wuerfel(); K.geaendert(a.el); }, false); }
      else if (t === 'bildwahl') { bildZiel = {ersetze: a.el.id}; $('#bildWahl').value = ''; $('#bildWahl').click(); }
      else if (t === 'plus') { const l = a.el.kinder || a.el.spalten[+b.closest('.spalte').dataset.spalte].elemente; auswahl({liste: l, i: l.length, eltern: a.el}); }
    });
    $('#dateiWahl').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) dateienRein(f.map(x => ({name: x.name, file: x}))); };
    $('#ordnerWahl').onchange = e => { const f = [...e.target.files].map(x => ({name: x.webkitRelativePath || x.name, file: x})); e.target.value = ''; if (f.length) dateienRein(f); };
    $('#bildWahl').onchange = async e => {
      const f = e.target.files[0], z = bildZiel || {}; if (!f) return;
      if (!z.ersetze) return bilderRein([f], z.ort);
      const p = await legeAb(f, f.name); aendere(() => { const a = finde(z.ersetze); a.el.daten.quelle = './' + p; K.geaendert(a.el); return a.el.id; }); zeichneFehlend();
    };
    ziehen();
  }

  function beispiel() {
    const e = (typ, text, opts, mehr) => K.neuesElement(typ, Object.assign({text, opts}, mehr)), satz = K.neuerSatz({titel: 'Beispiel'});
    satz.folien = [
      K.neueFolie([e('titel', '# Lärm in der Schule\n## Beispiel mit allen Bausteinen')]),
      K.neueFolie([e('titel', '## Wie laut ist das?'), e('text', '| Geräusch | Lautstärke |\n|---|---|\n| Flüstern | 30 dB |\n| Gespräch | 60 dB |\n| Pausenhalle | **85 dB** |'), e('text', 'Ab 85 dB kann das Gehör Schaden nehmen.', {einblenden: {art: 'ganz'}})]),
      K.neueFolie([e('titel', '## Was macht es laut, was macht es leise?'), e('spalten', '', null, {spalten: [
        {elemente: [e('text', '### Laut\n\n- viele reden gleichzeitig\n- Stühle rücken\n- glatte Wände', {einblenden: {art: 'punkte'}})]},
        {elemente: [e('text', '### Leise\n\n- Handzeichen\n- Filzgleiter\n- Vorhänge', {einblenden: {art: 'punkte'}})]}]})]),
      K.neueFolie([e('auftrag', '', null, {daten: {sozialform: 'partner'}, kinder: [e('countdown', '', null, {daten: {zeit: '5'}}), e('text', '1. Messt an **zwei Orten** im Schulhaus die Lautstärke.\n2. Beschreibt den Unterschied mit den Wörtern aus dem Wortspeicher.'),
        e('wortspeicher', '', null, {daten: {begriffe: ['Dezibel', 'Schallquelle', 'dämpfen', 'reflektieren']}})]})]),
      K.neueFolie([e('titel', '## Ideen für die Pausenhalle'), e('gruppen', '', null, {daten: {gruppen: 3, namen: ['Boden', 'Wände', 'Regeln'], seed: 12}})])
    ];
    satz.folien[1].notizen = 'Zuerst schätzen lassen, dann die Tabelle zeigen.';
    lade(K.schreiben(satz), {}, 'slides', {beispiel: true});
  }

  (async function () {
    verdrahte();
    let e = null, b = null;
    try { e = await dbTun('readonly', s => s.get('satz')); b = e && await dbTun('readonly', s => s.get('bilder')); } catch (x) { entwurfGeht = false; }
    if (e && e.md && !e.beispiel) {
      lade(e.md, b || {}, e.name, {offen: !e.gespeichert}); bilderGesichert = S.bilder;
      if (e.nr) { geheZu(e.nr); verlaufNeu(); }
      stand('Letzter Entwurf geladen.');
    } else beispiel();
    window.addEventListener('resize', () => $$('#mitte textarea:not(#mdText)').forEach(wachse));
    window.PRAES_API = {S, K, feld: () => F};                                  // für Tests von außen
  })();
})();
