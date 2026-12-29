/* praesentation-ebene.js – Bedienung über der Folie (Präsentationen-Editor)
 *
 * window.PraesentationEbene(h) → E. Die Ebene liegt in der Seite genau über dem Rahmen der Folie und lässt Klicks durch,
 * nur Griffe, Knöpfe und Formulare fangen sie ab. Wo die Elemente liegen, meldet der Rahmen mit {art:'masse'}.
 *   E.masse(n)          neue Lage {el, sp, hoehe, ende} oder null (unbekannt)
 *   E.zeichne()         Rahmen, Knöpfe, „+“, Nummern (Alt) und Einblende-Nummern neu setzen
 *   E.ueber(id, zeit)   Element unter der Maus, E.tippt() blendet Knöpfe beim Schreiben aus
 *   E.fokus()           Tastaturfokus auf das aktive Element, E.rolle(id | [oben, unten]) holt es ins Bild
 *   E.zielBei(x, y, typ, el, ohneSeite)  Einfügestelle in Pixeln des Rahmens: {liste, i, eltern, linie} oder {seite: id, s, linie}
 *   E.imRahmen(x, y)    Fensterkoordinaten → Pixel des Rahmens, E.linie(ziel | null) zeigt die Einfügelinie
 *   E.zieht(), E.abbrechen()             läuft gerade ein Verschieben? / beenden ohne Wirkung
 *   E.formular(id), E.formZu(), E.formOffen(), E.formNeu()  kleines Fenster mit den Angaben eines Elements
 *   E.hatFormular(el)
 * h = Funktionen von praesentation.js, siehe dort (Aufruf PraesentationEbene({…})).
 */
(function () {
  'use strict';
  const $$ = (s, w) => [...(w || document).querySelectorAll(s)];
  const neu = (klasse, tag) => { const e = document.createElement(tag || 'div'); e.className = klasse; return e; };
  const setze = (e, x, y, b, h) => { e.style.left = x + 'px'; e.style.top = y + 'px'; if (b != null) e.style.width = b + 'px'; if (h != null) e.style.height = h + 'px'; };
  const FORMULARE = ['bild', 'wortspeicher', 'countdown', 'gruppen', 'html', 'auftrag'];
  const SOZIAL = [['', 'ohne'], ['einzel', 'Einzel 👤'], ['partner', 'Partner 👥'], ['gruppe', 'Gruppe 👥👥']];

  window.PraesentationEbene = function (h) {
    const {buehne, esc, ik, K, namen} = h;
    let M = null, U = null, wartet = null, uTimer = null, getippt = 0;            // U: Element unter der Maus
    const ebene = neu('ebene');
    const ende = neu('eb-ende'), punkte = neu('eb-punkte'), rahmenU = neu('eb-rahmen ueber'), kasten = neu('eb-rahmen kasten'), leisteA = neu('eb-knoepfe'), leisteU = neu('eb-knoepfe'), plus = neu('eb-pluse'), linie = neu('eb-linie');
    ende.innerHTML = '<span>Folienende</span>';
    kasten.tabIndex = 0; kasten.setAttribute('role', 'group');
    [ende, punkte, rahmenU, kasten, plus, leisteA, leisteU, linie].forEach(e => ebene.append(e));
    ende.hidden = rahmenU.hidden = leisteA.hidden = leisteU.hidden = linie.hidden = true;

    /* ---------- Lage ---------- */
    const box = id => { const b = M && M.el && M.el[id]; return b && b[2] > 1 && b[3] > 1 ? b : null; };       // Höhe 0: nicht zu sehen
    const rand = b => Math.max(18, Math.min(48, b[2] * 0.06));               // Breite des Streifens links und rechts, der Spalten macht
    // Orte, an denen Elemente liegen: {liste, eltern, spalte}
    const wurzel = () => ({liste: h.folie().elemente, eltern: null});
    const innen = el => el.kinder ? [{liste: el.kinder, eltern: el}] : (el.spalten || []).map((s, i) => ({liste: s.elemente, eltern: el, spalte: i}));
    const orte = (o, out) => { out.push(o); o.liste.forEach(e => innen(e).forEach(x => orte(x, out))); return out; };
    // Rechteck einer Spalte; meldet der Rahmen keines, werden die Spalten gleich breit angenommen
    function spalte(el, i) {
      const s = M && M.sp && M.sp[el.id], b = box(el.id), n = el.spalten.length;
      if (s && s.length === n) return s[i];
      return b && [b[0] + b[2] / n * i, b[1], b[2] / n, b[3]];
    }
    // Elemente, die untereinander stehen (der Countdown hängt frei oben rechts)
    const fluss = o => o.liste.map((e, i) => ({e, i, b: box(e.id)})).filter(x => x.b && x.e.typ !== 'countdown');
    function bereich(o) {
      if (o.eltern) { const b = o.eltern.spalten ? spalte(o.eltern, o.spalte) : box(o.eltern.id); return b && (o.eltern.spalten ? b : [b[0] + 14, b[1], b[2] - 28, b[3]]); }
      const f = fluss(o), w = ebene.clientWidth;
      if (!f.length) return [w * 0.04, 0, w * 0.92, ebene.clientHeight];
      const x = Math.min(...f.map(q => q.b[0])), r = Math.max(...f.map(q => q.b[0] + q.b[2]));
      return [x, 0, r - x, ebene.clientHeight];
    }
    // Stellen zwischen den Elementen eines Orts: {liste, i, eltern, linie: [x, y, Breite, 0], nach, vor}
    function luecken(o) {
      const r = bereich(o); if (!r) return [];
      const f = fluss(o), stelle = (i, y, nach, vor) => ({liste: o.liste, i, eltern: o.eltern, linie: [r[0], y, r[2], 0], nach, vor});
      if (!f.length) return [stelle(o.liste.length, o.eltern ? r[1] + r[3] / 2 : Math.min(r[3] / 2, 200))];
      const out = [stelle(f[0].i, Math.max(3, f[0].b[1] - 6), null, f[0].e.id)];
      f.slice(1).forEach((x, k) => out.push(stelle(x.i, (f[k].b[1] + f[k].b[3] + x.b[1]) / 2, f[k].e.id, x.e.id)));
      const l = f[f.length - 1]; out.push(stelle(l.i + 1, l.b[1] + l.b[3] + 6, l.e.id, null));
      return out;
    }
    const teile = el => [el, ...innen(el).flatMap(o => o.liste.flatMap(teile))];

    function zielBei(x, y, typ, el, ohneSeite) {
      if (!M) return null;
      const eigen = new Set(el ? teile(el).map(e => e.id) : []);
      const in_ = (b, dx, dy) => b && x >= b[0] - dx && x <= b[0] + b[2] + dx && y >= b[1] + dy && y <= b[1] + b[3] - dy;
      if (!ohneSeite && typ !== 'spalten' && typ !== 'countdown') { const s = seite(x, y, el, eigen); if (s) return s; }
      let o = wurzel();
      for (;;) {
        const c = o.liste.find(e => (e.kinder || e.spalten) && !eigen.has(e.id) && h.darfIn(typ, e) && in_(box(e.id), e.spalten ? 60 : 0, e.spalten ? 0 : 8));
        if (!c) break;
        if (c.kinder) { o = {liste: c.kinder, eltern: c}; continue; }
        let s = 0, weit = Infinity;
        c.spalten.forEach((_, i) => { const b = spalte(c, i), d = Math.max(b[0] - x, x - b[0] - b[2], 0); if (d < weit) { weit = d; s = i; } });
        o = {liste: c.spalten[s].elemente, eltern: c, spalte: s};
      }
      return luecken(o).reduce((a, l) => !a || Math.abs(l.linie[1] - y) < Math.abs(a.linie[1] - y) ? l : a, null);
    }
    const kante = (x, b) => x > b[0] - 40 && x < b[0] + rand(b) ? 0 : x > b[0] + b[2] - rand(b) && x < b[0] + b[2] + 40 ? 1 : -1;      // 0 links, 1 rechts
    // Linker oder rechter Rand eines Elements → zwei Spalten, bei zwei Spalten eine dritte
    function seite(x, y, el, eigen) {
      for (const e of h.folie().elemente) {
        const b = box(e.id); if (!b || eigen.has(e.id) || e.typ === 'countdown' || y < b[1] || y > b[1] + b[3]) continue;
        const senkrecht = (px, s) => ({seite: e.id, s, linie: [px, b[1], 0, b[3]]});
        if (!e.spalten) {
          const s = kante(x, b); if (s < 0) continue;
          return senkrecht(b[0] + s * b[2], s);
        }
        const allein = el ? e.spalten.findIndex(s => s.elemente.length === 1 && s.elemente[0] === el) : -1, n = e.spalten.length;
        if (n - (allein >= 0 ? 1 : 0) >= 3) continue;
        const sp = e.spalten.map((_, i) => spalte(e, i)), w = rand(sp[0]);
        let s = -1, px = 0;
        if (x < sp[0][0] + w) { s = 0; px = sp[0][0]; } else if (x > sp[n - 1][0] + sp[n - 1][2] - w) { s = n; px = sp[n - 1][0] + sp[n - 1][2]; }
        else sp.some((c, i) => fluss({liste: e.spalten[i].elemente}).some(q => {                                  // Rand eines Elements in der Spalte
          const k = eigen.has(q.e.id) || y < q.b[1] || y > q.b[1] + q.b[3] || x < c[0] || x > c[0] + c[2] ? -1 : kante(x, q.b); if (k < 0) return false;
          s = i + k; px = q.b[0] + k * q.b[2]; return true;
        }));
        if (s < 0) for (let i = 1; i < n; i++) { const m = (sp[i - 1][0] + sp[i - 1][2] + sp[i][0]) / 2; if (Math.abs(x - m) < Math.max(10, (sp[i][0] - sp[i - 1][0] - sp[i - 1][2]) / 2)) { s = i; px = m; } }
        if (s < 0 || (allein >= 0 && (s === allein || s === allein + 1))) continue;
        return senkrecht(px, s);
      }
      return null;
    }
    const imRahmen = (x, y) => { const r = ebene.getBoundingClientRect(); return [x - r.left, y - r.top]; };
    function zeigeLinie(z) {
      linie.hidden = !z; if (!z) return;
      const [x, y, b, ho] = z.linie; linie.classList.toggle('senkrecht', !!ho);
      if (ho) setze(linie, x - 2, y, 4, ho); else setze(linie, x, y - 2, b, 4);
    }

    /* ---------- Zeichnen ---------- */
    const nameVon = el => el.typ === 'spalten' ? el.spalten.length + ' Spalten' : namen[el.typ] || el.typ;
    const knopf = (tun, bild, text) => `<button type="button" tabindex="-1" data-tun="${tun}" title="${text}" aria-label="${text}">${ik(bild)}</button>`;
    function malLeiste(l, el, b) {
      l.hidden = !b; if (!b) { l.dataset.id = ''; l.dataset.art = ''; return; }
      const eltern = h.finde(el.id).eltern, art = [el.id, el.typ, eltern && eltern.id].join();
      if (l.dataset.art !== art) {
        l.dataset.art = art; l.dataset.id = el.id;
        const n = nameVon(el);
        l.innerHTML = `<span class="griff" data-tun="griff" title="${n} verschieben (Alt+↑ ↓)" aria-hidden="true">${ik('griff')}</span>` + (hatFormular(el) ? knopf('form', 'form', n + ' bearbeiten (Eingabe)') : '') +
          (eltern ? knopf('eltern', 'eltern', nameVon(eltern) + ' auswählen (Esc)') : '') + knopf('weg', 'weg', n + ' löschen (Alt+D)');
      }
      const w = l.offsetWidth, innenOben = b[1] < 27;
      setze(l, Math.max(2, Math.min(b[0] + (b[2] > 2 * w + 60 ? rand(b) + 6 : 0), ebene.clientWidth - w - 2)), innenOben ? Math.max(1, b[1] - 4) : b[1] - 25);
    }
    function malRahmen(r, b, el) {
      r.classList.toggle('ohne', !b);
      if (b) setze(r, b[0] - 5, b[1] - 3, b[2] + 10, b[3] + 6); else setze(r, 0, 0, 0, 0);
      if (el) r.dataset.id = el.id; else delete r.dataset.id;
    }
    function zeichne() {
      const an = h.an() && !!M; ebene.hidden = !h.an();
      if (z && z.an) return;
      const elA = h.aktiv() && (h.finde(h.aktiv()) || {}).el, elU = U && U !== h.aktiv() && (h.finde(U) || {}).el, bA = an && elA && box(elA.id), bU = an && elU && box(elU.id);
      malRahmen(kasten, bA, elA); kasten.classList.toggle('schreibt', !!h.feld());
      kasten.setAttribute('aria-label', elA ? `${nameVon(elA)}, Element ${h.lesefolge().indexOf(elA) + 1} von ${h.lesefolge().length}. Eingabe bearbeitet, Entf löscht` : 'Elemente der Folie');
      rahmenU.hidden = !bU; if (bU) malRahmen(rahmenU, bU, elU);
      malLeiste(leisteA, elA, bA); malLeiste(leisteU, elU, bU);
      malPlus(an, elU || elA); malPunkte(an);
      ende.hidden = !an || !(M.hoehe > M.ende + 2); if (!ende.hidden) setze(ende, 0, M.ende);
    }
    let stellen = [];
    function malPlus(an, el) {
      stellen = [];
      if (an) orte(wurzel(), []).forEach(o => {
        const l = luecken(o);
        if (!fluss(o).length) stellen.push(...l.slice(0, 1).map(x => Object.assign(x, {immer: true})));                    // leere Spalte, leere Folie
        else if (el && o.liste.includes(el)) stellen.push(...l.filter(x => x.nach === el.id || x.vor === el.id));
      });
      const html = stellen.map((s, i) => `<button type="button" tabindex="-1" class="eb-plus${s.immer ? ' immer' : ''}" data-i="${i}" title="Baustein hier einfügen" aria-label="Baustein hier einfügen">+</button>`).join('');
      if (plus.dataset.html !== html) { plus.innerHTML = html; plus.dataset.html = html; }
      stellen.forEach((s, i) => setze(plus.children[i], s.linie[0] + s.linie[2] / 2 - 9, Math.max(0, Math.min(s.linie[1] - 9, ebene.clientHeight - 19))));
    }
    // Nummern für Alt (links) und Schritte der Einblendung (rechts)
    function malPunkte(an) {
      const w = ebene.clientWidth;
      const nr = h.nummern(), text = n => n.split('').join(' ');
      punkte.innerHTML = !an ? '' : nr.map(({el, nr: n}) => { const b = box(el.id); return b ? `<span class="nr" data-nr="${n}" data-id="${el.id}" style="left:${Math.max(1, b[0] - 14)}px;top:${Math.max(1, b[1] - 9)}px">${text(n)}</span>` : ''; }).join('') +
        h.schritte().map(s => { const b = box(s.id), t = s.bis > s.von ? s.von + '–' + s.bis : s.von; return b ? `<span class="schritt" title="erscheint als Schritt ${t}" style="right:${Math.max(1, w - b[0] - b[2] - 8)}px;top:${Math.max(1, b[1] - 8)}px">${t}</span>` : ''; }).join('');
      // Elemente ohne sichtbare Fläche (Kommentar, Stil): Knöpfe neben der Schrittanzeige
      const ohne = !an ? [] : nr.filter(({el}) => !box(el.id));
      h.unsichtbar.innerHTML = ohne.map(({el, nr: n}) => `<button class="btn" type="button" data-id="${el.id}" title="Auf der Folie nicht zu sehen"><span class="nr" data-nr="${n}" data-id="${el.id}">${text(n)}</span>${esc(nameVon(el))} (unsichtbar)</button>`).join('');
    }

    /* ---------- Maus über den Elementen ---------- */
    // Steht die Maus auf einem Knopf der Ebene, kommen aus dem Rahmen noch verspätete Meldungen an, und beim Weg zurück in den Rahmen
    // meldet die Seite kein pointerleave. Deshalb entscheidet die Zeit der Mausbewegung: zeit aus dem Rahmen gegen drauf.
    let drauf = 0;                                                           // letzte Bewegung auf einem Knopf, 0 = nicht dort
    function ueber(id, zeit) {
      if (drauf && !(zeit > drauf || (zeit && Date.now() - drauf > 600))) return;
      drauf = 0;
      if (z || Date.now() - getippt < 400) return;                        // nach dem Tippen schickt der Browser selbst Mausbewegungen
      ebene.classList.remove('tippt');
      if (id === U) { clearTimeout(uTimer); uTimer = null; wartet = U; return; }
      if (uTimer && wartet === id) return;
      clearTimeout(uTimer); wartet = id;
      uTimer = setTimeout(() => { uTimer = null; U = id; zeichne(); }, U ? (id ? 120 : 300) : 0);        // Zeit für den Weg zum Griff
    }
    function tippt() { getippt = Date.now(); ebene.classList.add('tippt'); }
    [leisteU, leisteA, plus].forEach(l => {
      ['pointerover', 'pointermove'].forEach(t => l.addEventListener(t, e => { if (!z && e.target !== plus) { drauf = performance.timeOrigin + e.timeStamp; clearTimeout(uTimer); uTimer = null; wartet = U; } }));
      l.addEventListener('pointerleave', () => { if (!drauf) return; drauf = 0; if (!z) ueber(null); });
    });
    ebene.addEventListener('mousedown', e => { if (e.target !== kasten) e.preventDefault(); });          // der Cursor bleibt im Text
    ebene.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.i) return h.plus(stellen[+b.dataset.i]);
      const id = b.closest('.eb-knoepfe').dataset.id, t = b.dataset.tun;
      if (t === 'form') h.bearbeite(id); else if (t === 'weg') h.loesche(id); else if (t === 'eltern') h.waehle(h.finde(id).eltern.id);
    });
    plus.addEventListener('mouseover', e => { const b = e.target.closest('button'); if (b && !z) zeigeLinie(stellen[+b.dataset.i]); });
    plus.addEventListener('mouseout', () => { if (!z) zeigeLinie(null); });
    kasten.addEventListener('focus', () => { if (!h.aktiv() && h.an()) { const e = h.lesefolge()[0]; if (e) h.waehle(e.id); } });
    h.unsichtbar.addEventListener('click', e => { const b = e.target.closest('button'); if (b) h.bearbeite(b.dataset.id); });

    /* ---------- Verschieben ---------- */
    let z = null, fahne = null;                                              // {id, el, pid, griff, x, y, an, ziel}
    [leisteA, leisteU].forEach(l => {
      l.addEventListener('pointerdown', e => {
        const g = e.target.closest('.griff'); if (!g || e.button || z) return;
        // Der Rahmen läuft in einem eigenen Prozess und schluckt die Maus trotz Pointer Capture, wenn er sie bekommen kann:
        // deshalb ist er ab jetzt gesperrt (Klasse greift). Kein preventDefault hier, sonst greift das Capture nicht.
        g.setPointerCapture(e.pointerId); document.body.classList.add('greift');
        z = {id: l.dataset.id, el: h.finde(l.dataset.id).el, pid: e.pointerId, griff: g, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, an: false, ziel: null};
      });
      l.addEventListener('pointermove', e => {
        if (!z || e.pointerId !== z.pid) return;
        z.x = e.clientX; z.y = e.clientY;
        if (!z.an) { if (Math.hypot(z.x - z.x0, z.y - z.y0) < 5) return; beginne(); }
        zeigeZiel();
      });
      l.addEventListener('pointerup', e => {
        if (!z || e.pointerId !== z.pid) return;
        const {id, an, ziel} = z; schluss();
        if (!an) h.waehle(id); else if (ziel) h.versetze(id, ziel);
      });
      l.addEventListener('pointercancel', () => abbrechen());
      l.addEventListener('lostpointercapture', () => abbrechen());
    });
    function beginne() {
      z.an = true; formZu(); document.body.classList.add('verschiebt');
      const b = box(z.id); rahmenU.hidden = false; malRahmen(rahmenU, b, z.el); rahmenU.classList.add('weg');
      fahne = neu('eb-fahne'); fahne.textContent = nameVon(z.el); document.body.append(fahne);
      requestAnimationFrame(rolleMit);
    }
    function zeigeZiel() {
      setze(fahne, Math.min(z.x + 14, innerWidth - fahne.offsetWidth - 4), Math.min(z.y + 12, innerHeight - fahne.offsetHeight - 4));
      const r = buehne.getBoundingClientRect(), drin = z.x > r.left - 40 && z.x < r.right + 40 && z.y > r.top - 40 && z.y < r.bottom + 40;
      z.ziel = drin ? zielBei(...imRahmen(z.x, z.y), z.el.typ, z.el) : null; zeigeLinie(z.ziel);
    }
    function rolleMit() {                                                    // lange Folien laufen am Rand mit
      if (!z || !z.an) return;
      const r = buehne.getBoundingClientRect(), o = r.top + 44 - z.y, u = z.y - r.bottom + 44, d = o > 0 ? -o : u > 0 ? u : 0, vor = buehne.scrollTop;
      if (d) { buehne.scrollTop += Math.sign(d) * Math.min(16, 2 + Math.abs(d) / 4); if (buehne.scrollTop !== vor) zeigeZiel(); }
      requestAnimationFrame(rolleMit);
    }
    function schluss() {
      const {griff, pid} = z; z = null;
      try { griff.releasePointerCapture(pid); } catch (e) {}
      document.body.classList.remove('verschiebt', 'greift'); rahmenU.classList.remove('weg'); if (fahne) fahne.remove(); fahne = null; zeigeLinie(null); U = null; zeichne();
    }
    function abbrechen() { if (!z) return false; const an = z.an; schluss(); return an; }

    function rolle(wen) {
      const b = Array.isArray(wen) ? wen : box(wen) && [box(wen)[1] - 26, box(wen)[1] + box(wen)[3] + 8]; if (!b) return;
      const o = buehne.scrollTop, hoch = buehne.clientHeight;
      if (b[1] - b[0] > hoch - 16 && b[0] < o + hoch - 60 && b[1] > o + 60) return;                                // höher als die Bühne und schon zu sehen
      if (b[0] < o + 4 || b[1] - b[0] > hoch - 16) buehne.scrollTop = Math.max(0, b[0] - 8); else if (b[1] > o + hoch - 8) buehne.scrollTop = b[1] - hoch + 16;
    }

    /* ---------- Formulare ---------- */
    let form = null, formId = null;
    const hatFormular = el => !!el && FORMULARE.includes(el.typ);
    const bildQuelle = q => h.bild(q) ? `<img src="${h.bild(q)}" alt="">` : /^(https?|data):/.test(q || '') ? 'Bild aus dem Netz' : 'Bild fehlt';
    function werte(el) {
      const d = el.daten || {};
      return {titel: d.titel, alt: d.alt, hoehe: parseInt(d.hoehe, 10) || '', begriffe: (d.begriffe || []).join('\n'), zeit: d.zeit, ton: d.ton !== false, klasse: d.klasse === 'KLASSE_ANPASSEN' ? '' : d.klasse,
        gruppen: (d.namen && d.namen.length) || d.gruppen || '', namen: (d.namen || []).join('\n'), text: el.text};
    }
    function formHtml(el) {
      const zeile = (text, feld) => `<label><span>${text}</span>${feld}</label>`, ein = (teil, mehr) => `<input class="feld" data-teil="${teil}" ${mehr || ''}>`;
      switch (el.typ) {
        // Die Überschrift schreibt man auf der Folie. Fehlt sie ganz, gibt es dort nichts zum Anklicken.
        case 'auftrag': return ((el.daten || {}).titel ? '' : zeile('Überschrift', ein('titel', 'placeholder="ohne Überschrift"'))) +
          `<div class="zeile"><span>Sozialform</span><span class="seg" role="group" aria-label="Sozialform">${SOZIAL.map(([w, t]) => `<button type="button" data-sozial="${w}">${t}</button>`).join('')}</span></div>`;
        case 'bild': return '<div class="bildfeld"><span class="thumb"></span><button class="btn" type="button" data-tun="bildwahl">Anderes Bild …</button></div>' +
          zeile('Beschreibung', ein('alt')) + zeile('Höhe', ein('hoehe', `type="number" min="40" max="1080" step="20" placeholder="wie Bild"`) + `<small>Folie: ${h.hoehe()}</small>`);
        case 'wortspeicher': return zeile('Titel', ein('titel')) + zeile('Begriffe', '<textarea class="feld" rows="5" data-teil="begriffe" placeholder="ein Begriff je Zeile"></textarea>');
        case 'countdown': return zeile('Zeit', ein('zeit', 'placeholder="10, 7:30 oder 5,5" inputmode="text"') + '<small>Minuten</small>') + '<label><span></span><span><input type="checkbox" data-teil="ton"> Signalton</span></label>';
        case 'gruppen': return zeile('Klasse', ein('klasse', 'placeholder="z. B. 9a"')) + zeile('Gruppen', ein('gruppen', 'type="number" min="2" max="20"') + '<button class="btn" type="button" data-tun="mischen">Neu mischen</button>') +
          zeile('Themen', '<textarea class="feld" rows="4" data-teil="namen" placeholder="ein Thema je Zeile, sonst Gruppe 1, 2 …"></textarea>');
        default: return `<label class="ganz"><span>Quelltext</span><textarea class="feld" rows="12" data-teil="text" spellcheck="false" wrap="off"></textarea></label>`;
      }
    }
    const formEl = () => { const f = formId && h.finde(formId); return f && f.el; };
    // Felder aus dem Satz füllen; das Feld mit dem Cursor nur, wenn der Wert nicht schon passt
    function fuelle(ausser) {
      const el = formEl(); if (!el) return formZu();
      const w = werte(el);
      $$('[data-teil]', form).forEach(f => {
        if (f === ausser) return; f.classList.remove('falsch');
        if (f.type === 'checkbox') f.checked = w[f.dataset.teil]; else if (f.value !== String(w[f.dataset.teil] ?? '')) f.value = w[f.dataset.teil] ?? '';
      });
      $$('[data-sozial]', form).forEach(b => { const an = b.dataset.sozial === ((el.daten || {}).sozialform || ''); b.classList.toggle('an', an); b.setAttribute('aria-pressed', an); });
      const t = form.querySelector('.thumb'); if (t) t.innerHTML = bildQuelle(el.daten.quelle);
    }
    function formular(id) {
      const el = (h.finde(id) || {}).el; if (!hatFormular(el)) return;
      formZu(); formId = id;
      form = neu('formular ' + el.typ); form.setAttribute('role', 'dialog'); form.setAttribute('aria-label', nameVon(el));
      form.innerHTML = `<div class="fkopf"><b>${nameVon(el)}</b><button type="button" class="mini" data-tun="zu" title="Schließen (Esc)" aria-label="Schließen">${ik('zu')}</button></div><div class="fform">${formHtml(el)}</div>`;
      document.body.append(form); fuelle(); platziere();
      form.addEventListener('input', e => eingabe(e.target));
      form.addEventListener('focusout', e => fertig(e.target));
      form.addEventListener('click', e => {
        const b = e.target.closest('button'), x = formEl(); if (!b || !x) return;
        if (b.dataset.sozial != null) { h.aendere(() => { x.daten = Object.assign({}, x.daten, {sozialform: b.dataset.sozial}); K.geaendert(x); }); fuelle(); }
        else if (b.dataset.tun === 'zu') schliesse();
        else if (b.dataset.tun === 'mischen') h.aendere(() => { x.daten.seed = 1 + Math.floor(Math.random() * 9999); K.geaendert(x); });
        else if (b.dataset.tun === 'bildwahl') h.bildwahl(x.id);
      });
      const f = form.querySelector('[data-teil]') || form.querySelector('[data-sozial].an') || form.querySelector('[data-sozial]'); f.focus(); if (f.select && f.tagName === 'INPUT') f.select(); else if (el.typ === 'html') f.setSelectionRange(0, 0);
    }
    // Neben, unter oder über das Element, immer ganz im Fenster
    function platziere() {
      if (!form) return;
      const b = box(formId), e = ebene.getBoundingClientRect(), s = buehne.getBoundingClientRect(), w = form.offsetWidth, ho = form.offsetHeight, W = innerWidth, H = innerHeight;
      let x = s.right - w - 12, y = s.bottom - ho - 12;
      if (b) {
        const l = e.left + b[0], o = Math.max(s.top, e.top + b[1]), r = l + b[2], u = Math.min(s.bottom, e.top + b[1] + b[3]);
        if (r + 12 + w <= W - 8) { x = r + 12; y = o; } else if (l - 12 - w >= 8) { x = l - 12 - w; y = o; }
        else { x = l + (b[2] - w) / 2; y = u + 10 + ho <= H - 8 ? u + 10 : o - 34 - ho >= 8 ? o - 34 - ho : H - ho - 8; if (y === H - ho - 8) x = r - w - 8; }
      }
      setze(form, Math.max(8, Math.min(x, W - w - 8)), Math.max(8, Math.min(y, H - ho - 8)));
    }
    function formZu() { if (!form) return; const f = form; fertig(document.activeElement); form = null; formId = null; f.remove(); }
    const schliesse = () => { const id = formId; formZu(); h.waehle(id); };
    function eingabe(t) {
      const el = formEl(), teil = t.dataset.teil; if (!el || !teil) return;
      const d = el.daten = el.daten || {}, zeilen = () => t.value.split('\n').map(q => q.trim()).filter(Boolean), falsch = x => { t.classList.toggle('falsch', x); return x; };
      if (teil === 'text') el.text = t.value;
      else if (teil === 'begriffe') d.begriffe = zeilen();
      else if (teil === 'namen') { const q = zeilen(); if (q.length) { d.namen = q; d.gruppen = q.length; } else delete d.namen; fuelle(t); }
      else if (teil === 'gruppen') {
        const n = parseInt(t.value, 10); if (falsch(!(n > 0 && n <= 60))) return;
        d.gruppen = n;
        if (d.namen && d.namen.length !== n) { while (d.namen.length < n) d.namen.push('Gruppe ' + (d.namen.length + 1)); d.namen.length = n; }
        fuelle(t);
      }
      else if (teil === 'klasse') d.klasse = t.value.trim() || 'KLASSE_ANPASSEN';
      else if (teil === 'zeit') { const neu_ = K.zeitLesen(t.value); if (falsch(!neu_) || neu_ === d.zeit) return; d.zeit = neu_; }
      else if (teil === 'hoehe') { const n = parseInt(t.value, 10); d.hoehe = n > 0 ? n : null; }
      else if (teil === 'ton') d.ton = t.checked;
      else d[teil] = t.value;
      h.getippt(el);
    }
    // Feld verlassen: „5,5“ wird zu 5:30, bei ungültiger Eingabe gilt wieder der alte Wert
    function fertig(t) { const el = formEl(); if (el && t && t.dataset && /^(zeit|gruppen)$/.test(t.dataset.teil)) { t.classList.remove('falsch'); t.value = werte(el)[t.dataset.teil]; } }
    // Tasten im Formular; true = erledigt
    function formTaste(e) {
      if (!form || !form.contains(document.activeElement)) return false;
      const a = document.activeElement;
      if (e.key === 'Escape' || (e.key === 'Enter' && a.tagName === 'INPUT' && a.type !== 'checkbox')) { schliesse(); return true; }
      if (e.key === 'Tab') {
        const l = $$('input,textarea,button', form).filter(x => x.dataset.tun !== 'zu').concat($$('[data-tun=zu]', form)), i = l.indexOf(a) + (e.shiftKey ? -1 : 1);
        const n = l[(i + l.length) % l.length]; n.focus(); if (n.tagName === 'INPUT' && n.type !== 'checkbox') n.select(); return true;
      }
      return false;
    }
    document.addEventListener('mousedown', e => { if (form && !form.contains(e.target) && !e.target.closest('#leiste,#dlg,.ebene,.menue,#unsichtbar')) formZu(); });
    window.addEventListener('resize', () => { zeichne(); platziere(); });

    return {
      ebene, zeichne, ueber, tippt, zielBei, imRahmen, linie: zeigeLinie, rolle, abbrechen, zieht: () => !!z, formular, formZu, formOffen: () => formId, formNeu: () => { if (form) fuelle(); }, formTaste, hatFormular, box,
      fokus: () => kasten.focus({preventScroll: true}),
      masse(n) { M = n && Object.assign({}, n, {ende: n.ende || Infinity}); if (!M) { clearTimeout(uTimer); uTimer = null; U = null; } if (z && z.an) zeigeZiel(); else zeichne(); }
    };
  };
})();
