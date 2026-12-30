/* praesentation-kern.js – Präsentationen als Markdown für mkslides/reveal.js lesen, ändern, schreiben, anzeigen
 *
 * Praesentation.lesen(md)                → satz
 * Praesentation.schreiben(satz)          → Markdown. Unverändertes kommt byte-genau wieder heraus. Was sich geändert hat, merkt
 *                                          der Kern selbst (Vergleich mit dem Stand beim Lesen), auch nach dem Kopieren per JSON.
 * Praesentation.neuerSatz({titel, autor, datum})  → satz mit üblichem Vorspann und einer Titelfolie
 * Praesentation.neueFolie(elemente?)     → folie
 * Praesentation.neuesElement(typ, vorgaben?) → element
 * Praesentation.kopie(folieOderElement)  → Kopie mit neuen ids
 * Praesentation.geaendert(objekt)        → erneuert objekt.roh (für die Anzeige; schreiben() braucht den Aufruf nicht)
 * Praesentation.ausText(text)            → [folie], getrennt nur bei einer Zeile ---
 * Praesentation.element(satzOderFolie, id)  → {element, liste, stelle, folie, eltern} oder null
 * Praesentation.einblendungen(folie)     → [{elementId, art:'ganz'|'punkte'|'html', index, punkt?}], index = Schritt ab 0
 * Praesentation.reihenfolge(folie, ids)  → legt fest, in welcher Reihenfolge die Elemente erscheinen
 * Praesentation.html(satz, optionen)     → eigenständiges HTML-Dokument (braucht lib/reveal-paket.js), siehe unten
 * Praesentation.stil                     → CSS-Block für Arbeitsaufträge, schreiben() setzt ihn bei Bedarf in die Datei
 * Praesentation.EMOJI                    → {kuerzel: zeichen}, z. B. bust_in_silhouette (Auswahl, mkslides kennt mehr)
 *
 * satz    = { kopf: {titel, autor, datum, thema, breite, hoehe}, kopfRoh, stilRoh, folien: [folie] }
 * folie   = { id, trenner: '---' | '--' (untereinander), elemente: [element], notizen, attribute, roh }
 *           attribute = Inhalt von <!-- .slide: … -->, z. B. data-background="#fff"
 * element = { id, typ, text, opts, kinder?, spalten?, daten?, roh }
 *   titel, text   text = Markdown
 *   bild          daten {quelle, alt, hoehe (Pixel) oder null, stil (übriges CSS)}, opts.groesse wirkt nicht
 *   spalten       spalten [{breite (Anteil, z. B. 1 und 2 oder 40 und 60), elemente}], 2 oder 3
 *   auftrag       kinder, daten {sozialform: 'einzel'|'partner'|'gruppe'|'', titel: 'Arbeitsauftrag'}
 *   wortspeicher  daten {titel, begriffe: [text]}
 *   gruppen       daten {klasse, gruppen, namen?, seed} (Direktive GRUPPEN aus build_stunde.py)
 *   countdown     daten {zeit: '10' | '7:30' | '5,5', ton}; geschrieben wird 5,5 als 5:30
 *   html          text = Quelltext, bleibt unangetastet
 * opts    = { ausrichtung: ''|'links'|'mitte'|'rechts', groesse: Faktor (0.85 = 85 %) oder null,
 *             einblenden: null | {art: 'ganz'|'punkte', index?, effekt?} }
 *   'punkte' wirkt auf die Listenpunkte eines Textes, ohne Liste auf seine Absätze; bei anderen Typen wie 'ganz'.
 *   index: kleinere zuerst, gleiche gleichzeitig, ohne index zuletzt in Lesereihenfolge. effekt: fade-up, highlight-red …
 * Felder mit _ am Anfang gehören dem Kern (Zwischenräume, Stand beim Lesen).
 *
 * zeitLesen(text) prüft eine eingetippte Zeit: '5,5' -> '5:30', '10' -> '10', '7:30' -> '7:30', ungültig oder 0 -> null
 *
 * html(satz, {bilder: {pfad: dataURL}, folie, namen, bearbeiten, drucken})
 *   folie = Startfolie (Nummer in satz.folien ab 0), namen: false zeigt nie Schülernamen (auch nicht im PDF über ?print-pdf).
 *   drucken: true zeigt die Druckansicht: eine Seite je Folie, alles eingeblendet, ohne Schülernamen.
 *   Notizen kommen nie in die Ausgabe. Code wird nur mit Sprachangabe (python, sql, html, css, js, json) eingefärbt.
 *   bearbeiten: true zeigt alle Einblendungen sofort und meldet Klicks und die Lage der Elemente.
 *   Nachrichten hinein:  {art:'zeige', folie, schritt}            schritt 0 = noch nichts eingeblendet
 *                        {art:'satz', markdown | satz, bilder?, folie?}  tauscht den Inhalt; mit satz bleiben die ids gleich,
 *                                                                  ohne bilder gelten die bisherigen
 *                        {art:'weiter'}, {art:'zurueck'}           ein Schritt oder eine Folie
 *                        {art:'verwerfen'}                         Zeiteingabe im Countdown abbrechen
 *                        {art:'markiere', elementId}               Rahmen um ein Element (nur bearbeiten)
 *   Nachrichten heraus:  {art:'bereit'}, {art:'folie', folie, schritt, schritte}, {art:'notizen'} nach Taste S und
 *                        {art:'eingabe', an} beim Ändern der Countdown-Zeit (notizen nicht bei bearbeiten)
 *     Klassen vom Server (nur wenn namen gilt und die Seite sie schickt, der Rahmen selbst hat keinen Netzzugriff):
 *       hinein: {art:'klassen', stand:'da'|'abgemeldet'|'fehler', text?, klassen:[{id, name, anzahl, lehrer?}]}
 *               {art:'klasse', id, name, schueler:[{k, name}], merk?, wahl?, text?}  k = Kennung, name '' = nicht hinterlegt,
 *                 wahl oder ungefragt = gemerkte Klasse, gilt für alle Folien; text = Fehlermeldung statt schueler
 *       heraus: {art:'klasseHolen', id}, {art:'klasseWahl', id} ('' = Eingabe von Hand), {art:'klasseName', k, name},
 *               {art:'klasseStand', id, merk:{wurf, weg:[k]}} nach Auslosen und Abwesenden, kommt als merk zurück,
 *               {art:'klasseAnmelden'}, {art:'eingabe', an} auch beim Öffnen und Schließen des Fensters „Klasse“
 *       Ohne eigene Wahl lädt der Rahmen die eigene Klasse, die in GRUPPEN steht. Namen vom Server werden nicht gespeichert.
 *     nur bearbeiten:    {art:'wahl', folie, elementId, doppelt}, {art:'taste', taste, alt, strg, umschalt}
 *                        {art:'lage', folie, elemente: [{elementId, x, y, b, h}]} in Pixeln des Rahmens
 */
(function (global) {
'use strict';
function fabrik(global) {
  'use strict';
  let zaehler = 0;
  const neueId = function (art) { return art + (++zaehler) + Math.random().toString(36).slice(2, 5); };
  const STIL = '<style>\ndiv.arbeitsauftrag {\n    background-color: #ffe699 !important;\n    color: #504e45 !important;\n' +
    '    padding: 40px !important;\n    border-radius: 15px !important;\n    border: 3px solid #2b2a50 !important;\n' +
    '    margin: 30px 0 !important;\n}\ndiv.arbeitsauftrag h2 {\n    color: #2b2a50 !important;\n' +
    '    border-bottom: 2px solid #2b2a50 !important;\n    padding-bottom: 15px !important;\n}\n' +
    'div.arbeitsauftrag strong {\n    color: #4f4f4f !important;\n}\n</style>';
  const EMOJI = {
    bust_in_silhouette:"👤", busts_in_silhouette:"👥", couple:"👫", family:"👪", people_holding_hands:"🧑‍🤝‍🧑", speaking_head:"🗣️", pencil:"📝", pencil2:"✏️",
    memo:"📝", book:"📖", books:"📚", open_book:"📖", notebook:"📓", clipboard:"📋", page_facing_up:"📄", scissors:"✂️", straight_ruler:"📏",
    triangular_ruler:"📐", paperclip:"📎", pushpin:"📌", computer:"💻", desktop_computer:"🖥️", keyboard:"⌨️", mouse:"🐁", printer:"🖨️", phone:"☎️",
    iphone:"📱", bulb:"💡", light_bulb:"💡", question:"❓", grey_question:"❔", exclamation:"❗", warning:"⚠️", white_check_mark:"✅", heavy_check_mark:"✔️",
    x:"❌", negative_squared_cross_mark:"❎", star:"⭐", star2:"🌟", trophy:"🏆", medal_sports:"🏅", "1st_place_medal":"🥇", alarm_clock:"⏰", hourglass:"⌛",
    hourglass_flowing_sand:"⏳", stopwatch:"⏱️", timer_clock:"⏲️", clock1:"🕐", clock12:"🕛", bell:"🔔", mag:"🔍", mag_right:"🔎", eyes:"👀", eye:"👁️", ear:"👂",
    raising_hand:"🙋", raised_hand:"✋", hand:"✋", wave:"👋", point_right:"👉", point_left:"👈", point_up:"☝️", point_down:"👇", thumbsup:"👍", thumbsdown:"👎",
    "+1":"👍", "-1":"👎", clap:"👏", handshake:"🤝", muscle:"💪", pray:"🙏", thinking:"🤔", thinking_face:"🤔", smile:"😄", smiley:"😃", grin:"😁", joy:"😂",
    wink:"😉", slightly_smiling_face:"🙂", sunglasses:"😎", confused:"😕", cry:"😢", sob:"😭", rage:"😡", sleeping:"😴", partying_face:"🥳", nerd_face:"🤓",
    teacher:"🧑‍🏫", student:"🧑‍🎓", school:"🏫", school_satchel:"🎒", mortar_board:"🎓", house:"🏠", office:"🏢", factory:"🏭", bank:"🏦", moneybag:"💰",
    money_with_wings:"💸", euro:"💶", dollar:"💵", credit_card:"💳", chart_with_upwards_trend:"📈", chart_with_downwards_trend:"📉", bar_chart:"📊", chart:"💹",
    shopping_cart:"🛒", package:"📦", truck:"🚚", rocket:"🚀", car:"🚗", bike:"🚲", airplane:"✈️", earth_africa:"🌍", globe_with_meridians:"🌐", world_map:"🗺️",
    de:"🇩🇪", sun:"☀️", sunny:"☀️", cloud:"☁️", snowflake:"❄️", fire:"🔥", zap:"⚡", heart:"❤️", broken_heart:"💔", blue_heart:"💙", green_heart:"💚",
    yellow_heart:"💛", tada:"🎉", gift:"🎁", balloon:"🎈", art:"🎨", musical_note:"🎵", microphone:"🎤", headphones:"🎧", camera:"📷", video_camera:"📹",
    movie_camera:"🎥", film_projector:"📽️", tv:"📺", lock:"🔒", unlock:"🔓", key:"🔑", link:"🔗", email:"📧", envelope:"✉️", mailbox:"📫", calendar:"📅",
    date:"📅", file_folder:"📁", open_file_folder:"📂", floppy_disk:"💾", cd:"💿", battery:"🔋", electric_plug:"🔌", wrench:"🔧", hammer:"🔨", gear:"⚙️",
    hammer_and_wrench:"🛠️", dart:"🎯", game_die:"🎲", jigsaw:"🧩", checkered_flag:"🏁", triangular_flag_on_post:"🚩", recycle:"♻️", no_entry:"⛔",
    no_entry_sign:"🚫", stop_sign:"🛑", arrow_right:"➡️", arrow_left:"⬅️", arrow_up:"⬆️", arrow_down:"⬇️", arrows_counterclockwise:"🔄", repeat:"🔁",
    zero:"0️⃣", one:"1️⃣", two:"2️⃣", three:"3️⃣", four:"4️⃣", five:"5️⃣", six:"6️⃣", seven:"7️⃣", eight:"8️⃣", nine:"9️⃣", keycap_ten:"🔟", a:"🅰️",
    b:"🅱️", abc:"🔤", "1234":"🔢", red_circle:"🔴", orange_circle:"🟠", yellow_circle:"🟡", green_circle:"🟢", blue_circle:"🔵", white_circle:"⚪",
    black_circle:"⚫", information_source:"ℹ️", speech_balloon:"💬", thought_balloon:"💭", loudspeaker:"📢", mega:"📣", robot:"🤖", ghost:"👻", skull:"💀",
    bug:"🐛", coffee:"☕", pizza:"🍕", apple:"🍎", banana:"🍌", cake:"🍰", soccer:"⚽", basketball:"🏀", seedling:"🌱", evergreen_tree:"🌲", deciduous_tree:"🌳",
    dog:"🐕", cat:"🐈"
  };

  // ---------- Tags und Kommentare ----------
  const BLOCK = 'address|article|aside|blockquote|body|center|details|dialog|dd|div|dl|dt|fieldset|figcaption|figure|footer|form|' +
    'h[1-6]|header|hr|iframe|li|main|menu|nav|ol|p|pre|script|search|section|style|summary|table|tbody|td|textarea|tfoot|th|thead|tr|ul';
  const RE_BLOCK = new RegExp('^</?(?:' + BLOCK + ')(?=[\\s/>]|$)', 'i');
  const RE_ALLEIN = /^<(?:img|svg|video|audio|object|canvas|picture)(?=[\s/>])/i;   // nur als eigene Zeile ein Block
  const LEER = /^(?:area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
  const RE_TAG = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>/g;

  // Ende des Elements, das bei von beginnt (hinter dem schließenden Tag), oder -1
  function tagEnde(q, von) {
    RE_TAG.lastIndex = von;
    const offen = [];
    let m;
    while ((m = RE_TAG.exec(q))) {
      if (!offen.length && m.index !== von) return -1;
      if (!m[2]) { if (!offen.length) return RE_TAG.lastIndex; continue; }
      const name = m[2].toLowerCase();
      if (m[1]) {
        const i = offen.lastIndexOf(name);
        if (i < 0) { if (!offen.length) return -1; continue; }
        if (name === 'div' && i !== offen.length - 1 && offen.slice(i + 1).includes('div')) return -1;
        offen.length = i;                                   // nicht geschlossene <li>, <p> im Inneren enden mit
      } else if (!LEER.test(name) && !m[4]) {
        offen.push(name);
        if (/^(?:style|script|textarea|pre)$/.test(name)) {
          const e = q.slice(RE_TAG.lastIndex).search(new RegExp('</' + name + '\\s*>', 'i'));
          if (e < 0) return -1;
          RE_TAG.lastIndex += e;
        }
      }
      if (!offen.length) return RE_TAG.lastIndex;
    }
    return -1;
  }
  function tagLesen(roh) {
    const m = /^<([\w-]+)([\s\S]*?)(\/?)>$/.exec(roh);
    if (!m) return null;
    const attr = {};
    const re = /([^\s"'=\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+)))?/g;
    let a;
    while ((a = re.exec(m[2]))) attr[a[1].toLowerCase()] = a[2] !== undefined ? a[2] : a[3] !== undefined ? a[3] : a[4] || '';
    return { name: m[1].toLowerCase(), attr: attr, zu: !!m[3] };
  }
  function tagSchreiben(t) {
    return '<' + t.name + Object.keys(t.attr).map(function (n) {
      const w = t.attr[n];
      return ' ' + n + (w === '' && n !== 'alt' ? '' : '="' + w.replace(/"/g, '&amp;quot;') + '"');
    }).join('') + (t.zu ? ' /' : '') + '>';
  }
  function stilLesen(s) {
    const r = {};
    (s || '').split(';').forEach(function (t) {
      const i = t.indexOf(':');
      if (i > 0) r[t.slice(0, i).trim().toLowerCase()] = t.slice(i + 1).trim();
    });
    return r;
  }
  function stilSchreiben(r) {
    return Object.keys(r).map(function (k) { return k + ':' + r[k] + ';'; }).join(' ');
  }
  // Eine Eigenschaft im style-Text setzen oder (wert null) entfernen, der Rest bleibt zeichengenau
  function stilAendern(s, name, wert) {
    s = s || '';
    const re = new RegExp('(^|;)(\\s*)' + name + '\\s*:[^;]*(;|$)', 'i');
    if (re.test(s)) return s.replace(re, function (m, a, l, z) { return wert === null ? a : a + l + name + ':' + wert + z; }).trim();
    if (wert === null) return s;
    s = s.trim();
    return (s ? s.replace(/;?$/, '; ') : '') + name + ':' + wert + ';';
  }
  function zahl(x) { return String(Math.round(x * 1000) / 1000); }

  // ---------- opts ----------
  const AUSRICHTUNG = { links: 'left', mitte: 'center', rechts: 'right' };
  const RICHTUNG = { left: 'links', center: 'mitte', right: 'rechts' };
  function optsNormal(o) {
    o = o || {};
    let g = Number(o.groesse) || null;
    if (g && g >= 10) g = g / 100;                          // 85 ist als Prozent gemeint
    if (g === 1) g = null;
    const e = o.einblenden;
    const r = { ausrichtung: o.ausrichtung || '', groesse: g, einblenden: null };
    if (e) {
      r.einblenden = { art: e.art === 'punkte' ? 'punkte' : 'ganz' };
      if (e.index !== undefined && e.index !== null && e.index !== '') r.einblenden.index = Number(e.index);
      if (e.effekt) r.einblenden.effekt = e.effekt;
    }
    return r;
  }
  function optsLeer(o) { return !o.ausrichtung && !o.groesse && !o.einblenden; }

  // Liest Klasse, Stil und Reihenfolge aus Attributen. rest = true: Es steht noch etwas anderes darin.
  function optsAusAttr(attr) {
    const o = { ausrichtung: '', groesse: null, einblenden: null };
    let rest = false;
    Object.keys(attr).forEach(function (n) {
      if (n === 'class') {
        const k = attr[n].split(/\s+/).filter(Boolean);
        if (k.includes('fragment')) {
          o.einblenden = { art: 'ganz' };
          const effekt = k.find(function (x) { return /^(?:fade|grow|shrink|strike|highlight|semi|current|blur|custom)/.test(x); });
          if (effekt) o.einblenden.effekt = effekt;
          if (k.length > (effekt ? 2 : 1)) rest = true;
        } else if (k.length) rest = true;
      } else if (n === 'style') {
        const s = stilLesen(attr[n]);
        Object.keys(s).forEach(function (p) {
          const em = p === 'font-size' && /^([\d.]+)em$/.exec(s[p]);
          if (p === 'text-align' && RICHTUNG[s[p]]) o.ausrichtung = RICHTUNG[s[p]];
          else if (em) o.groesse = Number(em[1]);
          else rest = true;
        });
      } else if (n !== 'data-fragment-index') rest = true;
    });
    if (attr['data-fragment-index'] !== undefined) {
      if (o.einblenden && /^\d+$/.test(attr['data-fragment-index'])) o.einblenden.index = Number(attr['data-fragment-index']);
      else rest = true;
    }
    return { opts: o, rest: rest };
  }
  // Setzt opts in vorhandene Attribute ein, alles andere bleibt stehen
  function attrMitOpts(attr, o, alt) {
    const a = Object.assign({}, attr);
    const effektAlt = alt && alt.einblenden && alt.einblenden.effekt;
    const k = (a.class || '').split(/\s+/).filter(function (x) { return x && x !== 'fragment' && x !== effektAlt; });
    if (o.einblenden) { k.push('fragment'); if (o.einblenden.effekt) k.push(o.einblenden.effekt); }
    delete a.class;
    const r = {};
    if (k.length) r.class = k.join(' ');
    delete a['data-fragment-index'];
    if (o.einblenden && o.einblenden.index !== undefined) r['data-fragment-index'] = String(o.einblenden.index);
    let stil = a.style || '';
    if (o.ausrichtung) stil = stilAendern(stil, 'text-align', AUSRICHTUNG[o.ausrichtung]);
    else if (alt && alt.ausrichtung) stil = stilAendern(stil, 'text-align', null);
    if (o.groesse) stil = stilAendern(stil, 'font-size', zahl(o.groesse) + 'em');
    else if (alt && alt.groesse) stil = stilAendern(stil, 'font-size', null);
    delete a.style;
    Object.assign(r, a);
    if (stil) r.style = stil;
    return r;
  }
  function attrText(attr) { return tagSchreiben({ name: 'x', attr: attr }).slice(3, -1); }
  function huelle(innen, o, eng) {
    const auf = tagSchreiben({ name: 'div', attr: attrMitOpts({}, o) });
    return eng ? auf + '\n' + innen + '\n</div>' : auf + '\n\n' + innen + '\n\n</div>';
  }
  function elementKommentar(o) { return '<!-- .element: ' + attrText(attrMitOpts({}, o)) + ' -->'; }

  // ---------- Markdown in Blöcke teilen ----------
  function zeilen(q) {
    const r = [];
    let p = 0;
    while (p < q.length) {
      let e = q.indexOf('\n', p);
      e = e < 0 ? q.length : e + 1;
      r.push({ von: p, bis: e, t: q.slice(p, e).replace(/\r?\n$/, '') });
      p = e;
    }
    return r;
  }
  // Zeilen, die in einem ```-Block liegen. Ein nie geschlossener Block zählt nicht.
  function zaeune(z) {
    const drin = new Array(z.length).fill(0);               // 1 = im Block, 2 = letzte Zeile des Blocks
    for (let i = 0; i < z.length; i++) {
      const m = /^\s*(?:(?:[-*+]|\d+[.)])\s+)?(`{3,}|~{3,})(.*)$/.exec(z[i].t);
      if (!m || (m[1][0] === '`' && m[2].includes('`'))) continue;
      let e = -1;
      for (let j = i + 1; j < z.length; j++) {
        const s = z[j].t.trim();
        if (s.length >= m[1].length && s === m[1][0].repeat(s.length)) { e = j; break; }
      }
      if (e < 0) continue;
      for (let j = i; j <= e; j++) drin[j] = 1;
      drin[e] = 2;
      i = e;
    }
    return drin;
  }
  const RE_PUNKT = /^(\s*)([-*+]|\d{1,9}[.)])(\s+)(?=\S)/;
  const RE_KOPF = /^ {0,3}#{1,6}(?:\s|$)/;
  function bloecke(q) {
    const z = zeilen(q), zaun = zaeune(z), r = [];
    let i = 0;
    const leer = function (j) { return !z[j].t.trim(); };
    while (i < z.length) {
      if (leer(i)) { i++; continue; }
      const a = i, t = z[i].t;
      let art = 'absatz';
      if (zaun[i] && !RE_PUNKT.test(t)) { art = 'code'; while (zaun[i] !== 2) i++; i++; }
      else if (RE_KOPF.test(t)) { art = 'kopf'; i++; }
      else if (/^ {0,3}(?:(?:\* *){3,}|(?:- *){3,}|(?:_ *){3,})$/.test(t)) { art = 'linie'; i++; }
      else if (RE_PUNKT.test(t) && RE_PUNKT.exec(t)[1].length < 4) {
        art = 'liste';
        const nummer = /\d/.test(RE_PUNKT.exec(t)[2]);
        for (i++; i < z.length; i++) {
          if (zaun[i]) continue;
          if (leer(i)) {
            let j = i;
            while (j < z.length && leer(j)) j++;
            if (j === z.length) break;
            const p = RE_PUNKT.exec(z[j].t);
            if (/^\s{2,}/.test(z[j].t) || (p && /\d/.test(p[2]) === nummer)) { i = j; continue; }
            break;
          }
          if (/^(?:#{1,6}\s|>|<!--)/.test(z[i].t) || RE_BLOCK.test(z[i].t)) break;
        }
      } else {
        if (/^ {0,3}>/.test(t)) art = 'zitat';
        else if (i + 1 < z.length && t.includes('|') && /^[\s|:-]*-[\s|:-]*$/.test(z[i + 1].t) && z[i + 1].t.includes('|')) art = 'tabelle';
        for (i++; i < z.length && !leer(i); i++) {
          const s = z[i].t;
          if (zaun[i] || RE_KOPF.test(s) || /^ {0,3}<!--/.test(s)) break;
          if (art === 'absatz' && (/^ {0,3}>/.test(s) || /^ {0,3}(?:[-*+]|1[.)])\s+\S/.test(s))) break;
        }
      }
      const letzte = z[i - 1];
      r.push({ art: art, von: z[a].von, bis: letzte.von + letzte.t.replace(/\s+$/, '').length });
    }
    return r;
  }

  // ---------- Listenpunkte einblenden ----------
  // Der Kommentar muss vor dem ersten fetten Wort, Link usw. stehen, sonst blendet reveal nur dieses ein statt des Punktes.
  const RE_INLINE = /\*\*?(?=\S)|(?:^|[^\w])__?(?=\S)|`|!?\[|<[a-zA-Z\/]|~~|https?:\/\/|www\./;
  const RE_KOMM = /(?:&#8203;|\u200b)?<!--\s*\.element:?\s*([\s\S]*?)\s*-->/g;
  function listenpunkte(liste) {                            // Zeilennummern der obersten Punkte
    const z = zeilen(liste), zaun = zaeune(z), r = [];
    const tiefe = RE_PUNKT.exec(z[0].t)[1].length;
    z.forEach(function (x, i) {
      const m = RE_PUNKT.exec(x.t);
      if (m && m[1].length <= tiefe + 1 && !(zaun[i] && i && zaun[i - 1] === 1)) r.push(i);
    });
    return { z: z, punkte: r };
  }
  function kommentarEntfernen(zeile) {
    return zeile.replace(RE_KOMM, function (m, inhalt) {
      return /\bfragment\b/.test(inhalt) ? '\u0000' : m;
    }).replace(/\s*\u0000\s*$/, '').replace(/\u0000/g, '');
  }
  function punkteSetzen(text, ein) {
    const bl = bloecke(text), listen = bl.some(function (b) { return b.art === 'liste'; });
    let nr = 0, r = '', p = 0;
    const kommentar = function () {
      const e = { art: 'ganz' };
      if (ein.effekt) e.effekt = ein.effekt;
      if (ein.index !== undefined) e.index = ein.index + nr;
      nr++;
      return elementKommentar({ einblenden: e });
    };
    bl.forEach(function (b) {
      r += text.slice(p, b.von);
      let t = text.slice(b.von, b.bis);
      if (b.art === 'liste') {
        const l = listenpunkte(t);
        const einfach = !l.z.some(function (x, i) { return !x.t.trim() && !l.punkte.includes(i + 1) && l.z[i + 1] && l.z[i + 1].t.trim(); });
        t = l.z.filter(function (x) { return !einfach || x.t.trim(); }).map(function (x) {
          const ende = t.slice(x.von + x.t.length, x.bis);
          if (!l.punkte.includes(l.z.indexOf(x))) return x.t + ende;
          const roh = kommentarEntfernen(x.t), kopf = RE_PUNKT.exec(roh)[0], rest = roh.slice(kopf.length);
          const m = RE_INLINE.exec(rest);
          const i = m ? m.index + (/^[^\w*`!\[<~]_/.test(m[0]) ? 1 : 0) : -1;
          if (i < 0) return roh.replace(/\s+$/, '') + ' ' + kommentar() + ende;
          return kopf + (rest.slice(0, i).trim() ? rest.slice(0, i) : '&#8203;') + kommentar() + rest.slice(i) + ende;
        }).join('');
      } else if (!listen && b.art !== 'linie') {
        t += (b.art === 'absatz' || b.art === 'kopf' ? '\n' : '\n\n') + kommentar();
      }
      r += t;
      p = b.bis;
    });
    return r + text.slice(p);
  }
  function mehrere(t) {                                     // sonst ist „punkte“ dasselbe wie „ganz“
    const bl = bloecke(t);
    return bl.length > 1 || (bl.length === 1 && bl[0].art === 'liste');
  }
  // Umkehrung: Haben alle Listenpunkte denselben Kommentar? → {text, ein} oder null
  function punkteLesen(text) {
    if (!/\.element/.test(text)) return null;
    let ein = null, nr = 0, gut = true, r = '', p = 0;
    bloecke(text).forEach(function (b) {
      r += text.slice(p, b.von);
      p = b.bis;
      let t = text.slice(b.von, b.bis);
      if (b.art === 'liste') {
        const l = listenpunkte(t);
        t = l.z.map(function (x, i) {
          const ende = t.slice(x.von + x.t.length, x.bis);
          if (!l.punkte.includes(i)) { if (/\.element/.test(x.t)) gut = false; return x.t + ende; }
          const ks = Array.from(x.t.matchAll(RE_KOMM));
          if (ks.length !== 1) { gut = false; return x.t + ende; }
          const g = optsAusAttr(tagLesen('<x ' + ks[0][1] + '>') ? tagLesen('<x ' + ks[0][1] + '>').attr : { x: '' });
          const e = g.opts.einblenden;
          if (g.rest || !e || g.opts.ausrichtung || g.opts.groesse) { gut = false; return x.t + ende; }
          if (!ein) { ein = { art: 'punkte' }; if (e.index !== undefined) ein.index = e.index; if (e.effekt) ein.effekt = e.effekt; }
          if ((e.effekt || '') !== (ein.effekt || '') || (e.index === undefined) !== (ein.index === undefined) ||
              (e.index !== undefined && e.index !== ein.index + nr)) gut = false;
          nr++;
          return kommentarEntfernen(x.t) + ende;
        }).join('');
      } else if (/\.element/.test(t)) gut = false;
      r += t;
    });
    return gut && ein ? { text: r + text.slice(p), ein: ein } : null;
  }

  // ---------- Elemente ----------
  function abdruck(e) {
    return JSON.stringify([e.typ, e.typ === 'auftrag' || e.typ === 'spalten' ? '' : e.text || '', optsNormal(e.opts), e.daten || null]);
  }
  function machen(typ, roh, mehr) {
    const e = Object.assign({ id: neueId('e'), typ: typ, text: '', opts: optsNormal(null) }, mehr);
    e.roh = roh;
    e._alt = abdruck(e);
    return e;
  }
  function entschluesseln(s) {                              // Text aus einem HTML-Stück, siehe verschluesseln
    const einmal = function (t) {
      return t.replace(/&(lt|gt|quot|amp|nbsp|#39);/g, function (_, n) { return { lt: '<', gt: '>', quot: '"', amp: '&', nbsp: '\u00a0', '#39': "'" }[n]; });
    };
    return einmal(einmal(s));
  }
  function verschluesseln(s) {                              // doppelt, weil mkslides den Text erst durch eine <textarea> schickt
    return String(s).replace(/&(?=[a-zA-Z#])/g, '&amp;amp;').replace(/</g, '&amp;lt;').replace(/>/g, '&amp;gt;');
  }

  const RE_BILD = /^ {0,3}!\[((?:\\.|[^\]\\])*)\]\(\s*(?:<([^>]+)>|([^\s()]+(?:\([^\s()]*\)[^\s()]*)*))\s*\)[ \t]*(?:<!--\s*\.element:\s*style="height:\s*([\d.]+)px;?"\s*-->)?\s*$/;
  function bildLesen(roh) {
    let m = RE_BILD.exec(roh);
    if (m) {
      return machen('bild', roh, { daten: { quelle: m[2] || m[3], alt: m[1].replace(/\\(.)/g, '$1'), hoehe: m[4] ? Number(m[4]) : null } });
    }
    m = /^<img\b/i.test(roh) && tagLesen(roh);
    if (!m || !m.attr.src) return null;
    const a = Object.assign({}, m.attr), s = stilLesen(a.style), d = { quelle: entschluesseln(a.src), alt: entschluesseln(a.alt || ''), hoehe: null };
    const px = /^([\d.]+)px$/.exec(s.height || '');
    if (px) { d.hoehe = Number(px[1]); delete s.height; }
    if (Object.keys(s).length) d.stil = stilSchreiben(s);
    ['src', 'alt', 'style'].forEach(function (n) { delete a[n]; });
    const o = optsAusAttr(a);
    if (o.rest) return null;
    return machen('bild', roh, { daten: d, opts: optsNormal(o.opts), _tag: true });
  }
  function bildSchreiben(e) {
    const d = e.daten || {}, o = optsNormal(Object.assign({}, e.opts, { groesse: null }));     // Bildgröße steht in hoehe
    if (!d.quelle) return '';
    if (!d.hoehe && !d.stil && !e._tag) {
      const pfad = /[\s()<>]/.test(d.quelle) ? '<' + d.quelle + '>' : d.quelle;
      const md = '![' + String(d.alt || '').replace(/([\]\[\\])/g, '\\$1').replace(/\s*\n\s*/g, ' ') + '](' + pfad + ')';
      return optsLeer(o) ? md : md + '\n' + elementKommentar(o);
    }
    const attr = attrMitOpts({}, { einblenden: o.einblenden });
    const s = (d.hoehe ? 'height:' + zahl(d.hoehe) + 'px;' : '') + (d.stil ? (d.hoehe ? ' ' : '') + d.stil : '');
    const tag = tagSchreiben({ name: 'img', zu: true, attr: Object.assign({ src: d.quelle, alt: String(d.alt || '').replace(/\s*\n\s*/g, ' ') }, attr, s ? { style: s } : {}) });
    return o.ausrichtung ? huelle(tag, { ausrichtung: o.ausrichtung }, true) : tag;
  }

  const KASTEN = '<div style="border: 3px dashed #2b2a50; border-radius: 15px; padding: 20px 30px; margin: 20px 0; background-color: #ffffff;">';
  const BEGRIFF = '<span style="border: 2px solid #2b2a50; border-radius: 10px; padding: 8px 20px; background-color: #f2f2f2; color: #2b2a50;">';
  function wortspeicherLesen(roh) {
    const m = /^(<div\b[^>]*dashed[^>]*>)\s*<p\b[^>]*>([^<]*)<\/p>\s*<div style="[^"]*flex-wrap[^"]*">\s*((?:<span\b[^>]*>[^<]*<\/span>\s*)*)<\/div>\s*<\/div>$/.exec(roh);
    if (!m) return null;
    return machen('wortspeicher', roh, {
      _auf: m[1], opts: optsNormal(optsAusAttr(tagLesen(m[1]).attr).opts),
      daten: { titel: entschluesseln(m[2]), begriffe: Array.from(m[3].matchAll(/<span\b[^>]*>([^<]*)<\/span>/g)).map(function (b) { return entschluesseln(b[1]); }) }
    });
  }
  function wortspeicherSchreiben(e) {
    const d = e.daten || {};
    return offenerTag(e, KASTEN) + '\n<p style="margin: 0 0 15px 0; font-weight: bold; color: #2b2a50;">' + verschluesseln(d.titel === undefined ? 'Wortspeicher' : d.titel) +
      '</p>\n<div style="display: flex; flex-wrap: wrap; gap: 15px 20px; justify-content: center;">\n' +
      (d.begriffe || []).filter(function (b) { return String(b).trim(); }).map(function (b) { return BEGRIFF + verschluesseln(String(b).trim()) + '</span>\n'; }).join('') + '</div>\n</div>';
  }

  const RE_GRUPPEN = /<!--\s*GRUPPEN:\s*(\{[\s\S]*?\})\s*-->/g;
  const RE_COUNTDOWN = /<!--\s*COUNTDOWN:\s*([\s\S]*?)\s*-->/g;
  const RE_ZEIT = /^(\d+)(?::([0-5]\d)|[.,](\d{1,9}))?$/;
  function sekunden(zeit) {
    const m = RE_ZEIT.exec(String(zeit === undefined ? '' : zeit).trim());
    if (!m) return 0;
    const t = Math.pow(10, (m[3] || '').length);             // Dezimalteil: 5,5 = 5:30, halbe Sekunden aufrunden
    return Number(m[1]) * 60 + Number(m[2] || 0) + (m[3] ? Math.floor((Number(m[3]) * 120 + t) / (2 * t)) : 0);
  }
  function zeitLesen(text) {                                // Dezimalzahlen als m:ss, das versteht auch das ältere Build-Skript
    const t = String(text === undefined || text === null ? '' : text).trim(), s = sekunden(t);
    return !s ? null : /[.,]/.test(t) ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : t;
  }
  function countdownLesen(inhalt) {
    let d = { zeit: inhalt.trim(), ton: true };
    if (/^\{/.test(d.zeit)) {
      try { const j = JSON.parse(d.zeit); d = { zeit: String(j.zeit), ton: j.ton !== false }; } catch (f) { return null; }
    }
    return sekunden(d.zeit) ? d : null;
  }
  function jsonText(w) {                                    // Leerzeichen wie in den Vorlagen
    if (Array.isArray(w)) return '[' + w.map(jsonText).join(', ') + ']';
    if (w && typeof w === 'object') return '{' + Object.keys(w).filter(function (k) { return w[k] !== undefined; }).map(function (k) { return JSON.stringify(k) + ': ' + jsonText(w[k]); }).join(', ') + '}';
    return JSON.stringify(w).replace(/-->/g, '→');
  }
  function kommentarLesen(roh) {
    let m = new RegExp('^' + RE_GRUPPEN.source + '$').exec(roh);
    if (m) {
      try {
        const d = JSON.parse(m[1]);
        return machen('gruppen', roh, { daten: d });
      } catch (f) { return machen('html', roh, { text: roh }); }
    }
    m = new RegExp('^' + RE_COUNTDOWN.source + '$').exec(roh);
    const d = m && countdownLesen(m[1]);
    return d ? machen('countdown', roh, { daten: d }) : machen('html', roh, { text: roh });
  }

  // ---------- Quelltext in Elemente zerlegen ----------
  // Ergebnis: { glieder, ende, letztes }. Aneinandergehängt ergeben _vor + roh aller Glieder + ende wieder q.
  function zerlegen(q, w) {                                 // w: {ebene: 'folie'|'auftrag'|'spalte', html: im HTML-Block}
    const z = zeilen(q), zaun = zaeune(z), glieder = [];
    let html = !!w.html, i = 0, p = 0;
    const dazu = function (g, von, bis) {
      const v = glieder[glieder.length - 1];
      g._vor = q.slice(p, von);
      g._vg = v ? v.id : '';
      if (html) g._html = true;
      glieder.push(g);
      p = bis;
      while (i < z.length && z[i].bis <= p) i++;
      if (i < z.length && z[i].von < p && !q.slice(p, z[i].bis).trim()) i++;       // Rest der Zeile ist leer
    };
    const echte = function () { return glieder.filter(function (g) { return !g._neben && g.typ !== 'countdown'; }); };
    const einfuegen = function (von, bis) {                 // reines Markdown
      const bl = bloecke(q.slice(von, bis));
      let k = 0, gruppe = null;
      const schluss = function () {
        if (!gruppe) return;
        const a = von + gruppe.von, b = von + gruppe.bis, roh = q.slice(a, b);
        gruppe = null;
        const pk = punkteLesen(roh), v = glieder[glieder.length - 1];
        if (!pk && v && v._offen && v.typ === 'text') {      // gehört zum Text davor, nur ein Kommentar steht dazwischen
          v.text = v.roh = v.roh + q.slice(p, a) + roh; v._alt = abdruck(v); p = b;
          return;
        }
        dazu(pk ? machen('text', roh, { text: pk.text, opts: optsNormal({ einblenden: pk.ein }), _frei: true }) : machen('text', roh, { text: roh }), a, b);
      };
      if (w.ebene !== 'spalte' && !echte().length && bl.length && bl[0].art === 'kopf') {
        k = 1;
        while (k < bl.length && k < 2 && bl[k].art === 'kopf' && !/\n[ \t]*\r?\n/.test(q.slice(von + bl[k - 1].bis, von + bl[k].von))) k++;
        let e = bl[k - 1].bis, roh = q.slice(von, von + e), o = null;
        const m = k === 1 && /^(.*?)[ \t]*<!--\s*\.element:\s*([\s\S]*?)\s*-->$/.exec(roh);
        if (m && !RE_INLINE.test(m[1])) o = optsAusAttr(tagLesen('<x ' + m[2] + '>').attr);
        dazu(o && !o.rest ? machen('titel', roh, { text: m[1], opts: optsNormal(o.opts) }) : machen('titel', roh, { text: roh }), von, von + e);
      }
      for (; k < bl.length; k++) {
        const b = bl[k], bild = b.art === 'absatz' && bildLesen(q.slice(von + b.von, von + b.bis));
        if (bild) { schluss(); dazu(bild, von + b.von, von + b.bis); }
        else if (gruppe) gruppe.bis = b.bis;
        else gruppe = { von: b.von, bis: b.bis };
      }
      schluss();
    };
    while (i < z.length) {
      const t = z[i].t, s = t.trimStart(), von = Math.max(p, z[i].von + (t.length - s.length));
      if (!s) { if (i || !w.html) html = false; i++; continue; }     // der Rest der Zeile nach <div> ist keine Leerzeile
      if (/^<!--/.test(s)) {
        let e = q.indexOf('-->', von);
        if (e < 0) { dazu(machen('html', q.slice(von).trimEnd(), { text: q.slice(von).trimEnd() }), von, q.trimEnd().length); break; }
        e += 3;
        const zeilenende = q.indexOf('\n', e) < 0 ? q.length : q.indexOf('\n', e), rest = q.slice(e, zeilenende);
        if (rest.trim()) {
          const b = von + q.slice(von, zeilenende).trimEnd().length;
          dazu(machen('html', q.slice(von, b), { text: q.slice(von, b) }), von, b);
          continue;
        }
        const roh = q.slice(von, e), v = glieder[glieder.length - 1];
        let m = /^<!--\s*\.slide:\s*([\s\S]*?)\s*-->$/.exec(roh);
        if (m && w.ebene === 'folie' && !glieder.some(function (g) { return g._neben; })) {
          dazu({ id: neueId('a'), _neben: 'attribute', text: m[1], roh: roh, _alt: m[1] }, von, e);
          continue;
        }
        m = /^<!--\s*\.element:?\s*([\s\S]*?)\s*-->$/.exec(roh);
        if (m && v && /^(?:text|titel|bild)$/.test(v.typ) && !v._tag && !v._html && (v._frei || optsLeer(optsNormal(v.opts)))) {
          const tag = tagLesen('<x ' + m[1] + '>'), o = tag ? optsAusAttr(tag.attr) : { rest: true }, luecke = q.slice(p, von);
          const bl = v.typ === 'bild' ? [{ art: 'absatz', von: 0, bis: v.roh.length }] : bloecke(v.roh), l = bl[bl.length - 1];
          const stil = !o.rest && (o.opts.ausrichtung || o.opts.groesse);
          if (!o.rest && !(l.art === 'liste' && !/\n[ \t]*\r?\n/.test(luecke)) && !(v.typ === 'titel' && bl.length > 1) && !(v._frei && (l.art === 'liste' || bl.length < 2)) &&
              !(stil && l.art !== 'absatz' && l.art !== 'kopf') && !/\.element/.test(v.roh.slice(l.von))) {
            let ziel = v;
            if (v.typ === 'text' && bl.length > 1) {         // nur der letzte Absatz ist gemeint
              const n = bl[bl.length - 2].bis;
              ziel = machen('text', v.roh.slice(l.von), { text: v.roh.slice(l.von), _vor: v.roh.slice(n, l.von), _vg: v.id });
              v.text = v.roh = v.roh.slice(0, n); delete v._offen;
              if (v._frei) v.text = punkteLesen(v.roh).text;
              v._alt = abdruck(v);
              glieder.push(ziel);
            }
            ziel.roh += luecke + roh;
            ziel.opts = optsNormal(o.opts);
            ziel._alt = abdruck(ziel);
            p = e; while (i < z.length && z[i].von < p) i++;
            continue;
          }
          if (v.typ !== 'bild' && !v._frei) {               // bleibt wörtlich im Text stehen
            v.text = v.roh = v.roh + luecke + roh; v._alt = abdruck(v); v._offen = v.typ === 'text';
            p = e; while (i < z.length && z[i].von < p) i++;
            continue;
          }
        }
        dazu(kommentarLesen(roh), von, e);
        continue;
      }
      const allein = RE_ALLEIN.test(s);
      if ((t.length - s.length < 4 || html) && (RE_BLOCK.test(s) || allein)) {
        let e = tagEnde(q, von);
        const bisZeile = function (x) { const n = q.indexOf('\n', x); return n < 0 ? q.length : n; };
        let mehr = false;
        while (e > 0 && q.slice(e, bisZeile(e)).trim()) {
          mehr = true;
          const n = e + /^\s*/.exec(q.slice(e))[0].length, f = q[n] === '<' ? tagEnde(q, n) : -1;
          e = f > 0 ? f : von + q.slice(von, bisZeile(e)).trimEnd().length;
          if (f < 0) break;
        }
        if (!(allein && !html && (e < 0 || mehr))) {
          if (e < 0) e = q.trimEnd().length;
          const roh = q.slice(von, e), nr = i;
          dazu((!mehr && blockLesen(roh, w, !echte().length)) || machen('html', roh, { text: roh }), von, e);
          html = true;
          if (i === nr) i++;
          continue;
        }
      }
      // Fließtext: im HTML-Block bis zur Leerzeile, sonst bis zum nächsten HTML-Block
      const a = i;
      let liste = false, leer = false;
      for (; i < z.length; i++) {
        const x = z[i].t, y = x.trimStart();
        if (!y) { if (html) break; leer = true; continue; }
        if (zaun[i] && !html) { while (zaun[i] !== 2) i++; leer = false; continue; }
        if (i > a) {
          const einzug = x.length - y.length;
          if ((einzug === 0 || (einzug < 4 && !liste) || html) && (/^<!--/.test(y) || RE_BLOCK.test(y))) break;
          if (!html && leer && RE_ALLEIN.test(y) && einzug === 0) {
            const e = tagEnde(q, z[i].von);
            if (e > 0 && !q.slice(e, q.indexOf('\n', e) < 0 ? q.length : q.indexOf('\n', e)).trim()) break;
          }
          if (leer && einzug === 0) liste = false;
        }
        if (RE_PUNKT.test(x)) liste = true;
        leer = false;
      }
      const start = Math.max(p, html ? von : z[a].von), b = start + q.slice(start, z[i - 1].bis).trimEnd().length;
      if (html) dazu(machen('html', q.slice(start, b), { text: q.slice(start, b) }), start, b);
      else einfuegen(start, b);
      while (i > 0 && i <= z.length && z[i - 1].von >= p && !z[i - 1].t.trim()) i--;   // Leerzeilen beenden den HTML-Block
    }
    glieder.forEach(function (g) { delete g._offen; delete g._frei; });
    return { glieder: glieder, ende: q.slice(p), letztes: glieder.length ? glieder[glieder.length - 1].id : '' };
  }

  function blockLesen(roh, w, erstes) {
    if (/^<img\b/i.test(roh)) return bildLesen(roh);
    const m = /^(<div\b(?:"[^"]*"|'[^']*'|[^'">])*>)([\s\S]*)(<\/div>)$/i.exec(roh);
    if (!m) return null;
    const t = tagLesen(m[1]), klassen = (t.attr.class || '').split(/\s+/), stil = stilLesen(t.attr.style);
    if (klassen.includes('arbeitsauftrag')) return auftragLesen(roh, m, t);
    const ws = wortspeicherLesen(roh);
    if (ws) return ws;
    if ((stil.display === 'flex' && !stil['flex-wrap'] && !/column/.test(stil['flex-direction'] || '')) || klassen.includes('zweispaltig') || klassen.includes('nebeneinander')) {
      const sp = spaltenLesen(roh, m, t);
      if (sp) return sp;
    }
    // Hülle, die dieser Kern selbst schreibt
    const o = optsAusAttr(t.attr);
    if (o.rest || optsLeer(o.opts)) return null;
    let innen = m[2];
    if (o.opts.ausrichtung === 'links' || o.opts.ausrichtung === 'rechts') innen = innen.replace(RE_TABELLE_RAND, '');
    const g = zerlegen(innen, { ebene: erstes && w.ebene === 'folie' ? 'folie' : 'spalte', html: true });
    if (!g.glieder.length || g.glieder.some(function (x) { return x._neben; })) return null;
    const markdown = g.glieder.every(function (x) { return (x.typ === 'text' || x.typ === 'titel' || (x.typ === 'bild' && !x._tag)) && !x._html; });
    const einzeln = g.glieder.length === 1 && g.glieder[0];
    if (einzeln && !(markdown && einzeln.typ !== 'bild')) {
      if (!optsLeer(optsNormal(einzeln.opts)) || /^(?:auftrag|spalten)$/.test(einzeln.typ)) {
        if (einzeln.typ !== 'bild' || o.opts.einblenden) return null;
      }
      return machen(einzeln.typ, roh, { text: einzeln.text, daten: einzeln.daten, _tag: einzeln._tag, _auf: einzeln._auf,
        opts: optsNormal(Object.assign({}, o.opts, { einblenden: o.opts.einblenden || optsNormal(einzeln.opts).einblenden })) });
    }
    if (!markdown) return null;
    const mitOpts = g.glieder.filter(function (x) { return !optsLeer(optsNormal(x.opts)); });
    if (mitOpts.length) {
      const e = mitOpts[0].opts, text = g.glieder.map(function (x, i) { return (i ? x._vor : '') + x.text; }).join('');
      let ein = e.einblenden;
      if (o.opts.einblenden || !g.glieder.every(function (x) { return x.typ === 'text' && !x.opts.ausrichtung && !x.opts.groesse && x.opts.einblenden; })) return null;
      if (!einzeln) {                                       // Absätze nacheinander, siehe punkteSetzen
        ein = Object.assign({}, ein, { art: 'punkte' });
        if (punkteSetzen(text, ein) !== innen.trim()) return null;
      }
      return machen('text', roh, { text: text, opts: optsNormal(Object.assign({}, o.opts, { einblenden: ein })) });
    }
    return machen(einzeln && einzeln.typ === 'titel' ? 'titel' : 'text', roh, { text: innen.replace(/^(?:[ \t]*\r?\n)+/, '').trimEnd(), opts: optsNormal(o.opts) });
  }
  const RE_TABELLE_RAND = /\n\n<!-- \.element: style="margin-(?:left|right):0;?" -->/g;

  const RE_AUFTRAG = /^##[ \t]+(.*?)[ \t]*(:bust_in_silhouette:|👤|(?::busts_in_silhouette:|👥)(?:[ \t]*(?::busts_in_silhouette:|👥))?)?[ \t]*$/;
  function auftragLesen(roh, m, t) {
    const g = zerlegen(m[2], { ebene: 'auftrag', html: true });
    const e = { kinder: g.glieder, _auf: m[1], _zu: m[3], _ende: g.ende, _letztes: g.letztes, daten: { sozialform: '', titel: '' } };
    const k = g.glieder.findIndex(function (x) { return x.typ !== 'countdown'; });
    const x = g.glieder[k], a = x && x.typ === 'titel' && optsLeer(optsNormal(x.opts)) && RE_AUFTRAG.exec(x.text);
    if (a && a[1]) {
      const eine = a[2] === ':bust_in_silhouette:' || a[2] === '👤';
      e.daten = { sozialform: !a[2] ? '' : eine ? 'einzel' : a[2].match(/:busts|👥/g).length === 2 || /GRUPPEN:|\bGruppen?\b/.test(m[2]) ? 'gruppe' : 'partner', titel: a[1] };
      e._kopf = { id: x.id, _neben: 'kopf', roh: x.roh, _vor: x._vor, _vg: x._vg, _alt: JSON.stringify([e.daten.sozialform, e.daten.titel]) };
      g.glieder.splice(k, 1);
    }
    e.opts = optsNormal(optsAusAttr(Object.assign({}, t.attr, { class: (t.attr.class || '').replace(/\barbeitsauftrag\b/, '') })).opts);
    return machen('auftrag', roh, e);
  }

  function spaltenLesen(roh, m, t) {
    const innen = m[2], spalten = [];
    let p = 0;
    for (;;) {
      const n = p + /^\s*/.exec(innen.slice(p))[0].length;
      if (n >= innen.length) break;
      if (!/^<(?:div|img)\b/i.test(innen.slice(n, n + 5))) return null;
      const e = tagEnde(innen, n);
      if (e < 0) return null;
      const s = innen.slice(n, e), sp = { elemente: [], _vor: innen.slice(p, n) };
      const d = /^(<div\b(?:"[^"]*"|'[^']*'|[^'">])*>)([\s\S]*)(<\/div>)$/i.exec(s);
      if (d) {
        const g = zerlegen(d[2], { ebene: 'spalte', html: true });
        const f = /^([\d.]+)(?:\s|$)/.exec(stilLesen(tagLesen(d[1]).attr.style).flex || '');
        Object.assign(sp, { breite: f ? Number(f[1]) : undefined, elemente: g.glieder, _auf: d[1], _zu: d[3], _ende: g.ende, _letztes: g.letztes });
      } else {
        const b = bildLesen(s);
        if (!b) return null;
        b._vor = ''; b._vg = ''; b._html = true;
        Object.assign(sp, { elemente: [b], _auf: '', _zu: '', _ende: '', _letztes: b.id });
      }
      sp._altBreite = sp.breite === undefined ? null : sp.breite;
      spalten.push(sp);
      p = e;
    }
    if (spalten.length < 2 || spalten.length > 3) return null;
    return machen('spalten', roh, { spalten: spalten, _auf: m[1], _zu: innen.slice(p) + m[3], opts: optsNormal(optsAusAttr(t.attr).opts) });
  }

  // ---------- Elemente schreiben ----------
  function ohneTrenner(t) {                                 // --- im Inhalt darf keine neue Folie beginnen
    return t.replace(/(^|\n)(---?)(?=\r?\n|$)/g, '$1$2 ');
  }
  // Ein Codeblock ohne Ende würde beim nächsten Öffnen alle folgenden Folien schlucken
  function zaunSchliessen(t) {
    const z = zeilen(t), zaun = zaeune(z);
    for (let i = 0; i < z.length; i++) {
      const m = !zaun[i] && /^(\s*)(?:([-*+]|\d+[.)])\s+)?(`{3,}|~{3,})([^`]*)$/.exec(z[i].t);
      if (m) return t + '\n' + m[1] + (m[2] ? '  ' : '') + m[3];
    }
    return t;
  }
  function textSchreiben(e) {
    let t = String(e.text || '').replace(/\r\n?/g, '\n').replace(/^(?:[ \t]*\n)+/, '').trimEnd();
    if (!t) return '';
    t = ohneTrenner(zaunSchliessen(t));
    const o = optsNormal(e.opts);
    if (o.einblenden && o.einblenden.art === 'punkte' && e.typ === 'text' && mehrere(t)) { t = punkteSetzen(t, o.einblenden); o.einblenden = null; }
    if (optsLeer(o)) return t;
    const bl = bloecke(t), art = bl.length === 1 ? bl[0].art : '', nurEin = !o.ausrichtung && !o.groesse;
    if (!/\.element/.test(t)) {
      if (art === 'absatz' || (art === 'kopf' && !o.groesse)) return t + '\n' + elementKommentar(o);
      if (art && nurEin && art !== 'linie') return t + '\n\n' + elementKommentar(o);
    }
    if (o.ausrichtung === 'links' || o.ausrichtung === 'rechts') {          // Tabellen folgen text-align nicht
      const k = '\n\n<!-- .element: style="margin-' + AUSRICHTUNG[o.ausrichtung] + ':0;" -->';
      bl.slice().reverse().forEach(function (b) { if (b.art === 'tabelle') t = t.slice(0, b.bis) + k + t.slice(b.bis); });
    }
    return huelle(t, o);
  }
  function offenerTag(e, standard) {                        // vorhandenen Tag behalten, nur Geändertes einsetzen
    const alt = e._alt ? JSON.parse(e._alt)[2] : optsNormal(null), neu = optsNormal(e.opts), auf = e._auf || standard;
    if (JSON.stringify(alt) === JSON.stringify(neu)) return auf;
    return tagSchreiben({ name: 'div', attr: attrMitOpts(tagLesen(auf).attr, neu, alt) });
  }
  function spaltenSchreiben(e, k) {
    const nurBild = function (s) { return s.elemente.length === 1 && s.elemente[0].typ === 'bild'; };
    let auf = offenerTag(e, '<div style="display:flex; gap:60px; align-items:' + (e.spalten.some(nurBild) ? 'center' : 'flex-start') + ';">');
    const t = tagLesen(auf), stil = stilLesen(t.attr.style), anders = e.spalten.some(function (s) { return (s.breite || null) !== (s._altBreite || null); });
    const raster = stil.display !== 'flex' && /zweispaltig/.test(t.attr.class || '');
    if (raster && (anders || e.spalten.some(function (s) { return s._auf === undefined; }))) {
      t.attr.style = stilAendern(t.attr.style, 'grid-template-columns', e.spalten.map(function (s) { return zahl(s.breite || 1) + 'fr'; }).join(' '));
      auf = tagSchreiben(t);
    }
    return auf + e.spalten.map(function (s) {
      const vor = s._vor === undefined ? '\n' : s._vor;
      if (s._auf === '' && nurBild(s) && !s.breite && !optsNormal(s.elemente[0].opts).ausrichtung) return vor + (k.marken ? marke(s.elemente[0]) : '') + elementSchreiben(s.elemente[0], k) + (k.marken ? '<!--pe:-->' : '');
      let a = s._auf;
      if (!a) a = raster ? '<div>' : '<div style="flex:' + zahl(s.breite || 1) + '; min-width:0;">';
      else if (!raster && (s.breite || null) !== (s._altBreite || null)) {
        const tag = tagLesen(a);
        tag.attr.style = stilAendern(tag.attr.style, 'flex', zahl(s.breite || 1));
        a = tagSchreiben(tag);
      }
      return vor + a + listeSchreiben(s.elemente, s._auf ? s : {}, { marken: k.marken }, '\n\n', '\n\n') + (s._zu || '</div>');
    }).join('') + (e._zu || '\n</div>');
  }
  function auftragSchreiben(e, k) {
    const d = e.daten || {}, sozial = d.sozialform || '', titel = d.titel === undefined ? 'Arbeitsauftrag' : d.titel;
    const liste = e.kinder.slice();
    if (titel) {
      const alt = e._kopf, gleich = alt && alt._alt === JSON.stringify([sozial, titel]);
      const kopf = Object.assign({ id: 'kopf' + e.id, _neben: 'kopf' }, alt, { _von: e.id,
        roh: gleich ? alt.roh : '## ' + titel + ({ einzel: ' :bust_in_silhouette:', partner: ' :busts_in_silhouette:', gruppe: ' :busts_in_silhouette: :busts_in_silhouette:' }[sozial] || '') });
      let n = alt && alt._vg ? liste.findIndex(function (x) { return x.id === alt._vg; }) + 1 : 0;
      if (!n) while (n < liste.length && liste[n].typ === 'countdown' && !(alt && liste[n]._vg === alt.id)) n++;
      liste.splice(n, 0, kopf);
    }
    const auf = offenerTag(e, '<div class="arbeitsauftrag">');
    return auf + listeSchreiben(liste, e._auf ? e : {}, { marken: k.marken }, liste.length && liste[0].typ === 'countdown' ? '\n' : '\n\n', '\n\n') + (e._zu || '</div>');
  }
  function elementSchreiben(e, k) {
    if (e._neben) return e.roh;
    if (e.typ === 'auftrag') return auftragSchreiben(e, k);
    if (e.typ === 'spalten') return spaltenSchreiben(e, k);
    if (e.roh !== undefined && e._alt === abdruck(e)) return e.roh;
    if (e.typ === 'titel' || e.typ === 'text') return textSchreiben(e);
    if (e.typ === 'bild') return bildSchreiben(e);
    if (e.typ === 'wortspeicher') return wortspeicherSchreiben(e);
    const o = optsNormal(e.opts), d = e.daten || {};
    let t = ohneTrenner(String(e.text || '').trimEnd());
    if (e.typ === 'gruppen') t = '<!-- GRUPPEN: ' + jsonText(d) + ' -->';
    const zeit = zeitLesen(d.zeit) || d.zeit;
    if (e.typ === 'countdown') t = '<!-- COUNTDOWN: ' + (d.ton === false ? jsonText({ zeit: String(zeit), ton: false }) : zeit) + ' -->';
    return !t || optsLeer(o) ? t : huelle(t, o, e.typ === 'html');
  }
  // Marken für den Rahmen beim Bearbeiten: <!--pe:id typ-->, bei der Überschrift eines Auftrags dessen id und typ kopf
  function marke(e) { return '<!--pe:' + (e._neben ? e._von + ' kopf' : e.id + ' ' + e.typ) + '-->'; }
  function neu(e) { return e._neben ? false : e.typ === 'auftrag' || e.typ === 'spalten' ? !e._auf : e.roh === undefined || e._alt !== abdruck(e); }

  // Glieder hintereinander; der alte Zwischenraum gilt nur, wenn noch dasselbe Glied davor steht
  function listeSchreiben(liste, alt, k, anfang, ende) {
    const leerzeile = function (s) { return /\n[ \t]*\r?\n/.test(s); };
    let r = '', davor = null, davorNeu = false;
    liste.forEach(function (e) {
      const t = elementSchreiben(e, k);
      if (!t && !(k.marken && !e._neben)) return;
      let vor = e._vg !== undefined && e._vg === (davor ? davor.id : '') && (davor || alt._letztes !== undefined) ? e._vor : davor ? '\n\n' : anfang;
      if ((davorNeu || (neu(e) && !(e._html && t[0] === '<') && (davor || e.typ !== 'countdown'))) && (davor || alt._letztes !== undefined) && !leerzeile(vor) && !(!davor && k.folie)) vor = '\n\n';
      if (!t) return;
      r += vor + (k.marken && e._neben !== 'attribute' ? marke(e) + (e._html && t[0] === '<' ? '' : '\n\n') : '') + t;
      davor = e; davorNeu = neu(e);
    });
    let schluss = alt._letztes !== undefined && alt._letztes === (davor ? davor.id : '') ? alt._ende : ende;
    if (davorNeu && !k.folie && !leerzeile(schluss)) schluss = '\n\n';
    return r + schluss;
  }

  // ---------- Folien ----------
  const RE_NOTIZ = /^s*notes?:/gmi;                          // so steht es in reveal: am Zeilenanfang
  function folieLesen(q, trenner, trennerRoh) {
    const f = { id: neueId('f'), trenner: trenner, elemente: [], notizen: '', attribute: '', roh: q };
    if (trennerRoh) f._trennerRoh = trennerRoh;
    let inhalt = q;
    const n = Array.from(q.matchAll(RE_NOTIZ));
    if (n.length === 1) {
      const a = q.slice(0, n[0].index).trimEnd().length, b = q.trimEnd().length;
      f.notizen = q.slice(n[0].index + n[0][0].length).trim();
      f._notiz = { vor: q.slice(a, n[0].index), roh: q.slice(n[0].index, b), nach: q.slice(b), alt: f.notizen };
      inhalt = q.slice(0, a);
    }
    let g = zerlegen(inhalt, { ebene: 'folie' });
    const a = g.glieder.findIndex(function (x) { return x._neben; });
    if (a >= 0) { f._attr = g.glieder.splice(a, 1)[0]; f.attribute = f._attr.text; }
    Object.assign(f, { elemente: g.glieder, _ende: g.ende, _letztes: g.letztes });
    if (folieSchreiben(f, {}) !== q) {                      // Sicherung: lieber ein HTML-Element als ein verändertes Zeichen
      const innen = inhalt.trim(), von = inhalt.indexOf(innen);
      delete f._attr; f.attribute = '';
      const e = machen('html', innen, { text: innen });
      e._vor = inhalt.slice(0, von); e._vg = '';
      Object.assign(f, { elemente: innen ? [e] : [], _ende: innen ? inhalt.slice(von + innen.length) : inhalt, _letztes: innen ? e.id : '' });
    }
    return f;
  }
  function folieSchreiben(f, k) {                           // k: {marken, ohneNotizen}
    const liste = f.elemente.slice();
    if (f.attribute) {
      const a = f._attr, gleich = a && a._alt === f.attribute;
      const g = Object.assign({ id: 'attr' + f.id, _neben: 'attribute' }, a, { roh: gleich ? a.roh : '<!-- .slide: ' + f.attribute.trim() + ' -->' });
      liste.splice(a && a._vg ? liste.findIndex(function (x) { return x.id === a._vg; }) + 1 : 0, 0, g);
    }
    const innen = listeSchreiben(liste, f, { marken: k.marken, folie: true }, '\n', '\n');
    const n = f._notiz;
    if (k.ohneNotizen) return innen;
    if (n && n.alt === (f.notizen || '')) return innen + n.vor + n.roh + n.nach;
    if (!f.notizen) return n ? innen + n.nach : innen;
    return innen.trimEnd() + '\n\nNote:\n' + ohneTrenner(f.notizen.trim()) + (n ? n.nach : '\n');
  }

  // Trenner wie in reveal: eine Zeile nur aus ---. In Codeblöcken zählt sie nicht.
  function folienLesen(q, senkrecht) {
    const z = zeilen(q), zaun = zaeune(z), r = [];
    let von = 0, trenner = '---', roh = '', frei = false;
    z.forEach(function (x, i) {
      const treffer = frei && !zaun[i] && (x.t === '---' || (senkrecht && x.t === '--')) && x.bis > x.von + x.t.length;
      if (treffer) {
        const vor = q[x.von - 2] === '\r' ? 2 : 1;
        r.push(folieLesen(q.slice(von, x.von - vor), trenner, roh));
        roh = q.slice(x.von - vor, x.bis); trenner = x.t; von = x.bis;
      }
      frei = !treffer;
    });
    r.push(folieLesen(q.slice(von), trenner, roh));
    return r;
  }

  // ---------- Vorspann ----------
  function kopfZeile(z, bereich, name) {                    // Zeilennummer von name: in bereich, sonst -1
    let hier = !bereich;
    for (let i = 0; i < z.length; i++) {
      if (/^\S/.test(z[i])) hier = bereich ? new RegExp('^' + bereich + ':').test(z[i]) : true;
      if (hier && new RegExp(bereich ? '^\\s+' + name + ':' : '^' + name + ':').test(z[i])) return i;
    }
    return -1;
  }
  function yamlWert(s) {
    s = s.replace(/^[^:]*:\s*/, '').trim();
    const m = /^"((?:\\.|[^"\\])*)"/.exec(s) || /^'((?:''|[^'])*)'/.exec(s);
    if (m) {
      if (s[0] === "'") return m[1].replace(/''/g, "'");
      try { return JSON.parse('"' + m[1] + '"'); } catch (f) { return m[1]; }
    }
    return s.replace(/\s+#.*$/, '').replace(/^#.*$/, '');
  }
  const KOPF = { titel: ['slides', 'title'], autor: ['', 'author'], datum: ['', 'date'], thema: ['slides', 'theme'], breite: ['revealjs', 'width'], hoehe: ['revealjs', 'height'] };
  function kopfLesen(roh) {
    const z = roh.split(/\r?\n/), k = {};
    Object.keys(KOPF).forEach(function (n) {
      const i = kopfZeile(z, KOPF[n][0], KOPF[n][1]), w = i < 0 ? '' : yamlWert(z[i]);
      k[n] = n === 'breite' || n === 'hoehe' ? Number(w) || null : w;
    });
    return k;
  }
  function kopfSetzen(roh, bereich, name, wert) {
    const z = roh.split('\n');
    const i = kopfZeile(z, bereich, name), text = name + ': ' + wert;
    if (i >= 0) z[i] = /^\s*/.exec(z[i])[0] + text + (z[i].endsWith('\r') ? '\r' : '');
    else if (!bereich) z.splice(1, 0, text);
    else {
      const b = z.findIndex(function (x) { return new RegExp('^' + bereich + ':').test(x); });
      if (b >= 0) z.splice(b + 1, 0, '    ' + text);
      else z.splice(z.findIndex(function (x, j) { return j > 0 && /^---\s*$/.test(x); }), 0, bereich + ':', '    ' + text);
    }
    return z.join('\n');
  }
  function kopfSchreiben(satz) {
    const k = satz.kopf || {};
    let roh = satz.kopfRoh || '';
    const senkrecht = satz.folien.some(function (f, i) { return i && f.trenner === '--'; });
    const gefuellt = Object.keys(KOPF).some(function (n) { return k[n]; });
    if (!roh && !gefuellt && !senkrecht) return '';
    if (!roh) {
      roh = '---\n' + (k.autor ? 'author: ' + JSON.stringify(k.autor) + '\n' : '') + 'date: ' + JSON.stringify(k.datum || new Date().getFullYear() + '--') +
        '\nslides:\n    title: ' + JSON.stringify(k.titel || 'Präsentation') + '\n    theme: ' + JSON.stringify(k.thema || 'solarized') +
        '\nrevealjs:\n    height: ' + (k.hoehe || 1080) + '\n    width: ' + (k.breite || 1920) + '\n    transition:\n---\n';
    } else {
      const alt = kopfLesen(roh);
      Object.keys(KOPF).forEach(function (n) {
        const w = k[n] === undefined || k[n] === null ? '' : k[n];
        if (String(w) === String(alt[n] === null ? '' : alt[n])) return;
        roh = kopfSetzen(roh, KOPF[n][0], KOPF[n][1], typeof alt[n] === 'number' || n === 'breite' || n === 'hoehe' ? String(w) : JSON.stringify(String(w)));
      });
    }
    if (senkrecht && !/^\s+separator_vertical:/m.test(roh)) roh = kopfSetzen(roh, 'slides', 'separator_vertical', "'\\r?\\n--\\r?\\n'");
    return roh;
  }

  function hatAuftrag(liste) {
    return liste.some(function (e) {
      return e.typ === 'auftrag' || (e.typ === 'spalten' && e.spalten.some(function (s) { return hatAuftrag(s.elemente); }));
    });
  }
  const RE_STIL = /^(?:\s*<style\b[^>]*>[\s\S]*?<\/style>[ \t]*(?:\r?\n|$))+/;
  function stilText(satz) {
    const roh = satz.stilRoh || '', da = /\.arbeitsauftrag/.test(roh);
    if (da || satz._ohneStil || !satz.folien.some(function (f) { return hatAuftrag(f.elemente); })) return roh;
    return roh + '\n' + STIL + '\n';
  }

  function lesen(md) {
    md = String(md === undefined || md === null ? '' : md);
    let kopfRoh = '', rest = md;
    const m = /^\uFEFF?---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/.exec(md);
    if (m && (/^[\w-]+:/m.test(m[1] || '') || !(m[1] || '').trim())) { kopfRoh = m[0]; rest = md.slice(m[0].length); }
    const s = RE_STIL.exec(rest), stilRoh = s ? s[0] : '';
    rest = rest.slice(stilRoh.length);
    const satz = { kopf: kopfLesen(kopfRoh), kopfRoh: kopfRoh, stilRoh: stilRoh, folien: folienLesen(rest, /^\s+separator_vertical:.*--/m.test(kopfRoh)) };
    satz._ohneStil = !/\.arbeitsauftrag/.test(stilRoh) && satz.folien.some(function (f) { return hatAuftrag(f.elemente); });
    satz.folien[0]._erste = true;
    satz.folien[satz.folien.length - 1]._letzte = true;
    return satz;
  }
  function schreiben(satz) {
    let r = kopfSchreiben(satz) + stilText(satz);
    satz.folien.forEach(function (f, i) {
      let t = folieSchreiben(f, {});
      if (i) {
        const alt = f._trennerRoh && f._trennerRoh.trim() === f.trenner;
        r += alt ? f._trennerRoh : '\n' + (f.trenner === '--' ? '--' : '---') + '\n';
        if (f._erste && !/^\r?\n/.test(t)) t = '\n' + t;
      } else if (!r) { if (!f._erste) t = t.replace(/^\s*\n/, ''); }
      else if (!f._erste && !/^\r?\n/.test(t)) t = '\n' + t;
      if (i < satz.folien.length - 1 && f._letzte && !/\n$/.test(t)) t += '\n';
      r += t;
    });
    return r;
  }

  // ---------- Neues, Kopien, Suche ----------
  function neuesElement(typ, vorgaben) {
    const v = vorgaben || {}, e = { id: neueId('e'), typ: typ, text: '', opts: optsNormal(v.opts) };
    if (typ === 'bild') e.daten = { quelle: '', alt: '', hoehe: null };
    if (typ === 'auftrag') { e.daten = { sozialform: 'einzel', titel: 'Arbeitsauftrag' }; e.kinder = v.kinder || [neuesElement('text')]; }
    if (typ === 'spalten') e.spalten = v.spalten || [{ elemente: [neuesElement('text')] }, { elemente: [neuesElement('text')] }];
    if (typ === 'wortspeicher') e.daten = { titel: 'Wortspeicher', begriffe: [] };
    if (typ === 'gruppen') e.daten = { klasse: 'KLASSE_ANPASSEN', gruppen: 4, seed: 1 + Math.floor(Math.random() * 9999) };
    if (typ === 'countdown') e.daten = { zeit: '10', ton: true };
    if (v.text !== undefined) e.text = v.text;
    if (v.daten) e.daten = Object.assign(e.daten || {}, v.daten);
    return e;
  }
  function neueFolie(elemente) {
    return { id: neueId('f'), trenner: '---', elemente: elemente || [], notizen: '', attribute: '' };
  }
  function neuerSatz(v) {
    v = v || {};
    return { kopf: { titel: v.titel || '', autor: v.autor || '', datum: v.datum || new Date().getFullYear() + '--', thema: 'solarized', breite: 1920, hoehe: 1080 },
      kopfRoh: '', stilRoh: '', folien: [neueFolie([neuesElement('titel', { text: '# ' + (v.titel || '') })])] };
  }
  function kopie(o) {
    const k = JSON.parse(JSON.stringify(o)), neu = {};
    const alle = function (x, tun) {
      if (!x || typeof x !== 'object') return;
      if (Array.isArray(x)) { x.forEach(function (y) { alle(y, tun); }); return; }
      tun(x);
      ['elemente', 'kinder', 'spalten', '_kopf', '_attr'].forEach(function (n) { alle(x[n], tun); });
    };
    alle(k, function (x) { if (x.id) { neu[x.id] = neueId(x.id[0]); x.id = neu[x.id]; } });
    alle(k, function (x) { ['_vg', '_letztes'].forEach(function (n) { if (x[n]) x[n] = neu[x[n]] || x[n]; }); });
    delete k._erste; delete k._letzte;
    return k;
  }
  function suchen(wo, id) {
    const inListe = function (liste, folie, eltern) {
      for (let i = 0; i < liste.length; i++) {
        const e = liste[i];
        if (e.id === id) return { element: e, liste: liste, stelle: i, folie: folie, eltern: eltern };
        const innen = e.kinder ? [e.kinder] : e.spalten ? e.spalten.map(function (s) { return s.elemente; }) : [];
        for (const l of innen) { const t = inListe(l, folie, e); if (t) return t; }
      }
      return null;
    };
    for (const f of wo.folien || [wo]) { const t = inListe(f.elemente, f, null); if (t) return t; }
    return null;
  }
  function geaendert(o) {
    if (o.elemente && o.trenner) o.roh = folieSchreiben(o, {});
    else if (o.typ) {
      const t = elementSchreiben(o, {});
      if (o.typ === 'auftrag' || o.typ === 'spalten') o.roh = t;
      else if (neu(o)) { o.roh = t; o._alt = abdruck(o); }
    }
    return o;
  }
  function ausText(text) {
    return folienLesen(String(text).replace(/\r\n?/g, '\n').trim(), false).map(function (f) {
      delete f._trennerRoh; delete f._ende; delete f._letztes;       // Abstände wie bei neuen Folien
      return f;
    });
  }

  // ---------- Einblendungen ----------
  function einblendungenRoh(folie) {                        // in Lesereihenfolge, index noch wie angegeben
    const r = [];
    const ausHtml = function (id, q) {
      const re = /<!--\s*\.element:?([\s\S]*?)-->|<!--[\s\S]*?-->|<[a-zA-Z][\w-]*((?:"[^"]*"|'[^']*'|[^'">])*)>/g;
      let m, n = 0;
      while ((m = re.exec(q))) {
        const a = m[1] || m[2];
        if (!a || !/class\s*=\s*["'][^"']*\bfragment\b/.test(a)) continue;
        const i = /data-fragment-index\s*=\s*["']?(\d+)/.exec(a);
        r.push({ elementId: id, art: 'html', index: i ? Number(i[1]) : null, punkt: n++ });
      }
    };
    const liste = function (l) {
      l.forEach(function (e) {
        const ein = optsNormal(e.opts).einblenden, start = ein && ein.index !== undefined ? ein.index : null;
        if (ein && ein.art === 'punkte' && e.typ === 'text' && mehrere(e.text || '')) {
          const n = (punkteSetzen(String(e.text || '').trim(), { art: 'punkte' }).match(/<!-- \.element: class="fragment" -->/g) || []).length;
          for (let i = 0; i < n; i++) r.push({ elementId: e.id, art: 'punkte', index: start === null ? null : start + i, punkt: i });
        } else {
          if (ein) r.push({ elementId: e.id, art: 'ganz', index: start });
          if (/^(?:text|titel|html)$/.test(e.typ)) ausHtml(e.id, e.text || '');
        }
        if (e.kinder) liste(e.kinder);
        if (e.spalten) e.spalten.forEach(function (s) { liste(s.elemente); });
      });
    };
    liste(folie.elemente);
    return r;
  }
  function einblendungen(folie) {
    const alle = einblendungenRoh(folie), stufen = {}, gruppen = [];
    alle.forEach(function (x) { if (x.index !== null) (stufen[x.index] = stufen[x.index] || []).push(x); });
    Object.keys(stufen).map(Number).sort(function (a, b) { return a - b; }).forEach(function (n) { gruppen.push(stufen[n]); });
    alle.forEach(function (x) { if (x.index === null) gruppen.push([x]); });
    return gruppen.reduce(function (r, g, i) { return r.concat(g.map(function (x) { return Object.assign({}, x, { index: i }); })); }, []);
  }
  function reihenfolge(folie, ids) {
    const alle = einblendungenRoh(folie), anzahl = {}, lese = [];
    alle.forEach(function (x) { if (!anzahl[x.elementId]) lese.push(x.elementId); anzahl[x.elementId] = (anzahl[x.elementId] || 0) + 1; });
    const folge = ids.filter(function (id) { return anzahl[id]; }).concat(lese.filter(function (id) { return !ids.includes(id); }));
    const einfach = folge.join() === lese.join() && !alle.some(function (x) { return x.art === 'html' && x.index !== null; });
    let n = 1;
    folge.forEach(function (id) {
      const e = suchen(folie, id).element, ein = e.opts && e.opts.einblenden;
      if (ein) { if (einfach) delete ein.index; else ein.index = n; }
      n += anzahl[id];
    });
    return einblendungen(folie);
  }

  // ---------- Ausgabe als HTML ----------
  const emoji = function (t) { return t.replace(/:([\w\-&.()!#*+,\/]+):/g, function (m, n) { return Object.prototype.hasOwnProperty.call(EMOJI, n) ? EMOJI[n] : m; }); };
  function attrSicher(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  // Direktiven wie in build_stunde.py ersetzen, aber nicht in Codeblöcken
  function direktiven(md) {
    const z = zeilen(md), zaun = zaeune(z);
    const drin = function (stelle) { return z.some(function (x, i) { return zaun[i] && x.von <= stelle && stelle < x.bis; }); };
    md = md.replace(/<!--\s*(?:GRUPPEN|COUNTDOWN):/g, function (m, stelle) { return drin(stelle) ? m.replace('<!--', '<!\u0001--') : m; });
    md = md.replace(RE_GRUPPEN, function (_, j) {
      try { return '<div class="gruppen" data-spec="' + attrSicher(encodeURIComponent(JSON.stringify(JSON.parse(j)))) + '"></div>'; }
      catch (f) { return '<p><strong>Gruppen: Die Angaben sind unvollständig.</strong></p>'; }
    }).replace(RE_COUNTDOWN, function (_, j) {
      const d = countdownLesen(j);
      return d ? countdownHtml(sekunden(d.zeit), d.ton) : '<p><strong>Countdown: Zeit bitte als 10, 7:30 oder 5,5 angeben.</strong></p>';
    });
    return md.replace(/<!\u0001--/g, '<!--');
  }
  function countdownHtml(sek, ton) {
    const start = Math.floor(sek / 60) + ':' + String(sek % 60).padStart(2, '0');
    return CD_CSS + '<div class="countdown" data-s="' + sek + '" data-start="' + start + '" data-ton="' + (ton ? 1 : 0) + '">' +
      '<input class="cd-zeit" value="' + start + '" readonly tabindex="-1" autocomplete="off" title="Klick, um die Zeit zu ändern" ' +
      'style="width:' + Math.max(4, start.length) + 'ch" onfocus="' + CD_FOKUS + '" onclick="' + CD_KLICK + '" onkeydown="' + CD_TASTE + '" onblur="' + CD_ENDE + '">' +
      '<button type="button" class="cd-start" onmousedown="event.preventDefault()" title="Start/Pause" aria-label="Start oder Pause" onclick="' + CD_START + '"></button>' +
      '<button type="button" class="cd-reset" onmousedown="event.preventDefault()" title="Zurücksetzen" onclick="' + CD_RESET + '">↺</button></div>';
  }
  // Countdown: wörtlich aus build_stunde.py, damit Vorschau und fertige Folien gleich aussehen
  const CD_CSS = "<style>div.arbeitsauftrag{position:relative}.countdown{position:absolute;top:24px;right:30px;z-index:10;display:flex;align-items:center;gap:8px;backgr" +
    "ound:#fff8e1;border:3px solid #2b2a50;border-radius:14px;padding:6px 12px;font-family:monospace;font-size:64px;font-weight:bold;line-height:1.2;color:" +
    "#2b2a50;box-shadow:0 3px 8px rgba(0,0,0,.25)}.countdown .cd-zeit{box-sizing:content-box;width:4ch;height:1.2em;margin:0;padding:0 4px;border:0;border-" +
    "radius:8px;background:none;color:inherit;font:inherit;text-align:center;cursor:pointer;outline:none}.countdown .cd-zeit:hover{background:rgba(43,42,80" +
    ",.1)}.countdown.eingabe .cd-zeit{background:#fff;color:#2b2a50;cursor:text;box-shadow:0 0 0 3px #268bd2}.countdown button{display:flex;align-items:cen" +
    "ter;justify-content:center;width:54px;height:54px;margin:0;padding:0;border:0;border-radius:10px;background:rgba(43,42,80,.12);color:inherit;font:bold" +
    " 38px/1 sans-serif;cursor:pointer}.countdown button:hover{background:rgba(43,42,80,.25)}" +
    ".countdown button{order:-1}@media (hover:hover){.countdown:not(:hover):not(:focus-within) button{position:absolute;opacity:0;pointer-events:none}}" +
    ".countdown .cd-start::before{content:'';width:26px;height:30px" +
    ";background:currentColor;clip-path:polygon(0 0,100% 50%,0 100%)}.countdown.laeuft .cd-start::before{clip-path:polygon(0 0,35% 0,35% 100%,0 100%,0 0,65" +
    "% 0,100% 0,100% 100%,65% 100%,65% 0)}.countdown.pausiert .cd-zeit{opacity:.6}.countdown.eingabe .cd-zeit{opacity:1}.countdown.knapp{color:#c0392b;bord" +
    "er-color:#c0392b}.countdown.abgelaufen{color:#fff;background:#c0392b;border-color:#c0392b;animation:cd-blink 1s step-start infinite}.countdown.abgelau" +
    "fen.eingabe{animation:none}@media print{.countdown button{display:none}}@keyframes cd-blink{50%{opacity:.35}}</style>";
  // Knopf Start/Pause
  const CD_START = "event.stopPropagation();this.blur();var e=this.parentNode,d=e.querySelector('.cd-zeit');d.blur();if(e.t){clearInterval(e.t);e.t=0;e.r=Math.max(1,e.z-Date.now()" +
    ");e.classList.remove('laeuft');e.classList.add('pausiert');return}if(!(e.r>0)){e.r=e.dataset.s*1000;e.classList.remove('knapp','abgelaufen')}if(e.data" +
    "set.ton=='1'){if(!e.ac){try{e.ac=new(window.AudioContext||window.webkitAudioContext)()}catch(x){}}if(e.ac){e.ac.resume()}}e.z=Date.now()+e.r;e.classLi" +
    "st.remove('pausiert');e.classList.add('laeuft');var f=function(){var r=Math.max(0,Math.ceil((e.z-Date.now())/1000));d.value=Math.floor(r/60)+String.fr" +
    "omCharCode(58)+String(r%60).padStart(2,'0');if(r>60){}else{e.classList.add('knapp')}if(r==0){clearInterval(e.t);e.t=0;e.r=0;e.classList.remove('laeuft" +
    "','knapp');e.classList.add('abgelaufen');d.value='Zeit um!';if(e.ac){var c=e.ac;[0,0.45,0.9].forEach(function(o){var s=c.createOscillator(),g=c.create" +
    "Gain();s.frequency.value=880;s.connect(g);g.connect(c.destination);var t=c.currentTime+o;g.gain.setValueAtTime(0.4,t);g.gain.exponentialRampToValueAtT" +
    "ime(0.001,t+0.4);s.start(t);s.stop(t+0.4)})}}d.style.width=Math.max(4,d.value.length)+'ch'};f();e.t=setInterval(f,250)";
  // Knopf ↺
  const CD_RESET = "event.stopPropagation();this.blur();var e=this.parentNode,d=e.querySelector('.cd-zeit');d.blur();clearInterval(e.t);e.t=0;e.r=0;e.classList.remove('laeuft','pa" +
    "usiert','knapp','abgelaufen');d.value=e.dataset.start;d.style.width=Math.max(4,d.value.length)+'ch'";
  // Zeit angeklickt: anhalten, Feld freigeben
  const CD_FOKUS = "var i=this,e=i.parentNode;if(e.ed){return}if(e.t){clearInterval(e.t);e.t=0;e.r=Math.max(1,e.z-Date.now());e.classList.remove('laeuft');e.classList.add" +
    "('pausiert')}e.ed=1;e.neu=1;e.alt=i.value;if(e.classList.contains('abgelaufen')){i.value=e.dataset.start}e.v=i.value;i.readOnly=false;i.style.width='6" +
    "ch';e.classList.add('eingabe');i.select()";
  // erster Klick markiert den alten Wert
  const CD_KLICK = "event.stopPropagation();var e=this.parentNode;if(e.neu){e.neu=0;this.select()}";
  // Tasten bleiben im Feld
  const CD_TASTE = "event.stopPropagation();if(event.key=='Escape'){this.parentNode.ab=1;this.blur()}if(event.key=='Enter'){event.preventDefault();this.blur()}";
  // Feld verlassen: neue Zeit übernehmen
  const CD_ENDE = "var i=this,e=i.parentNode;if(!e.ed){return}e.ed=0;e.neu=0;i.readOnly=true;e.classList.remove('eingabe');var s=0,k=String.fromCharCode(58),w=i.value.tr" +
    "im(),p=w.split(k),g=w==e.v,z=/^[0-9]{1,3}$/;if(e.classList.contains('abgelaufen')){g=false}if(e.ab||g){}else if(p.length==2){if(!(!z.test(p[0])||!/^[0" +
    "-5][0-9]$/.test(p[1]))){s=p[0]*60+Number(p[1])}}else{var q=w.split(/[.,]/);if(q.length==1){q[1]='0'}if(!(q.length>2||!z.test(q[0])||!/^[0-9]{1,9}$/.te" +
    "st(q[1]))){var t=Math.pow(10,q[1].length);s=q[0]*60+Math.floor((q[1]*120+t)/(2*t))}}e.ab=0;i.value=e.alt;if(s>0){e.dataset.s=s;e.dataset.start=Math.fl" +
    "oor(s/60)+k+String(s%60).padStart(2,'0');e.r=0;e.classList.remove('pausiert','knapp','abgelaufen');i.value=e.dataset.start}i.style.width=Math.max(4,i." +
    "value.length)+'ch';i.blur()";
  const CD_EIGEN = [CD_START, CD_RESET, CD_FOKUS, CD_KLICK, CD_TASTE, CD_ENDE, 'event.preventDefault()'];
  // Sperre für Vorträge mit Schülernamen: Es laufen nur Skripte mit der Zufallszahl dieses Starts, also die eigenen. Bilder, Videos und
  // eingebettete Seiten aus dem Internet bleiben erlaubt. unsafe-eval brauchen nur die eigenen Skripte (siehe lauf in html()).
  const SPERRE = function (zahl) {
    return "default-src 'none'; script-src 'nonce-" + zahl + "' 'unsafe-eval'; style-src 'unsafe-inline'; img-src * data: blob:; media-src * data: blob:; " +
      "font-src data:; frame-src * data: blob:; form-action 'none'; base-uri 'none'";
  };
  const RAHMEN_CSS = ".gruppen-container { display:flex; gap:24px; flex-wrap:wrap; justify-content:center; }\n" +
    ".gruppenbox { background:#fff8e1; border:2px solid #2b2a50; border-radius:12px;\n" +
    "  padding:16px 22px; min-width:180px; }\n" +
    ".gruppenbox h3 { margin:0 0 8px 0; color:#2b2a50; }\n" +
    ".gruppenbox ul { margin:0; padding-left:18px; }\n" +
    ".gruppen { position:relative; contain:layout; }\n" +
    ".gruppen-leiste { position:absolute; left:0; right:0; top:100%; display:flex; flex-wrap:wrap; gap:12px; justify-content:center; align-items:center; margin-top:28px; font:26px/1.3 sans-serif; }\n" +
    ".gruppen-leiste button { font:inherit; padding:6px 14px; }\n" +
    "dialog.klasse { max-width:40rem; font:16px/1.4 sans-serif; }\n" +
    "dialog.klasse button, dialog.klasse input { font:inherit; }\n" +
    "dialog.klasse textarea { width:100%; box-sizing:border-box; font:inherit; }\n" +
    ".kl-weg { display:flex; flex-wrap:wrap; gap:4px 16px; }\n" +
    ".kl-namen { display:grid; grid-template-columns:repeat(auto-fill,minmax(15rem,1fr)); gap:6px 16px; }\n" +
    ".kl-namen label { display:flex; justify-content:space-between; align-items:center; gap:8px; }\n" +
    ".kl-namen input { width:9rem; }\n" +
    "html, body { width:100%; height:100%; margin:0; overflow:hidden; }\n" +
    "@media print { .gruppen-leiste { display:none; } html, body { overflow:visible; height:auto; } }\n";
  const BEARBEITEN_CSS = ".bearbeiten .reveal .slides section .fragment { opacity:1; visibility:inherit; transform:none; }\n" +
    ".bearbeiten .countdown > * { pointer-events:none; }\n" +
    ".bearbeiten .slides [data-pe] { cursor:pointer; }\n" +
    ".bearbeiten .slides [data-pe]:hover { outline:2px dashed #268bd2; outline-offset:6px; }\n" +
    ".bearbeiten .slides .pe-markiert { outline:3px solid #268bd2 !important; outline-offset:6px; }\n";

  // Alles, was der Rahmen braucht: Markdown je Folie und Einstellungen von reveal
  function vorbereiten(satz, bearbeiten) {
    const folien = satz.folien.map(function (f, i) {
      let t = folieSchreiben(f, { marken: !!bearbeiten, ohneNotizen: true });
      if (!i) t = stilText(satz) + t;
      return { md: direktiven(emoji(t)), unter: i > 0 && f.trenner === '--' };
    });
    if (folien.length) folien[0].md = folien[0].md.trimStart();
    const config = { slideNumber: 'c/t' }, z = kopfSchreiben(satz).split(/\r?\n/);
    let hier = false;
    z.forEach(function (x) {
      if (/^\S/.test(x)) hier = /^revealjs:/.test(x);
      const m = hier && /^\s+(\w+):/.exec(x);
      if (!m) return;
      const w = yamlWert(x), text = /^\s+\w+:\s*["']/.test(x);
      config[m[1]] = text ? w : w === '' || w === 'null' || w === '~' ? null : /^(?:true|yes|on)$/i.test(w) ? true : /^(?:false|no|off)$/i.test(w) ? false : isNaN(w) ? w : Number(w);
    });
    return { folien: folien, config: config, titel: (satz.kopf && satz.kopf.titel) || 'Präsentation' };
  }
  function html(satz, o) {
    o = o || {};
    const paket = o.paket || global.REVEAL_PAKET;
    if (!paket) throw new Error('lib/reveal-paket.js fehlt');
    const v = vorbereiten(satz, o.bearbeiten);
    const js = function (w) { return JSON.stringify(w).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'); };
    // sicher: true oder die Zufallszahl der Seite; mit ihr laufen alle Nachrichten über einen eigenen Kanal
    const eigene = typeof o.sicher === 'string', zahl = eigene ? o.sicher.replace(/\W/g, '') : o.sicher ? Array.from(global.crypto.getRandomValues(new Uint8Array(16)), function (b) { return b.toString(16).padStart(2, '0'); }).join('') : '';
    const skript = function (inhalt) { return '<' + 'script' + (zahl && ' nonce="' + zahl + '"') + '>' + inhalt + '</' + 'script>\n'; };
    const lauf = [paket.reveal, paket.markdown, paket.highlight].filter(Boolean).map(function (q) { return skript('(0,eval)(' + js(q) + ')'); }).join('');
    const bilder = {};
    const alles = v.folien.map(function (f) { return f.md; }).join('\n');
    Object.keys(o.bilder || {}).forEach(function (p) {      // nur mitgeben, was vorkommt
      if (o.bearbeiten || alles.includes(p.replace(/^\.\//, '')) || alles.includes(encodeURI(p.replace(/^\.\//, '')))) bilder[p] = o.bilder[p];
    });
    return '<!DOCTYPE html>\n<html lang="de">\n<head>\n<meta charset="utf-8">\n' + (zahl && '<meta http-equiv="Content-Security-Policy" content="' + SPERRE(zahl) + '">\n') + '<meta name="viewport" content="width=device-width, initial-scale=1.0">\n<title>' + attrSicher(v.titel) +
      '</title>\n<!-- Enthält reveal.js (MIT), marked (MIT), highlight.js (BSD-3-Clause) und die Schriften Lato und League Gothic (OFL 1.1) -->\n<style>' +
      [paket.css, paket.thema, paket.codestil, RAHMEN_CSS, o.bearbeiten && BEARBEITEN_CSS].filter(Boolean).join('\n') + '</style>\n</head>\n<body>\n<div class="reveal"><div class="slides"></div></div>\n' +
      '<noscript>Die Präsentation braucht JavaScript.</noscript>\n' + lauf + skript('(0,eval)(' + js('window.Praesentation=(' + fabrik.toString() + ')(window)') + ')') +
      skript('Praesentation._anzeigen(' + js({ inhalt: v, bilder: bilder, folie: o.folie || 0, namen: o.namen !== false, bearbeiten: !!o.bearbeiten, drucken: !!o.drucken, sicher: !!zahl, kanal: eigene ? zahl : '' }) + ')') + '</body>\n</html>\n';
  }
  // ---------- Schülergruppen: gleiche Auslosung wie build_stunde.py ----------
  // Python random.Random(seed).shuffle: Mersenne-Twister MT19937
  function pythonZufall(seed) {
    const mt = new Uint32Array(624), schluessel = [];
    let n = BigInt(Math.trunc(Math.abs(Number(seed) || 0))), i, j, k, stelle = 624;
    do { schluessel.push(Number(n & 0xffffffffn)); n >>= 32n; } while (n);
    mt[0] = 19650218;
    for (i = 1; i < 624; i++) mt[i] = Math.imul(1812433253, mt[i - 1] ^ (mt[i - 1] >>> 30)) + i;
    i = 1; j = 0;
    for (k = Math.max(624, schluessel.length); k; k--) {
      mt[i] = (mt[i] ^ Math.imul(mt[i - 1] ^ (mt[i - 1] >>> 30), 1664525)) + schluessel[j] + j;
      if (++i >= 624) { mt[0] = mt[623]; i = 1; }
      if (++j >= schluessel.length) j = 0;
    }
    for (k = 623; k; k--) {
      mt[i] = (mt[i] ^ Math.imul(mt[i - 1] ^ (mt[i - 1] >>> 30), 1566083941)) - i;
      if (++i >= 624) { mt[0] = mt[623]; i = 1; }
    }
    mt[0] = 0x80000000;
    const wort = function () {
      if (stelle >= 624) {
        for (let a = 0; a < 624; a++) {
          const y = (mt[a] & 0x80000000) | (mt[(a + 1) % 624] & 0x7fffffff);
          mt[a] = mt[(a + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
        }
        stelle = 0;
      }
      let y = mt[stelle++];
      y ^= y >>> 11; y ^= (y << 7) & 0x9d2c5680; y ^= (y << 15) & 0xefc60000; y ^= y >>> 18;
      return y >>> 0;
    };
    return function (grenze) {                              // ganze Zahl von 0 bis grenze - 1
      const bits = 32 - Math.clz32(grenze);
      let r;
      do r = wort() >>> (32 - bits); while (r >= grenze);
      return r;
    };
  }
  function gruppenZuteilen(namen, anzahl, seed) {
    const n = namen.slice(), zufall = pythonZufall(seed);
    for (let i = n.length - 1; i > 0; i--) { const j = zufall(i + 1), t = n[i]; n[i] = n[j]; n[j] = t; }
    const gruppen = Array.from({ length: anzahl }, function () { return []; });
    n.forEach(function (x, i) { gruppen[i % anzahl].push(x); });
    return gruppen;
  }
  // Namen aus Text oder CSV: eine Spalte Name/Vorname, sonst je Zeile ein Name
  function namenLesen(roh) {
    const z = roh.replace(/^\uFEFF/, '').normalize('NFC').split(/\r\n?|\n/).filter(function (x) { return x.trim(); });
    if (!z.length) return [];
    const trenner = [';', '\t', ','].find(function (t) { return z[0].includes(t); });
    const felder = z.map(function (x) { return (trenner ? x.split(trenner) : [x]).map(function (f) { return f.replace(/^\s*"|"\s*$/g, '').trim(); }); });
    const kopf = felder[0].map(function (f) { return f.toLowerCase(); });
    const spalte = function () { for (const n of arguments) if (kopf.includes(n)) return kopf.indexOf(n); return -1; };
    const vor = spalte('vorname', 'rufname'), nach = spalte('nachname', 'familienname'), ganz = spalte('name', 'schüler', 'schülername');
    if (vor < 0 && nach < 0 && ganz < 0) {
      if (felder.length === 1) return felder[0].filter(Boolean);
      return felder.map(function (f) { return f.filter(function (x) { return x && !/^\d+\.?$/.test(x); }).join(' '); }).filter(Boolean);
    }
    const rest = felder.slice(1), zahl = {};
    if (vor < 0) return rest.map(function (f) { return f[ganz >= 0 ? ganz : nach]; }).filter(Boolean);
    const n = nach >= 0 ? nach : ganz;                      // Nachname nur als Buchstabe bei doppelten Vornamen
    rest.forEach(function (f) { zahl[f[vor]] = (zahl[f[vor]] || 0) + 1; });
    return rest.map(function (f) { return f[vor] && zahl[f[vor]] > 1 && f[n] ? f[vor] + ' ' + f[n][0] + '.' : f[vor]; }).filter(Boolean);
  }

  // ---------- Läuft im Rahmen der Vorschau und in der exportierten Datei ----------
  function anzeigen(start) {
    const doc = global.document, $ = function (s) { return doc.querySelector(s); };
    const eltern = global.parent !== global ? global.parent : null;
    // Mit Schülernamen spricht der Vortrag nur über einen eigenen Kanal mit der Seite. Leitet ein Link oder die Datei den Rahmen auf eine
    // fremde Seite um, reißt der Kanal ab: Die fremde Seite kennt start.kanal nicht und bekommt keine Namen.
    const kanal = eltern && start.kanal ? new global.MessageChannel() : null;
    const senden = function (n) { if (kanal) kanal.port1.postMessage(n); else if (eltern) eltern.postMessage(n, '*'); };
    if (kanal) { global.PraesSenden = senden; eltern.postMessage({ art: 'kanal', zahl: start.kanal }, '*', [kanal.port2]); }
    const adressen = new Map();                             // Daten-URL → kurze blob:-Adresse
    let bilder = {}, inhalt = start.inhalt, markiert = '', bereit = false, nr = 0;
    const el = function (tag, text, klasse) {
      const e = doc.createElement(tag);
      if (text) e.textContent = text;
      if (klasse) e.className = klasse;
      return e;
    };
    if (start.bearbeiten) doc.body.classList.add('bearbeiten');

    const pfadNormal = function (p) {
      p = p.replace(/^(?:\.\/)+/, '');
      try { return decodeURIComponent(p); } catch (f) { return p; }
    };
    function bilderSetzen(neu) {
      bilder = {};
      const benutzt = new Set();
      Object.keys(neu || {}).forEach(function (p) {
        const u = neu[p];
        benutzt.add(u);
        if (!adressen.has(u)) {
          const m = /^data:([^,]*?)(;base64)?,([\s\S]*)$/.exec(u);
          let kurz = u;
          if (m) {
            const text = m[2] ? global.atob(m[3]) : decodeURIComponent(m[3]);
            const b = m[2] ? Uint8Array.from(text, function (c) { return c.charCodeAt(0); }) : text;
            kurz = global.URL.createObjectURL(new global.Blob([b], { type: m[1] }));
          }
          adressen.set(u, kurz);
        }
        bilder[pfadNormal(p)] = adressen.get(u);
      });
      adressen.forEach(function (kurz, u) { if (!benutzt.has(u)) { if (kurz !== u) global.URL.revokeObjectURL(kurz); adressen.delete(u); } });
    }
    function mitBildern(md) {
      const finde = function (p) { return bilder[pfadNormal(p.trim())]; };
      return md.replace(/(\b(?:src|href|poster|data-background-image|data-background)\s*=\s*)(["'])([^"']+)\2/g, function (m, a, q, p) { const u = finde(p); return u ? a + q + u + q : m; })
        .replace(/(!\[(?:\\.|[^\]\\])*\]\(\s*)(?:<([^>\n]+)>|((?:[^\s()]|\([^\s()]*\))+))/g, function (m, a, p, p2) { const u = finde(p || p2); return u ? a + u : m; })
        .replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, function (m, q, p) { const u = finde(p); return u ? 'url(' + u + ')' : m; });
    }

    // ---- Vortrag mit Schülernamen: alles Ausführbare entfernen, das nicht vom Editor stammt (die Sperre in html() ist die zweite Sicherung) ----
    const RAUS = /^(?:script|noscript|object|embed|applet|base|meta|link|portal|frameset|frame)$/;
    // Leerzeichen und Steuerzeichen vor und in „javascript:“ überliest der Browser
    const ausfuehrbar = function (w) { return /^(?:javascript|vbscript):/i.test(w.replace(/[\u0000-\u0020]/g, '')); };
    function ohneSchriften(regeln) {
      for (let i = regeln.cssRules.length - 1; i >= 0; i--) {
        const x = regeln.cssRules[i];
        if (x instanceof global.CSSFontFaceRule) regeln.deleteRule(i); else if (x.cssRules && x.deleteRule) ohneSchriften(x);
      }
    }
    function saeubern(wurzel) {
      wurzel.querySelectorAll('*').forEach(function (e) {
        const name = e.localName.toLowerCase();
        if (RAUS.test(name)) { e.remove(); return; }
        Array.from(e.attributes).forEach(function (a) {
          const art = a.localName.toLowerCase(), eigen = CD_EIGEN.indexOf(a.value);
          if (/^on/.test(art)) { if (eigen >= 0) e.setAttribute('data-cd-' + art, eigen); e.removeAttributeNode(a); }
          else if (art === 'srcdoc') { const t = doc.createElement('template'); t.innerHTML = a.value; saeubern(t.content); a.value = t.innerHTML; }
          else if (ausfuehrbar(a.value)) e.removeAttributeNode(a);
          else if (art === 'href' && /MathML/.test(e.namespaceURI)) e.removeAttributeNode(a);
        });
        // Links öffnen einen neuen Tab, sonst ersetzt die fremde Seite den Vortrag
        if ((name === 'a' || name === 'area') && Array.from(e.attributes).some(function (a) { return a.localName === 'href' && !/^\s*#/.test(a.value); })) {
          e.setAttribute('target', '_blank'); e.setAttribute('rel', 'noopener noreferrer');
        }
        // <animate>/<set> können Links und Ereignisse nachträglich setzen
        if (/^(?:animate|set)/.test(name) && /^(?:.*:)?(?:href|on.*)$/i.test((e.getAttribute('attributeName') || '').trim())) { e.remove(); return; }
        // Eigene Schriften könnten über die Breite einzelner Buchstaben Namen verraten
        if (name === 'style' && /font-face/i.test(e.textContent.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\\([0-9a-f]{1,6})\s?|\\/gi, function (m, h) { return h ? String.fromCodePoint(Math.min(parseInt(h, 16), 0x10ffff)) : ''; }))) {
          try { const b = new global.CSSStyleSheet(); b.replaceSync(e.textContent); ohneSchriften(b); e.textContent = Array.from(b.cssRules, function (x) { return x.cssText; }).join('\n'); }
          catch (f) { e.textContent = ''; }
        }
        if (name === 'template') saeubern(e.content);
      });
    }
    if (start.sicher) {
      // Die Sperre gilt weiter, aber fremdes CSS kann ihre Zufallszahl nicht mehr über meta[content*=…] oder script[nonce*=…] erraten
      doc.querySelectorAll('meta[http-equiv]').forEach(function (m) { m.remove(); });
      doc.querySelectorAll('script[nonce]').forEach(function (x) { x.removeAttribute('nonce'); });
      // Markdown-Plugin und reveal (Folien, Notizen, Fußzeilen) setzen Inhalte über innerHTML ein: vorher in einer Vorlage säubern, dort läuft und lädt noch nichts
      const alt = Object.getOwnPropertyDescriptor(global.Element.prototype, 'innerHTML');
      Object.defineProperty(global.Element.prototype, 'innerHTML', { configurable: true, enumerable: alt.enumerable, get: alt.get, set: function (w) {
        if (/^(?:style|textarea|title)$/.test(this.localName)) { alt.set.call(this, w); return; }
        const t = this.localName === 'template' ? this : doc.createElement('template');
        alt.set.call(t, w); saeubern(t.content);
        if (t !== this) this.replaceChildren(t.content);
      } });
    }
    // Nach dem Plugin noch einmal, denn <!-- .element: … --> setzt Attribute erst danach. Dann den eigenen Countdown wieder anschließen.
    function absichern() {
      saeubern($('.slides'));
      doc.querySelectorAll('.slides .countdown *').forEach(function (e) {
        Array.from(e.attributes).forEach(function (a) {
          const m = /^data-cd-(on(?:mousedown|click|focus|keydown|blur))$/.exec(a.name), code = m && CD_EIGEN[a.value];
          if (code) e[m[1]] = new global.Function('event', code);
        });
      });
    }

    // Folien in den Rahmen setzen; das Markdown wandelt dasselbe reveal-Plugin um wie bei mkslides
    function folienSetzen() {
      let r = '', offen = false;
      inhalt.folien.forEach(function (f, i) {
        const naechste = inhalt.folien[i + 1];
        if (!f.unter && offen) { r += '</section>'; offen = false; }
        if (!f.unter && naechste && naechste.unter) { r += '<section>'; offen = true; }
        r += '<section data-folie="' + i + '" data-markdown data-separator="(?!)"><textarea data-template>\n' + mitBildern(f.md).replace(/<\/textarea/gi, '&lt;/textarea') + '\n</textarea></section>';
      });
      $('.reveal .slides').innerHTML = r + (offen ? '</section>' : '');
    }
    function nachbereiten() {
      if (start.sicher) absichern();
      doc.querySelectorAll('.slides pre code').forEach(function (c) {
        c.parentNode.classList.add('code-wrapper');
        const sprache = c.className.replace(/^language-/, '').trim().split(/\s+/)[0];
        if (global.hljs && sprache && global.hljs.getLanguage(sprache)) { c.className = 'language-' + sprache; global.hljs.highlightElement(c); }
        else c.classList.add('hljs');
      });
      const gang = doc.createTreeWalker($('.slides'), 128 /* Kommentare */), marken = [];
      while (gang.nextNode()) if (/^pe:/.test(gang.currentNode.data)) marken.push(gang.currentNode);
      // Jedes Element bekommt data-pe (id) und data-pe-art (typ), die Überschrift eines Auftrags nur data-pe-kopf
      marken.forEach(function (k) {
        const teil = k.data.slice(3).split(' '), id = teil[0], art = teil[1];
        let da = false;
        if (!id) return;
        const merke = function (g) { da = true; if (art === 'kopf') g.setAttribute('data-pe-kopf', id); else { g.setAttribute('data-pe', id); g.setAttribute('data-pe-art', art); } };
        for (let g = k.nextSibling; g && !(g.nodeType === 8 && /^pe:/.test(g.data)); g = g.nextSibling) {
          if (g.nodeType === 3 && g.data.trim()) { const s = el('span'); g.replaceWith(s); s.append(g); g = s; }   // Text ohne Element
          if (g.nodeType === 1 && g.tagName !== 'STYLE') merke(g);
        }
        if (!da) { const s = el('div'); k.after(s); merke(s); }                                                  // z. B. nur ein Kommentar
      });
      doc.querySelectorAll('.gruppen[data-spec]').forEach(gruppenZeichnen);
      if (markiert) markieren(markiert);
      if (start.bearbeiten && global.PraesNach) global.PraesNach();   // Schreiben auf der Folie: praesentation-feld.js
    }

    // ---- Schülernamen: nur im Speicher des Browsers, nie im Dokument selbst ----
    // Im Klassenfenster stehen Namen und Kennungen nie in Attributen (c.wer ist keins): Die könnte fremdes CSS auslesen.
    const SCHLUESSEL = 'stunde-klassen';
    const speicher = function (welcher, tun) { try { return tun(global[welcher]); } catch (f) { return null; } };
    const holen = function (w) { return speicher(w, function (s) { return JSON.parse(s.getItem(SCHLUESSEL)); }); };
    const druck = start.drucken || /print-pdf/.test(global.location.search), mitNamen = start.namen && !druck;
    let gemerkt = !!holen('localStorage');
    let daten = holen('localStorage') || holen('sessionStorage') || { aktiv: '', klassen: {} };
    const abwesend = {};
    function sichern() {
      ['localStorage', 'sessionStorage'].forEach(function (w) { speicher(w, function (s) { s.removeItem(SCHLUESSEL); }); });
      if (Object.keys(daten.klassen).length) speicher(gemerkt ? 'localStorage' : 'sessionStorage', function (s) { s.setItem(SCHLUESSEL, JSON.stringify(daten)); });
    }
    // Klassen aus der Schülerverwaltung: die Seite schickt sie, sie bleiben nur im Arbeitsspeicher
    const server = { stand: '', text: '', klassen: [], geladen: {}, gefragt: {}, je: {}, wahl: '', fehler: {} };   // gefragt = Antwort steht aus, je = irgendwann gefragt
    let handJetzt = false, fenster = null;
    const kurzName = function (n) { return String(n || '').trim().toLowerCase().replace(/^klasse\s+/, '').replace(/\s+/g, ''); };
    const eigene = function (spec) {
      const s = kurzName(spec.klasse);
      return s ? server.klassen.find(function (k) { return !k.lehrer && kurzName(k.name) === s; }) : null;
    };
    function klasseHolen(id) { server.gefragt[id] = server.je[id] = true; senden({ art: 'klasseHolen', id: id }); }
    function passendeHolen() {
      if (server.wahl || !mitNamen) return;
      doc.querySelectorAll('.gruppen[data-spec]').forEach(function (feld) {
        const k = eigene(JSON.parse(decodeURIComponent(feld.dataset.spec)));
        if (k && !server.geladen[k.id] && !server.gefragt[k.id] && !server.fehler[k.id]) klasseHolen(k.id);
      });
    }
    // Welche Klasse gilt? Selbst gewählt vor der Klasse aus GRUPPEN vor früher gemerkten Eingaben
    function klasseFuer(spec) {
      const vomServer = function (id) { const k = server.geladen[id]; return k && { id: id, name: k.name, namen: k.schueler.map(function (s) { return s.k; }), wurf: k.wurf, weg: k.weg, zeige: function (x) { return k.schueler.find(function (s) { return s.k === x; }).name || x; } }; };
      const vonHand = function (name) { const k = daten.klassen[name]; if (!k) return null; k.wurf = k.wurf || {}; return { id: '', name: name, namen: k.namen, wurf: k.wurf, weg: abwesend[name] || [], zeige: function (x) { return x; } }; };
      if (!mitNamen) return null;                           // PDF und Vorschau bleiben ohne Namen, damit man sie weitergeben kann
      const e = server.wahl ? null : eigene(spec);
      return (server.wahl && vomServer(server.wahl)) || ((handJetzt || !gemerkt) && vonHand(daten.aktiv)) || (e && vomServer(e.id)) || vonHand(daten.aktiv) || vonHand(spec.klasse) || null;
    }
    function klassenNachricht(n) {
      if (!mitNamen) return;
      const text = function (x) { return x === undefined || x === null ? '' : String(x); };
      if (n.art === 'klassen') {
        server.stand = text(n.stand); server.text = text(n.text); server.gefragt = {}; server.fehler = {};
        server.klassen = server.stand === 'da' ? (n.klassen || []).map(function (k) { return { id: text(k.id), name: text(k.name), anzahl: Number(k.anzahl) || 0, lehrer: text(k.lehrer) }; }) : [];
        const da = function (id) { return server.klassen.some(function (k) { return k.id === id; }); };
        Object.keys(server.geladen).forEach(function (id) { if (!da(id)) delete server.geladen[id]; });
        if (!da(server.wahl)) server.wahl = '';
        passendeHolen(); alleGruppen();
        if (fenster && fenster.neu) fenster.neu();
      }
      if (n.art === 'klasse') {
        const id = text(n.id), k = server.klassen.find(function (x) { return x.id === id; });
        delete server.gefragt[id];
        if (!k) return;
        if (n.schueler && !n.text) {
          const alt = server.geladen[id], m = alt || n.merk || {};
          delete server.fehler[id];
          server.geladen[id] = { name: text(n.name) || k.name, wurf: Object.assign({}, m.wurf), weg: (m.weg || []).map(text),
            schueler: n.schueler.map(function (s) { return { k: text(s.k), name: text(s.name).trim() }; }) };
          if (n.wahl || !server.je[id]) server.wahl = id;
        } else server.fehler[id] = text(n.text) || 'Die Klasse konnte nicht geladen werden.';
        alleGruppen();
        if (fenster && fenster.klasse) fenster.klasse(id);
      }
    }
    function merkeStand(id) { const k = server.geladen[id]; if (k) senden({ art: 'klasseStand', id: id, merk: { wurf: k.wurf, weg: k.weg } }); }
    function gruppenZeichnen(feld) {
      const spec = JSON.parse(decodeURIComponent(feld.dataset.spec));
      const k = klasseFuer(spec), name = k ? k.name : '';
      const weg = k ? k.weg : [], da = k ? k.namen.filter(function (n) { return !weg.includes(n); }) : [];
      const n = Math.min(60, spec.namen && spec.namen.length ? spec.namen.length : spec.gruppen ? Number(spec.gruppen) || 1 : k ? Math.max(1, Math.floor(da.length / (spec.groesse || 4))) : 4);
      const schluessel = 'wurf:' + spec.seed + ':' + n;
      const teile = k && da.length >= n ? gruppenZuteilen(da, n, Number(spec.seed) + 1000003 * (k.wurf[schluessel] || 0)) : Array.from({ length: n }, function () { return []; });
      feld.textContent = '';
      const kasten = el('div', '', 'gruppen-container');
      teile.forEach(function (mitglieder, i) {
        const box = el('div', '', 'gruppenbox'), ul = el('ul');
        mitglieder.forEach(function (m) { ul.append(el('li', k.zeige(m))); });
        box.append(el('h3', (spec.namen || [])[i] || 'Gruppe ' + (i + 1)), ul);
        kasten.append(box);
      });
      feld.append(kasten);
      if (!mitNamen) return;
      const leiste = el('div', '', 'gruppen-leiste');
      const knopf = function (text, tun) {
        const b = el('button', text);
        b.type = 'button';
        b.addEventListener('click', function () { b.blur(); tun(); });
        b.addEventListener('keydown', function (ev) { if (ev.key === ' ' || ev.key === 'Enter') ev.stopPropagation(); });   // nicht weiterblättern
        leiste.append(b);
      };
      knopf(!k ? (server.stand ? 'Klasse wählen' : 'Namen eingeben') : name === 'Klasse' ? 'Namen ändern' : /^klasse\b/i.test(name) ? name : 'Klasse ' + name, function () {
        const vonHand = (k && !k.id && name) || (/ANPASSEN/.test(spec.klasse || '') ? '' : spec.klasse || '');
        if (server.stand) klassenFenster(k ? k.id : '', vonHand); else dialog(vonHand);
      });
      if (k && da.length < n) leiste.append(el('span', 'Nur ' + da.length + ' Anwesende für ' + n + ' Gruppen'));
      if (k) knopf('Neu auslosen', function () { k.wurf[schluessel] = (k.wurf[schluessel] || 0) + 1; if (k.id) merkeStand(k.id); else sichern(); alleGruppen(); });
      feld.append(leiste);
    }
    function alleGruppen() { doc.querySelectorAll('.gruppen[data-spec]').forEach(gruppenZeichnen); global.Reveal.layout(); }
    // Fenster zeigen: Tasten bleiben darin, die Seite erfährt davon (Esc im Vollbild, siehe 'verwerfen')
    function oeffneFenster(d) {
      d.addEventListener('keydown', function (ev) { ev.stopPropagation(); });
      d.addEventListener('close', function () { d.remove(); if (fenster && fenster.d === d) fenster = null; if (!doc.querySelector('dialog.klasse')) senden({ art: 'eingabe', an: false }); });
      doc.body.append(d);
      d.showModal();
      senden({ art: 'eingabe', an: true });
    }
    // Auswahl der Klassen aus der Schülerverwaltung
    function klassenFenster(id, vonHand) {
      const d = el('dialog', '', 'klasse'), form = el('form'), inhaltF = el('div'), zeile = el('p');
      const knopf = function (text, klasse, tun) { const b = el('button', text, klasse); b.type = 'button'; b.addEventListener('click', tun); zeile.append(b, ' '); return b; };
      const meldung = el('p', '', 'kl-meldung');
      let wahl = null, ok = null;
      meldung.setAttribute('role', 'status');
      form.append(el('h2', 'Klasse'), inhaltF, meldung, zeile);
      d.append(form);
      const klasseZeigen = function () {
        const k = server.geladen[wahl.value];
        inhaltF.querySelectorAll('fieldset').forEach(function (x) { x.remove(); });
        ok.disabled = !k || !k.schueler.length;
        meldung.textContent = server.fehler[wahl.value] || (!wahl.value ? '' : !k ? 'Die Klasse wird geladen …' : k.schueler.length ? '' : 'In dieser Klasse gibt es noch keine Zugänge.');
        if (!k || !k.schueler.length) return;
        const abw = el('fieldset'), l1 = el('div', '', 'kl-weg');
        abw.append(el('legend', 'Heute abwesend'), l1);
        k.schueler.forEach(function (s) {
          const l = el('label'), c = el('input');
          c.type = 'checkbox'; c.wer = s.k; c.checked = k.weg.includes(s.k);
          l.append(c, ' ' + (s.name || s.k));
          l1.append(l);
        });
        inhaltF.append(abw);
        const ohne = k.schueler.filter(function (s) { return !s.name; });
        if (!ohne.length) return;
        const fehlt = el('fieldset'), l2 = el('div', '', 'kl-namen');
        fehlt.append(el('legend', 'Zugänge ohne Namen'), l2, el('p', 'Die Namen bleiben in diesem Browser und stehen auch in der Schülerverwaltung. Leere Felder zeigen den Zugang.'));
        ohne.forEach(function (s) {
          const l = el('label', s.k), c = el('input');
          c.maxLength = 80; c.autocomplete = 'off'; c.wer = s.k; c.className = 'kl-fehlt';
          l.append(c);
          l2.append(l);
        });
        inhaltF.append(fehlt);
      };
      const waehlen = function () {
        if (wahl.value && !server.geladen[wahl.value]) { delete server.fehler[wahl.value]; if (!server.gefragt[wahl.value]) klasseHolen(wahl.value); }
        klasseZeigen();
      };
      const aufbauen = function () {
        const bisher = wahl ? wahl.value : id, imFenster = d.contains(doc.activeElement);
        inhaltF.textContent = ''; zeile.textContent = ''; meldung.textContent = ''; wahl = null; ok = null;
        if (server.stand === 'da' && server.klassen.length) {
          const l = el('label', 'Klasse '), p = el('p');
          wahl = el('select', '', 'kl-wahl');
          wahl.append(new global.Option('Bitte wählen', ''));
          server.klassen.forEach(function (k) { wahl.append(new global.Option(k.name + (k.lehrer ? ', ' + k.lehrer : '') + ' (' + k.anzahl + ')', k.id)); });
          wahl.value = server.klassen.some(function (k) { return k.id === bisher; }) ? bisher : server.klassen.length === 1 ? server.klassen[0].id : '';
          wahl.addEventListener('change', waehlen);
          l.append(wahl); p.append(l); inhaltF.append(p);
          ok = knopf('Übernehmen', 'kl-ok', uebernehmen);
          waehlen();
        } else {
          inhaltF.append(el('p', server.text || (server.stand === 'da' ? 'In der Schülerverwaltung gibt es noch keine Klasse.' : server.stand === 'abgemeldet' ? 'Nach der Anmeldung stehen hier die Klassen aus der Schülerverwaltung.' : 'Die Klassen konnten nicht geladen werden.')));
          if (server.stand === 'abgemeldet') knopf('Als Lehrkraft anmelden', 'kl-anmelden', function () { d.close(); senden({ art: 'klasseAnmelden' }); });
        }
        knopf(server.klassen.length ? 'Andere Klasse von Hand eingeben' : 'Namen von Hand eingeben', 'kl-hand', function () { dialog(vonHand); d.close(); });
        knopf('Abbrechen', 'kl-zu', function () { d.close(); });
        if (imFenster) (wahl || zeile.firstChild).focus();
      };
      form.addEventListener('keydown', function (ev) {      // Enter im Namensfeld geht zum nächsten, am Ende zu „Übernehmen“
        if (ev.key !== 'Enter' || !ev.target.classList.contains('kl-fehlt')) return;
        const l = Array.from(form.querySelectorAll('input.kl-fehlt'));
        ev.preventDefault();
        (l[l.indexOf(ev.target) + 1] || ok).focus();
      });
      form.addEventListener('submit', function (ev) { ev.preventDefault(); });
      function uebernehmen() {                              // kein submit: der Rahmen darf keine Formulare absenden
        const k = wahl && server.geladen[wahl.value];
        if (!k || !k.schueler.length) return;
        form.querySelectorAll('input.kl-fehlt').forEach(function (c) {
          const name = c.value.trim(), s = k.schueler.find(function (x) { return x.k === c.wer; });
          if (name && s) { s.name = name; senden({ art: 'klasseName', k: s.k, name: name }); }
        });
        k.weg = Array.from(form.querySelectorAll('.kl-weg input:checked')).map(function (c) { return c.wer; });
        server.wahl = wahl.value; handJetzt = false;
        senden({ art: 'klasseWahl', id: wahl.value });
        merkeStand(wahl.value);
        d.close(); alleGruppen();
      }
      aufbauen();
      fenster = { d: d, neu: aufbauen, klasse: function (x) { if (wahl && wahl.value === x && !form.querySelector('fieldset')) klasseZeigen(); } };
      oeffneFenster(d);
    }
    function dialog(name) {
      const d = el('dialog', '', 'klasse'), k = daten.klassen[name], id = 'kl' + (++nr);
      d.innerHTML = '<form method="dialog"><h2>Klasse</h2><p><label>Bezeichnung <input class="kl-name" maxlength="30" autocomplete="off"></label></p>' +
        '<p><label for="' + id + '">Namen, einer pro Zeile (oder CSV einfügen). Vornamen reichen.</label><textarea class="kl-text" id="' + id + '" rows="7" autocomplete="off" spellcheck="false"></textarea></p>' +
        '<p><label>CSV- oder Textdatei öffnen <input type="file" accept=".csv,.txt,.tsv"></label></p>' +
        '<p><label><input type="checkbox" class="kl-merken"> Auf diesem Gerät merken. Bitte nicht an gemeinsam genutzten Rechnern.</label></p>' +
        '<fieldset><legend>Heute abwesend</legend><div class="kl-weg"></div></fieldset><p>Die Namen bleiben in diesem Browser. Sie stehen nicht in der Präsentation.</p>' +
        '<p><button type="button" class="kl-ok">Übernehmen</button> <button type="button" class="kl-loeschen">Alle Namen löschen</button> <button type="button" class="kl-zu">Abbrechen</button></p></form>';
      const f = function (s) { return d.querySelector(s); };
      f('.kl-name').value = name;
      f('.kl-text').value = k ? k.namen.join('\n') : '';
      f('.kl-merken').checked = gemerkt;
      f('fieldset').hidden = !k;
      (k ? k.namen : []).forEach(function (n) {
        const l = el('label'), c = el('input');
        c.type = 'checkbox'; c.wer = n; c.checked = (abwesend[name] || []).includes(n);
        l.append(c, ' ' + n);
        f('.kl-weg').append(l);
      });
      f('input[type=file]').addEventListener('change', function (ev) {
        const datei = ev.target.files[0];
        if (!datei) return;
        datei.arrayBuffer().then(function (b) {             // Excel speichert CSV je nach Einstellung verschieden
          let t;
          try { t = new global.TextDecoder('utf-8', { fatal: true }).decode(b); } catch (x) { t = new global.TextDecoder('windows-1252').decode(b); }
          f('.kl-text').value = namenLesen(t).join('\n');
        });
      });
      f('form').addEventListener('submit', function (ev) { ev.preventDefault(); });
      f('.kl-zu').addEventListener('click', function () { d.close(); });
      f('.kl-ok').addEventListener('click', function () {
        const neu = f('.kl-name').value.trim() || 'Klasse', namen = namenLesen(f('.kl-text').value);
        if (namen.length) {
          daten.klassen[neu] = { namen: namen, wurf: (daten.klassen[neu] || {}).wurf || {} };
          abwesend[neu] = Array.from(d.querySelectorAll('.kl-weg input:checked')).map(function (c) { return c.wer; });
          daten.aktiv = neu; handJetzt = true;
          if (server.stand) { server.wahl = ''; senden({ art: 'klasseWahl', id: '' }); }
        }
        gemerkt = f('.kl-merken').checked;
        sichern(); d.close(); alleGruppen();
      });
      f('.kl-loeschen').addEventListener('click', function () { daten = { aktiv: '', klassen: {} }; gemerkt = false; sichern(); d.close(); alleGruppen(); });
      oeffneFenster(d);
    }

    // ---- Steuerung ----
    const abschnitt = function (n) { return doc.querySelector('.slides section[data-folie="' + n + '"]'); };
    function zeige(n, schritt) {
      const s = abschnitt(Math.max(0, Math.min(n || 0, inhalt.folien.length - 1)));
      if (!s) return;
      const i = global.Reveal.getIndices(s);
      global.Reveal.slide(i.h, i.v, schritt === undefined ? -1 : schritt - 1);
    }
    function melden() {
      const s = global.Reveal.getCurrentSlide();
      if (!s || !bereit) return;
      const schritte = new Set(Array.from(s.querySelectorAll('.fragment')).map(function (f) { return f.dataset.fragmentIndex; })).size;
      const f = global.Reveal.getIndices().f;
      senden({ art: 'folie', folie: Number(s.dataset.folie), schritt: f === undefined ? 0 : f + 1, schritte: schritte });
      lage();
    }
    function lage() {
      const s = global.Reveal.getCurrentSlide();
      if (!start.bearbeiten || !s) return;
      const r = {};
      s.querySelectorAll('[data-pe]').forEach(function (e) {
        const b = e.getBoundingClientRect(), a = r[e.dataset.pe];
        if (!b.width && !b.height) return;
        if (!a) r[e.dataset.pe] = [b.left, b.top, b.right, b.bottom];
        else { a[0] = Math.min(a[0], b.left); a[1] = Math.min(a[1], b.top); a[2] = Math.max(a[2], b.right); a[3] = Math.max(a[3], b.bottom); }
      });
      senden({ art: 'lage', folie: Number(s.dataset.folie), elemente: Object.keys(r).map(function (id) {
        return { elementId: id, x: r[id][0], y: r[id][1], b: r[id][2] - r[id][0], h: r[id][3] - r[id][1] };
      }) });
    }
    function markieren(id) {
      markiert = id || '';
      doc.querySelectorAll('.pe-markiert').forEach(function (e) { e.classList.remove('pe-markiert'); });
      if (markiert) doc.querySelectorAll('[data-pe="' + markiert + '"]').forEach(function (e) { e.classList.add('pe-markiert'); });
    }
    let laeuft = Promise.resolve();
    function tauschen(n) {
      laeuft = laeuft.then(function () {
        const R = global.Reveal, jetzt = R.getCurrentSlide(), i = jetzt ? Number(jetzt.dataset.folie) : 0, f = R.getIndices().f;
        const satz = n.satz || lesen(n.markdown), alt = inhalt.config;
        inhalt = vorbereiten(satz, start.bearbeiten);
        if (n.bilder) bilderSetzen(n.bilder);
        bereit = false;
        folienSetzen();
        const md = R.getPlugin('markdown');
        return md.processSlides(R.getRevealElement()).then(function () { return md.convertSlides(); }).then(function () {
          nachbereiten();
          if (JSON.stringify(alt) !== JSON.stringify(inhalt.config)) R.configure(Object.assign({}, inhalt.config, fest));
          R.sync();
          const ziel = n.folie === undefined ? i : n.folie;
          zeige(ziel, n.schritt !== undefined ? n.schritt : ziel === i && f !== undefined ? f + 1 : 0);
          R.layout();
          bereit = true;
          melden();
          bilderAbwarten();
        });
      }).catch(function (f) { global.console.error(f); bereit = true; });
    }
    function bilderAbwarten() {                             // die Höhe steht erst fest, wenn die Bilder geladen sind
      const offen = Array.from(doc.querySelectorAll('.slides img')).filter(function (b) { return !b.complete; });
      let n = offen.length;
      offen.forEach(function (b) {
        const fertig = function () { if (--n === 0) { global.Reveal.layout(); lage(); } };
        b.addEventListener('load', fertig); b.addEventListener('error', fertig);
      });
    }

    global.addEventListener('message', function (ev) { if (eltern && ev.source === eltern) nachricht(ev.data); });
    if (kanal) kanal.port1.onmessage = function (ev) { nachricht(ev.data); };
    function nachricht(n) {
      if (!n || typeof n !== 'object') return;
      if (n.art === 'zeige') laeuft.then(function () { zeige(n.folie, n.schritt); melden(); });
      if (n.art === 'verwerfen' && doc.activeElement && doc.activeElement.classList.contains('cd-zeit')) {
        doc.activeElement.parentNode.ab = 1; doc.activeElement.blur();
      }
      if (n.art === 'verwerfen') doc.querySelectorAll('dialog.klasse').forEach(function (d) { d.close(); });
      if (n.art === 'klassen' || n.art === 'klasse') laeuft.then(function () { klassenNachricht(n); });
      if (n.art === 'weiter') global.Reveal.next();
      if (n.art === 'zurueck') global.Reveal.prev();
      if (n.art === 'satz') tauschen(n);
      if (n.art === 'markiere') markieren(n.elementId);
    }
    if (eltern) {
      ['focusin', 'focusout'].forEach(function (art) {      // im Vollbild nimmt der Browser die Taste Esc selbst, siehe 'verwerfen'
        doc.addEventListener(art, function (ev) { if (ev.target.classList.contains('cd-zeit')) senden({ art: 'eingabe', an: art === 'focusin' }); });
      });
    }
    if (eltern && !start.bearbeiten) {
      doc.addEventListener('keydown', function (ev) {
        if (/^s$/i.test(ev.key) && !ev.altKey && !ev.ctrlKey && !ev.metaKey && !(ev.target.closest && ev.target.closest('.klasse'))) senden({ art: 'notizen' });
      });
    }
    if (start.bearbeiten) {
      const klick = function (ev) {
        if (ev.target.closest('.klasse')) return;
        if (!doc.body.classList.contains('bearbeiten') && ev.target.closest('.countdown')) return;   // beim Durchspielen bedienbar
        const e = ev.target.closest('[data-pe]');
        if (!e && !ev.target.closest('.slides section')) return;
        ev.preventDefault(); ev.stopPropagation();
        senden({ art: 'wahl', folie: Number(global.Reveal.getCurrentSlide().dataset.folie), elementId: e ? e.dataset.pe : null, doppelt: ev.type === 'dblclick' });
      };
      doc.addEventListener('click', klick, true);
      doc.addEventListener('dblclick', klick, true);
      ['keydown', 'keyup'].forEach(function (art) {
        doc.addEventListener(art, function (ev) {
          if (ev.target.closest && ev.target.closest('.klasse, .cd-zeit')) return;
          if (!ev.altKey && !ev.ctrlKey && !ev.metaKey && ev.key !== 'Alt' && ev.key !== 'Escape' && !/^F\d+$/.test(ev.key)) return;
          if (ev.altKey || ev.key === 'Alt') ev.preventDefault();
          ev.stopPropagation();
          senden({ art: 'taste', los: art === 'keyup', taste: ev.key, code: ev.code, alt: ev.altKey, strg: ev.ctrlKey || ev.metaKey, umschalt: ev.shiftKey });
        }, true);
      });
      global.addEventListener('resize', function () { global.setTimeout(lage, 50); });
    }

    // Adresse nur in einer eigenen Datei mitführen, im Rahmen der Vorschau geht das nicht
    const eigen = !eltern && global.location.protocol !== 'about:';
    const fest = { history: false, hash: eigen, plugins: [global.RevealMarkdown] };
    if (druck) { fest.view = 'print'; fest.pdfSeparateFragments = false; fest.pdfMaxPagesPerSlide = 1; }
    if (start.bearbeiten) fest.transition = 'none';
    if (start.sicher) fest.postMessage = false;             // sonst nimmt reveal Befehle von eingebetteten Seiten an
    bilderSetzen(start.bilder);
    folienSetzen();
    global.Reveal.initialize(Object.assign({}, inhalt.config, fest)).then(function () {
      nachbereiten();
      ['slidechanged', 'fragmentshown', 'fragmenthidden'].forEach(function (e) { global.Reveal.on(e, melden); });
      if (start.folie && !(eigen && global.location.hash.length > 2)) zeige(start.folie, 0);
      global.Reveal.sync();
      global.Reveal.layout();
      bereit = true;
      senden({ art: 'bereit' });
      melden();
      bilderAbwarten();
    });
  }

  return { lesen: lesen, schreiben: schreiben, neuerSatz: neuerSatz, neueFolie: neueFolie, neuesElement: neuesElement, kopie: kopie, geaendert: geaendert,
    ausText: ausText, element: suchen, einblendungen: einblendungen, reihenfolge: reihenfolge, html: html, zeitLesen: zeitLesen, stil: STIL, EMOJI: EMOJI,
    _anzeigen: anzeigen, _gruppen: gruppenZuteilen, _bloecke: bloecke, _vorbereiten: vorbereiten };
}
const P = fabrik(global);
global.Praesentation = P;
if (typeof module !== 'undefined' && module.exports) module.exports = P;
})(typeof window !== 'undefined' ? window : globalThis);
