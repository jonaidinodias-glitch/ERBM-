/* Évolud – 📑 DOE automatique : le Dossier des Ouvrages Exécutés de chaque logement, prêt dès que la VTS est faite
   Conçu et développé par Saïd OUFQIR – fait par Saïd (Évolud v6.89, 14/12/2026)
   Module autonome : ne modifie aucune donnée d'Évolud (lecture seule) ; il fabrique des PDF et peut les déposer dans le Drive.
   Sources :
   - logements et VTS : la carte d'Évolud (window.EvoludCarte.donnees() : état « vts » = VTS faite, adresse, scénario, VTE, VTS) ;
   - prestations réalisées : les tâches d'Évolud terminées (DB.taches : prest, statut terminee / gamma) ;
   - documents, dans le Google Drive, lus par le robot Google « ERBM_DALUX » version 1.2 (même adresse, même clé) :
       DOE_Fiches/<produit>/*.pdf     fiches techniques, un sous-dossier par produit (Trappe 60x60, Trappe 30x30, Porte entree,
                                      Porte BS, Menuiserie PVC, Rampe garde-corps, Bloc porte isolant, Isolant souffle, Isolant rampants, VMC)
       DOE_Attestations/*.pdf         attestations, PV d'essais (ex. « VMC 96 Chili Bruay.pdf »), rattachés au logement par l'UG
                                      ou par le n° + la rue écrits dans le nom du fichier
       DOE_Generes/                   les DOE fabriqués y sont déposés (DOE_UG_<ug>_<adresse>.pdf)
   PDF fabriqué : page de garde, sommaire, prestations réalisées, attestations et essais, fiches techniques des produits posés,
   pied de page « DOE – UG – adresse – page n / N ». Bibliothèque PDF : pdf-lib 1.17.1 (MIT), embarquée (pdf-lib.min.js), hors ligne.
   Accès : bouton « 📑 DOE » (en-tête, avec le nombre de DOE à préparer), carte « 📑 DOE » dans la fiche logement, #/doe.
   API : window.EvoludDOE.open(), .preparer(ug), .aPreparer()
*/
(function () {
  'use strict';
  if (window.EvoludDOE) return;
  var VERSION = 'doe-1.0 (Évolud v6.89)';
  var BASE = (function () { try { var c = document.currentScript && document.currentScript.src; return c ? c.replace(/[^\/]*$/, '') : ''; } catch (e) { return ''; } })();   // pdf-lib.min.js est cherché à côté de doe.js
  var K_CFG = 'evolud_doe_robot_v1', K_FAIT = 'evolud_doe_faits_v1', K_VU = 'evolud_doe_vts_vues_v1', K_ENT = 'evolud_doe_entete_v1';
  var PRODUITS = [   // prestation Évolud → produit (= sous-dossier de DOE_Fiches)
    { p: 'Trappe 30x30', re: /trappe[^]*30|30\s*[x×]\s*30/i },
    { p: 'Trappe 60x60', re: /trappe/i, sauf: /30\s*[x×]\s*30/i },
    { p: 'Porte BS', re: /porte\s*b\.?s\b/i },
    { p: 'Porte entree', re: /porte[^]*entr[ée]e|porte d.entr/i },
    { p: 'Bloc porte isolant', re: /bloc[\s-]*porte/i },
    { p: 'Menuiserie PVC', re: /menuiser|fen[eê]tre|ch[aâ]ssis|porte[\s-]*fen/i },
    { p: 'Rampe garde-corps', re: /rampe|garde[\s-]*corps|main[\s-]*courante/i },
    { p: 'Isolant souffle', re: /souffl|^combles?\b|isolation des combles/i },
    { p: 'Isolant rampants', re: /rampant/i },
    { p: 'VMC', re: /\bvm[cr]\b/i }
  ];

  // ---------- outils
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nrm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  function frDate(d) { if (!d) return ''; var s = String(d).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split('-').reverse().join('/') : String(d); }
  function t(m) { try { if (typeof toast === 'function') return toast(m); } catch (e) { } console.log(m); }
  function cfg() { var c = lsGet(K_CFG, null); if (c && c.url) return c; var d = lsGet('erbm_dalux_auto_cfg', null); return d && d.url ? d : { url: '', cle: '' }; }   // même robot que l'ERBM si déjà réglé sur cet appareil

  function robot(action, dossier, extra) {
    var c = cfg();
    if (!c.url) return Promise.reject(new Error('robot Google non réglé (⚙️ dans l\'écran DOE)'));
    return fetch(c.url, { method: 'POST', body: JSON.stringify(Object.assign({ action: action, cle: c.cle, dossier: dossier }, extra || {})) })
      .then(function (r) { if (!r.ok) throw new Error('robot : erreur ' + r.status); return r.json(); })
      .then(function (j) { if (!j || !j.ok) throw new Error((j && j.error) || 'réponse du robot illisible'); if (j.dossier && j.dossier !== dossier) throw new Error('le robot Google n\'est pas à jour : collez la version 1.2 du script (voir LIS_MOI)'); return j; });
  }
  function octets(b64) { var bin = atob(b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function b64(u8) { var s = '', CH = 0x8000; for (var i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH)); return btoa(s); }

  // ---------- données Évolud
  function logements() { try { return (window.EvoludCarte && EvoludCarte.donnees()) || []; } catch (e) { return []; } }
  function prestations(ug) {
    var out = {}, u = String(ug);
    try {
      Object.values((typeof DB !== 'undefined' && DB.taches) || {}).forEach(function (x) {
        if (!x || x.deleted || String(x.ug) !== u || ['terminee', 'gamma'].indexOf(x.statut) < 0) return;
        var p = String(x.prest || x.type || x.titre || 'Prestation').trim(), o = out[p] = out[p] || { prest: p, n: 0, d: '', ent: '' };
        o.n++; var d = String(x.fin || x.doneAt || x.dateFin || x.updatedAt || '').slice(0, 10); if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d > o.d) o.d = d;
        else if (typeof x.updatedAt === 'number') { var dd = new Date(x.updatedAt).toISOString().slice(0, 10); if (dd > o.d) o.d = dd; }
        if (x.ent || x.entreprise) o.ent = x.ent || x.entreprise;
      });
    } catch (e) { }
    return Object.keys(out).map(function (k) { return out[k]; }).sort(function (a, b) { return a.prest.localeCompare(b.prest); });
  }
  function produitsDe(prests) {
    var P = {};
    prests.forEach(function (x) { PRODUITS.forEach(function (r) { if (r.re.test(x.prest) && !(r.sauf && r.sauf.test(x.prest))) P[r.p] = 1; }); });
    return Object.keys(P);
  }
  function logementDe(ug) { var u = String(ug), r = null; logements().forEach(function (o) { if (String(o.ug) === u) r = o; }); return r; }
  function adrCle(o) { var m = /^\s*(\d+)\s*(bis|ter|[a-z])?\b[\s,]*(.*)$/i.exec(String(o && o.a || '')); if (!m) return null; var mots = nrm(m[3]).split(' ').filter(function (w) { return w.length > 2 && ['rue', 'avenue', 'boulevard', 'place', 'allee', 'chemin', 'impasse', 'cite', 'des', 'les', 'del', 'du', 'de', 'la', 'le'].indexOf(w) < 0; }); return { num: m[1], mots: mots }; }
  function attestationsDe(o, fichiers) {
    var ug = String(o.ug), k = adrCle(o);
    return fichiers.filter(function (f) {
      var n = ' ' + nrm(f.nom.replace(/\.pdf$/i, '')) + ' ';
      if (n.indexOf(' ' + ug + ' ') >= 0) return true;
      if (!k || !k.mots.length) return false;
      return n.indexOf(' ' + k.num + ' ') >= 0 && k.mots.some(function (w) { return n.indexOf(' ' + w + ' ') >= 0; });
    });
  }
  function faits() { return lsGet(K_FAIT, {}); }
  function aPreparer() { var F = faits(); return logements().filter(function (o) { return o.s === 'vts' && !F[o.ug]; }); }

  // ---------- bibliothèque Drive (gardée 5 min)
  var BIB = null;
  function bibliotheque(force) {
    if (BIB && !force && Date.now() - BIB.t < 5 * 60 * 1000) return Promise.resolve(BIB);
    return Promise.all([robot('arbre', 'DOE_Fiches'), robot('liste', 'DOE_Attestations'), robot('liste', 'DOE_Generes').catch(function () { return { fichiers: [] }; })])
      .then(function (r) {
        var fiches = {}; (r[0].sous || []).forEach(function (d) { fiches[d.nom] = d.fichiers || []; });
        BIB = { t: Date.now(), fiches: fiches, att: r[1].fichiers || [], gen: r[2].fichiers || [] };
        // DOE déjà déposés dans le Drive (autre appareil) → marqués faits
        var F = faits(), maj = false; BIB.gen.forEach(function (f) { var m = /^DOE_UG_(\d{5,7})_/.exec(f.nom); if (m && !F[m[1]]) { F[m[1]] = { date: String(f.modif || '').slice(0, 10), drive: 1 }; maj = true; } });
        if (maj) { lsSet(K_FAIT, F); majBouton(); }
        return BIB;
      });
  }
  function dossierProduit(p) {   // tolère « Porte d'entrée », « porte entree », etc.
    if (!BIB) return null; var k = nrm(p), best = null;
    Object.keys(BIB.fiches).forEach(function (n) { var m = nrm(n); if (m === k) best = n; else if (!best && (m.indexOf(k) >= 0 || k.indexOf(m) >= 0)) best = n; });
    return best;
  }

  // ---------- pdf-lib (embarqué, chargé à la demande)
  var PL = null;
  function pdfLib() {
    if (window.PDFLib) return Promise.resolve(window.PDFLib);
    if (PL) return PL;
    PL = new Promise(function (ok, ko) {
      var s = document.createElement('script'); s.src = BASE + 'pdf-lib.min.js';
      s.onload = function () { window.PDFLib ? ok(window.PDFLib) : ko(new Error('pdf-lib illisible')); };
      s.onerror = function () { PL = null; ko(new Error('pdf-lib.min.js introuvable (à mettre à côté de index.html)')); };
      document.head.appendChild(s);
    });
    return PL;
  }
  function win(s) {   // texte compatible avec la police PDF standard (WinAnsi)
    return String(s == null ? '' : s).replace(/[×]/g, 'x').replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"').replace(/[–—−]/g, '-').replace(/…/g, '...')
      .replace(/[   ]/g, ' ').replace(/[≤]/g, '<=').replace(/[≥]/g, '>=').replace(/[^\x20-\x7e -ÿŒœ€•]/g, '');
  }

  // ---------- fabrication du DOE
  function entete() { return Object.assign({ mo: 'Maisons & Cités', ent: 'Bouygues Bâtiment Nord-Est (BBNE) – groupement Évolud (GDS, ISOWECK)', op: 'Évolud – réhabilitation de logements' }, lsGet(K_ENT, {})); }
  function fabriquer(o, choix, suivi) {
    suivi = suivi || function () { };
    var E = entete(), prests = prestations(o.ug);
    return pdfLib().then(function (L) {
      var PDFDocument = L.PDFDocument, rgb = L.rgb, SF = L.StandardFonts;
      return PDFDocument.create().then(function (doc) {
        return Promise.all([doc.embedFont(SF.Helvetica), doc.embedFont(SF.HelveticaBold)]).then(function (F) {
          var fn = F[0], fb = F[1], A4 = [595.28, 841.89], BLEU = rgb(0.12, 0.22, 0.39), GRIS = rgb(0.4, 0.44, 0.5), sections = [], manques = [];
          function page() { return doc.addPage(A4); }
          function txt(pg, s, x, y, size, bold, col) { pg.drawText(win(s), { x: x, y: y, size: size || 11, font: bold ? fb : fn, color: col || rgb(0.08, 0.12, 0.18) }); }
          function couper(s, size, w, bold) { var mots = win(s).split(' '), l = '', out = []; mots.forEach(function (m) { var e = l ? l + ' ' + m : m; if ((bold ? fb : fn).widthOfTextAtSize(e, size) > w && l) { out.push(l); l = m; } else l = e; }); if (l) out.push(l); return out; }
          function intercalaire(titre, sous) {
            var pg = page(); pg.drawRectangle({ x: 0, y: 0, width: A4[0], height: A4[1], color: rgb(0.95, 0.96, 0.98) });
            pg.drawRectangle({ x: 50, y: 430, width: 6, height: 90, color: BLEU });
            txt(pg, titre, 70, 490, 26, true, BLEU); couper(sous || '', 12, 450).forEach(function (l, i) { txt(pg, l, 70, 462 - i * 16, 12, false, GRIS); });
            return pg;
          }
          // 1) page de garde
          var g = page();
          g.drawRectangle({ x: 0, y: 641, width: A4[0], height: 201, color: BLEU });
          txt(g, 'DOSSIER DES OUVRAGES EXÉCUTÉS', 50, 770, 22, true, rgb(1, 1, 1));
          txt(g, 'DOE – logement UG ' + o.ug, 50, 738, 16, false, rgb(0.85, 0.9, 1));
          txt(g, E.op, 50, 712, 11, false, rgb(0.85, 0.9, 1));
          var y = 590;
          [['Logement', 'UG ' + o.ug], ['Adresse', (o.a || '') + (o.v ? ', ' + o.v : '')], ['Maître d\'ouvrage', E.mo], ['Entreprise', E.ent],
           ['Scénario', String(o.p || o.sc || '')], ['VTE', frDate(o.vte)], ['VTS (réception)', frDate(o.vts)], ['DOE établi le', new Date().toLocaleDateString('fr-FR')]]
            .forEach(function (r) { if (!r[1]) return; txt(g, r[0], 50, y, 11, true, GRIS); couper(r[1], 12, 330).forEach(function (l, i) { txt(g, l, 210, y - i * 15, 12); }); y -= 30 + Math.max(0, couper(r[1], 12, 330).length - 1) * 15; });
          // 2) prestations réalisées
          var pp = page(), yy = 780; sections.push({ t: 'Prestations réalisées', p: doc.getPageCount() });
          txt(pp, 'Prestations réalisées', 50, yy, 18, true, BLEU); yy -= 30;
          txt(pp, 'Prestation', 50, yy, 10, true, GRIS); txt(pp, 'Qté', 360, yy, 10, true, GRIS); txt(pp, 'Terminée le', 410, yy, 10, true, GRIS); yy -= 8;
          pp.drawLine({ start: { x: 50, y: yy }, end: { x: 545, y: yy }, thickness: 0.6, color: GRIS }); yy -= 16;
          if (!prests.length) { txt(pp, 'Aucune tâche terminée trouvée dans Évolud pour ce logement.', 50, yy, 11, false, GRIS); yy -= 16; }
          prests.forEach(function (x) {
            if (yy < 70) { pp = page(); yy = 790; }
            var lignes = couper(x.prest + (x.ent ? ' (' + x.ent + ')' : ''), 11, 300);
            lignes.forEach(function (l, i) { txt(pp, l, 50, yy - i * 14, 11); });
            txt(pp, String(x.n), 360, yy, 11); txt(pp, frDate(x.d), 410, yy, 11); yy -= 14 * lignes.length + 6;
          });
          // 3) documents : attestations puis fiches techniques
          var docs = [];
          if (choix.att.length) docs.push({ inter: ['Attestations et essais', choix.att.length + ' document(s) : ' + choix.att.map(function (f) { return f.nom.replace(/\.pdf$/i, ''); }).join(', ')], liste: choix.att, sec: 'Attestations et essais' });
          choix.prod.forEach(function (p) { docs.push({ inter: ['Fiche technique – ' + p.nom, p.fichiers.length ? p.fichiers.map(function (f) { return f.nom.replace(/\.pdf$/i, ''); }).join(', ') : 'Fiche à fournir'], liste: p.fichiers, sec: 'Fiche technique – ' + p.nom }); });
          (choix.extra || []).forEach(function (f) { docs.push({ inter: ['Document joint', f.nom], liste: [f], sec: 'Document joint – ' + f.nom.replace(/\.pdf$/i, '') }); });
          var total = docs.reduce(function (s, d) { return s + d.liste.length; }, 0), n = 0, ch = Promise.resolve();
          docs.forEach(function (d) {
            ch = ch.then(function () {
              intercalaire(d.inter[0], d.inter[1]); sections.push({ t: d.sec, p: doc.getPageCount() });
              var c2 = Promise.resolve();
              d.liste.forEach(function (f) {
                c2 = c2.then(function () {
                  n++; suivi('Ajout ' + n + '/' + total + ' : ' + f.nom);
                  var src = f.octets ? Promise.resolve({ b: f.octets }) : robot('pdf', f.dossier, { id: f.id }).then(function (r) { return { b: octets(r.b64) }; });
                  return src.then(function (r) { return PDFDocument.load(r.b, { ignoreEncryption: true }); })
                    .then(function (src) { return doc.copyPages(src, src.getPageIndices()); })
                    .then(function (pgs) { pgs.forEach(function (p) { doc.addPage(p); }); })
                    .catch(function (e) { manques.push(f.nom); var pg = page(); txt(pg, 'Document illisible ou introuvable : ' + f.nom, 50, 780, 12, true, rgb(0.7, 0.15, 0.12)); txt(pg, String(e && e.message || e).slice(0, 90), 50, 760, 10, false, GRIS); });
                });
              });
              return c2;
            });
          });
          return ch.then(function () {
            // 4) sommaire (inséré en page 2 → les numéros de page suivants avancent de 1)
            var som = doc.insertPage(1, A4), ys = 780;
            txt(som, 'Sommaire', 50, ys, 18, true, BLEU); ys -= 34;
            sections.forEach(function (s) {
              if (ys < 60) return;
              var lib = couper(s.t, 11, 400)[0], num = String(s.p + 1), w = fn.widthOfTextAtSize(num, 11);
              txt(som, lib, 50, ys, 11); som.drawLine({ start: { x: 55 + fn.widthOfTextAtSize(lib, 11), y: ys + 3 }, end: { x: 540 - w, y: ys + 3 }, thickness: 0.4, color: rgb(0.75, 0.78, 0.82), dashArray: [1, 3] });
              txt(som, num, 545 - w, ys, 11); ys -= 20;
            });
            // 5) pied de page partout
            var N = doc.getPageCount(), pied = 'DOE – UG ' + o.ug + ' – ' + (o.a || '') + (o.v ? ', ' + o.v : '');
            doc.getPages().forEach(function (pg, i) {
              // pied de page en bas de la page TELLE QU'ELLE S'AFFICHE (les scans sont souvent tournés de 90°)
              var sz = pg.getSize(), W = sz.width, H = sz.height, s = win(pied).slice(0, 90) + '   ·   page ' + (i + 1) + ' / ' + N, deg = L.degrees;
              var r = ((pg.getRotation().angle % 360) + 360) % 360;
              var P = r === 90 ? { rect: [W - 20, 0, 20, H], x: W - 7, y: 30, a: 90 } : r === 180 ? { rect: [0, H - 20, W, 20], x: W - 30, y: H - 7, a: 180 } : r === 270 ? { rect: [0, 0, 20, H], x: 7, y: H - 30, a: 270 } : { rect: [0, 0, W, 20], x: 30, y: 7, a: 0 };
              pg.drawRectangle({ x: P.rect[0], y: P.rect[1], width: P.rect[2], height: P.rect[3], color: rgb(1, 1, 1), opacity: 0.85 });
              pg.drawText(s, { x: P.x, y: P.y, size: 8, font: fn, color: GRIS, rotate: deg(P.a) });
            });
            doc.setTitle(win('DOE UG ' + o.ug + ' – ' + (o.a || ''))); doc.setAuthor('Évolud – Saïd OUFQIR'); doc.setCreator(VERSION);
            return doc.save().then(function (b) { return { bytes: b, pages: N, manques: manques, nom: 'DOE_UG_' + o.ug + '_' + nrm(o.a || '').replace(/ /g, '-').slice(0, 50) + '.pdf' }; });
          });
        });
      });
    });
  }
  function choixAuto(o) {
    var prod = produitsDe(prestations(o.ug)).map(function (p) { var d = dossierProduit(p); return { nom: p, dossier: d, fichiers: d ? BIB.fiches[d].map(function (f) { return Object.assign({ dossier: 'DOE_Fiches' }, f); }) : [] }; });
    var att = attestationsDe(o, BIB.att).map(function (f) { return Object.assign({ dossier: 'DOE_Attestations' }, f); });
    return { prod: prod, att: att, extra: [] };
  }
  function marquer(o, r, drive) { var F = faits(); F[o.ug] = { date: new Date().toISOString().slice(0, 10), pages: r.pages, drive: drive ? 1 : 0, manques: r.manques.length }; lsSet(K_FAIT, F); majBouton(); }
  function telecharger(r) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([r.bytes], { type: 'application/pdf' })); a.download = r.nom;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  function deposer(r) { return robot('deposer', 'DOE_Generes', { nom: r.nom, b64: b64(r.bytes) }); }

  // ---------- écran : préparation d'un logement
  function preparer(ug) {
    var o = logementDe(ug); if (!o) return t('Logement ' + ug + ' introuvable dans Évolud');
    var d = dlg('📑 DOE – UG ' + esc(o.ug), '<p class="edoe-n">Lecture de la bibliothèque du Drive…</p>');
    bibliotheque().then(function () {
      var C = choixAuto(o), prests = prestations(o.ug), libres = Object.keys(BIB.fiches).filter(function (n) { return !C.prod.some(function (p) { return p.dossier === n; }); });
      var h = '<p class="edoe-ad"><b>' + esc(o.a || '') + (o.v ? ', ' + esc(o.v) : '') + '</b><br>' + esc(o.s === 'vts' ? 'VTS faite le ' + frDate(o.vts) : '⚠️ VTS pas encore faite : DOE provisoire') + '</p>'
        + '<h4>Prestations réalisées (' + prests.length + ')</h4>' + (prests.length ? '<ul class="edoe-l">' + prests.map(function (x) { return '<li>' + esc(x.prest) + ' <small>×' + x.n + (x.d ? ' · ' + frDate(x.d) : '') + '</small></li>'; }).join('') + '</ul>' : '<p class="edoe-w">Aucune tâche terminée dans Évolud.</p>')
        + '<h4>Attestations et essais trouvés (' + C.att.length + ')</h4>' + (C.att.length ? C.att.map(function (f, i) { return '<label class="edoe-c"><input type="checkbox" data-att="' + i + '" checked> ' + esc(f.nom) + '</label>'; }).join('') : '<p class="edoe-w">Aucune attestation dans DOE_Attestations avec l\'UG ' + esc(o.ug) + ' ou « ' + esc(o.a || '') + ' » dans son nom.</p>')
        + '<h4>Fiches techniques</h4>' + C.prod.map(function (p, i) { return '<label class="edoe-c"><input type="checkbox" data-prod="' + i + '" checked> <b>' + esc(p.nom) + '</b> ' + (p.fichiers.length ? '<small>' + p.fichiers.length + ' fiche(s)</small>' : '<small class="edoe-w">⚠️ aucune fiche dans DOE_Fiches/' + esc(p.nom) + '</small>') + '</label>'; }).join('')
        + (libres.length ? '<details><summary>Ajouter d\'autres fiches (' + libres.length + ' produit(s))</summary>' + libres.map(function (n) { return '<label class="edoe-c"><input type="checkbox" data-lib="' + esc(n) + '"> ' + esc(n) + ' <small>' + BIB.fiches[n].length + ' fiche(s)</small></label>'; }).join('') + '</details>' : '')
        + '<h4>Autres documents (PDF de ce PC / téléphone)</h4><input type="file" id="edoeX" accept="application/pdf" multiple>'
        + '<div class="edoe-b"><button class="b btn" id="edoeGo">📑 Fabriquer le DOE (PDF)</button></div><p class="edoe-n" id="edoeMsg"></p>';
      corps(d, h);
      d.querySelector('#edoeGo').onclick = function () {
        var ch = { att: C.att.filter(function (f, i) { return d.querySelector('[data-att="' + i + '"]').checked; }), prod: C.prod.filter(function (p, i) { return d.querySelector('[data-prod="' + i + '"]').checked; }), extra: [] };
        [].forEach.call(d.querySelectorAll('[data-lib]:checked'), function (x) { var n = x.dataset.lib; ch.prod.push({ nom: n, dossier: n, fichiers: BIB.fiches[n].map(function (f) { return Object.assign({ dossier: 'DOE_Fiches' }, f); }) }); });
        var fx = d.querySelector('#edoeX').files, lect = [].map.call(fx, function (f) { return f.arrayBuffer().then(function (b) { return { nom: f.name, octets: new Uint8Array(b) }; }); });
        var msg = d.querySelector('#edoeMsg'), bt = this; bt.disabled = true;
        Promise.all(lect).then(function (X) { ch.extra = X; return fabriquer(o, ch, function (m) { msg.textContent = m; }); }).then(function (r) {
          msg.innerHTML = '✅ DOE prêt : ' + r.pages + ' pages' + (r.manques.length ? ' · <span class="edoe-w">' + r.manques.length + ' document(s) illisible(s)</span>' : '') + '.';
          var b = document.createElement('div'); b.className = 'edoe-b';
          b.innerHTML = '<button class="b btn" data-dl>⬇ Télécharger</button>' + (navigator.canShare ? '<button class="b btn" data-sh>Partager</button>' : '') + '<button class="b btn" data-dr>☁️ Déposer dans le Drive (DOE_Generes)</button>';
          msg.after(b); telecharger(r); marquer(o, r, false);
          b.querySelector('[data-dl]').onclick = function () { telecharger(r); };
          var sh = b.querySelector('[data-sh]'); if (sh) sh.onclick = function () { var f = new File([r.bytes], r.nom, { type: 'application/pdf' }); if (navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: r.nom }).catch(function () { }); };
          b.querySelector('[data-dr]').onclick = function () { var x = this; x.disabled = true; x.textContent = 'Dépôt…'; deposer(r).then(function () { x.textContent = '✅ Déposé dans le Drive'; marquer(o, r, true); }).catch(function (e) { x.disabled = false; x.textContent = '☁️ Réessayer le dépôt'; msg.textContent = 'Dépôt impossible : ' + (e.message || e); }); };
        }).catch(function (e) { msg.textContent = '❌ ' + (e.message || e); }).then(function () { bt.disabled = false; });
      };
    }).catch(function (e) { corps(d, '<p class="edoe-w">❌ ' + esc(e.message || e) + '</p><p class="edoe-n">Vérifiez le réglage du robot (⚙️ dans l\'écran DOE) et que le script Google est en version 1.2.</p>'); });
  }

  // ---------- écran : liste des DOE
  function open() {
    var d = dlg('📑 DOE des logements', '<p class="edoe-n">Chargement…</p>', true);
    var rendre = function () {
      var L = logements().filter(function (o) { return o.s === 'vts' || o.s === 'vtp'; }).sort(function (a, b) { return String(b.vts || '').localeCompare(String(a.vts || '')); }), F = faits();
      var A = L.filter(function (o) { return o.s === 'vts' && !F[o.ug]; });
      var h = '<div class="edoe-k"><div><b>' + A.length + '</b><span>DOE à préparer (VTS faite)</span></div><div><b>' + L.filter(function (o) { return F[o.ug]; }).length + '</b><span>DOE faits</span></div><div><b>' + L.filter(function (o) { return o.s === 'vtp'; }).length + '</b><span>VTS programmées</span></div></div>'
        + '<div class="edoe-b"><button class="b btn" id="edoeAll"' + (A.length ? '' : ' disabled') + '>📑 Préparer les ' + A.length + ' DOE manquants (et les déposer dans le Drive)</button><button class="b btn" id="edoeCfg">⚙️ Robot / en-tête</button><button class="b btn" id="edoeBib">📚 Bibliothèque</button></div><p class="edoe-n" id="edoeMsg2"></p>'
        + (L.length ? '<ul class="edoe-t">' + L.map(function (o) {
          var f = F[o.ug];
          return '<li><div><b>UG ' + esc(o.ug) + '</b> · ' + esc(o.a || '') + (o.v ? ', ' + esc(o.v) : '') + '<br><small>' + (o.s === 'vts' ? 'VTS faite le ' + frDate(o.vts) : 'VTS programmée le ' + frDate(o.vts)) + ' · '
            + (f ? '✅ DOE fait le ' + frDate(f.date) + (f.drive ? ' (Drive)' : '') + (f.manques ? ' · ' + f.manques + ' doc. illisible(s)' : '') : (o.s === 'vts' ? '<span class="edoe-w">DOE à préparer</span>' : 'DOE après la VTS')) + '</small></div>'
            + '<button class="b btn" data-ug="' + esc(o.ug) + '">' + (f ? 'Refaire' : 'Préparer') + '</button></li>';
        }).join('') + '</ul>' : '<p class="edoe-n">Aucun logement avec VTS faite ou programmée (ou données pas encore chargées : ouvrez une fois la carte d\'Évolud).</p>')
        + '<p class="edoe-n">' + VERSION + ' · conçu et développé par Saïd OUFQIR</p>';
      corps(d, h);
      d.querySelectorAll('[data-ug]').forEach(function (b) { b.onclick = function () { fermerDlg(d); preparer(b.dataset.ug); }; });
      d.querySelector('#edoeCfg').onclick = reglages;
      d.querySelector('#edoeBib').onclick = function () { fermerDlg(d); bibliothequeEcran(); };
      var all = d.querySelector('#edoeAll'); if (all) all.onclick = function () { lot(A, d.querySelector('#edoeMsg2'), all, rendre); };
    };
    rendre();
    if (cfg().url) bibliotheque().then(rendre).catch(function () { });
  }
  function lot(A, msg, bt, fin) {
    bt.disabled = true; var ok = 0, ko = [], i = 0;
    bibliotheque(true).then(function () {
      var ch = Promise.resolve();
      A.forEach(function (o) {
        ch = ch.then(function () {
          i++; msg.textContent = 'DOE ' + i + '/' + A.length + ' : UG ' + o.ug + '…';
          return fabriquer(o, choixAuto(o), function (m) { msg.textContent = 'DOE ' + i + '/' + A.length + ' (UG ' + o.ug + ') – ' + m; })
            .then(function (r) { return deposer(r).then(function () { marquer(o, r, true); ok++; }); })
            .catch(function (e) { ko.push('UG ' + o.ug + ' : ' + (e.message || e)); });
        });
      });
      return ch;
    }).then(function () { msg.textContent = '✅ ' + ok + ' DOE fabriqué(s) et déposé(s) dans le Drive (DOE_Generes)' + (ko.length ? ' · ❌ ' + ko.join(' ; ') : ''); bt.disabled = false; if (fin) setTimeout(fin, 2500); })
      .catch(function (e) { msg.textContent = '❌ ' + (e.message || e); bt.disabled = false; });
  }
  function bibliothequeEcran() {
    var d = dlg('📚 Bibliothèque du DOE (Drive)', '<p class="edoe-n">Lecture…</p>');
    bibliotheque(true).then(function () {
      var h = '<h4>Fiches techniques – DOE_Fiches</h4><ul class="edoe-l">' + PRODUITS.map(function (r) { var n = dossierProduit(r.p), f = n ? BIB.fiches[n] : []; return '<li><b>' + esc(r.p) + '</b> : ' + (f.length ? f.map(function (x) { return esc(x.nom); }).join(', ') : '<span class="edoe-w">aucune fiche' + (n ? '' : ' (sous-dossier absent)') + '</span>') + '</li>'; }).join('')
        + Object.keys(BIB.fiches).filter(function (n) { return !PRODUITS.some(function (r) { return dossierProduit(r.p) === n; }); }).map(function (n) { return '<li><b>' + esc(n) + '</b> (ajouté à la main) : ' + BIB.fiches[n].length + ' fiche(s)</li>'; }).join('') + '</ul>'
        + '<h4>Attestations – DOE_Attestations (' + BIB.att.length + ')</h4>' + (BIB.att.length ? '<ul class="edoe-l">' + BIB.att.slice(0, 200).map(function (f) { return '<li>' + esc(f.nom) + '</li>'; }).join('') + '</ul>' : '<p class="edoe-w">Vide. Mettez-y les PV et attestations, avec l\'UG ou « n° + rue » dans le nom (ex. « VMC 96 Chili Bruay.pdf »).</p>')
        + '<p class="edoe-n">Règle de rattachement : la prestation terminée dans Évolud choisit le produit (ex. « Création trappes BP » → Trappe 60x60, « Trappes 30x30 » → Trappe 30x30, « Porte BS » → Porte BS, « Menuiseries » → Menuiserie PVC, « Garde-corps » → Rampe garde-corps, « Soufflage » → Isolant souffle, « Rampant » → Isolant rampants, « VMC » → VMC).</p>';
      corps(d, h);
    }).catch(function (e) { corps(d, '<p class="edoe-w">❌ ' + esc(e.message || e) + '</p>'); });
  }
  function reglages() {
    var c = cfg(), E = entete(), d = dlg('⚙️ DOE – robot Google et en-tête',
      '<label>Adresse du robot (script Google « ERBM_DALUX », version 1.2)<input id="edoeU" inputmode="url" value="' + esc(c.url) + '" placeholder="https://script.google.com/macros/s/…/exec"></label>'
      + '<label>Clé du robot<input id="edoeK" value="' + esc(c.cle) + '"></label>'
      + '<label>Maître d\'ouvrage<input id="edoeMo" value="' + esc(E.mo) + '"></label><label>Entreprise<input id="edoeEn" value="' + esc(E.ent) + '"></label><label>Opération<input id="edoeOp" value="' + esc(E.op) + '"></label>'
      + '<div class="edoe-b"><button class="b btn" id="edoeT">Tester</button><button class="b btn" id="edoeS">Enregistrer</button></div><p class="edoe-n" id="edoeR"></p>');
    var lire = function () { return { url: d.querySelector('#edoeU').value.trim(), cle: d.querySelector('#edoeK').value.trim() }; };
    d.querySelector('#edoeT').onclick = function () { var r = d.querySelector('#edoeR'); lsSet(K_CFG, lire()); r.textContent = 'Test…'; BIB = null; bibliotheque(true).then(function (B) { r.textContent = '✅ Robot joignable · ' + Object.keys(B.fiches).length + ' produit(s), ' + B.att.length + ' attestation(s), ' + B.gen.length + ' DOE déposé(s).'; }).catch(function (e) { r.textContent = '❌ ' + (e.message || e); }); };
    d.querySelector('#edoeS').onclick = function () { lsSet(K_CFG, lire()); lsSet(K_ENT, { mo: d.querySelector('#edoeMo').value.trim(), ent: d.querySelector('#edoeEn').value.trim(), op: d.querySelector('#edoeOp').value.trim() }); BIB = null; fermerDlg(d); t('Réglages DOE enregistrés'); };
  }

  // ---------- fenêtres
  function dlg(titre, html, large) {
    var d = document.createElement('div'); d.className = 'edoe-dlg';
    d.innerHTML = '<div class="edoe-box' + (large ? ' lg' : '') + '" role="dialog" aria-label="' + esc(titre.replace(/<[^>]+>/g, '')) + '"><div class="edoe-h"><h3>' + titre + '</h3><button class="b btn" data-x aria-label="Fermer">✕</button></div><div class="edoe-c0"></div></div>';
    document.body.appendChild(d); corps(d, html);
    d.querySelector('[data-x]').onclick = function () { fermerDlg(d); };
    d.addEventListener('click', function (e) { if (e.target === d) fermerDlg(d); });
    return d;
  }
  function corps(d, h) { d.querySelector('.edoe-c0').innerHTML = h; }
  function fermerDlg(d) { d.remove(); if (location.hash === '#/doe') history.replaceState(null, '', location.pathname + '#/home'); }

  // ---------- accès : bouton en-tête (avec le nombre de DOE à préparer) + carte dans la fiche logement
  function majBouton() {
    var b = document.getElementById('edoeTop'); if (!b) return;
    var n = 0; try { n = aPreparer().length; } catch (e) { }
    var h = '📑' + (n ? '<span>' + (n > 99 ? '99+' : n) + '</span>' : ''); if (b.innerHTML === h) return;   // pas de boucle avec l'observateur
    b.innerHTML = h; b.title = n ? n + ' DOE à préparer (VTS faite)' : 'DOE des logements'; b.setAttribute('aria-label', b.title);
  }
  var minu = 0;
  function poser() {
    if (!document.getElementById('edoeTop')) {
      var sync = document.getElementById('btnSync'), b = document.createElement('button'); b.id = 'edoeTop'; b.type = 'button'; b.onclick = open;
      if (sync && sync.parentNode) { b.className = (sync.className || 'btn') + ' edoe-top'; sync.parentNode.insertBefore(b, sync); } else { b.className = 'edoe-fab'; document.body.appendChild(b); }
      majBouton();
    }
    var m = /^#\/logement\/(\d{5,7})/.exec(location.hash), app = document.getElementById('app');
    if (m && app && !document.getElementById('doeC')) {
      var o = logementDe(m[1]), F = faits()[m[1]];
      var c = document.createElement('div'); c.className = 'card'; c.id = 'doeC';
      c.innerHTML = '<h3>📑 DOE du logement</h3><p class="small">' + (o && o.s === 'vts' ? (F ? '✅ DOE fait le ' + frDate(F.date) + (F.drive ? ' (déposé dans le Drive)' : '') : 'VTS faite le ' + frDate(o.vts) + ' : le DOE est à préparer.') : 'Le DOE sera à préparer dès que la VTS sera faite (DOE provisoire possible).') + '</p>'
        + '<button class="btn" type="button" id="doeGo">📑 ' + (F ? 'Refaire le DOE' : 'Préparer le DOE') + '</button>';
      var ref = document.getElementById('dgaC'); if (ref && ref.parentNode === app) ref.after(c); else app.appendChild(c);
      c.querySelector('#doeGo').onclick = function () { preparer(m[1]); };
    }
    clearTimeout(minu); minu = setTimeout(majBouton, 800);
  }
  // nouvelles VTS depuis la dernière ouverture → bandeau
  function nouvelles() {
    var vues = lsGet(K_VU, null), L = aPreparer(), ids = L.map(function (o) { return o.ug; });
    if (vues === null) { lsSet(K_VU, ids); return; }     // première fois : pas d'alerte pour l'historique
    var nv = ids.filter(function (u) { return vues.indexOf(u) < 0; });
    lsSet(K_VU, Array.from(new Set(vues.concat(ids))));
    if (!nv.length || document.getElementById('edoeBand')) return;
    var b = document.createElement('div'); b.id = 'edoeBand'; b.setAttribute('role', 'status');
    b.innerHTML = '<span>📑 ' + nv.length + ' nouvelle(s) VTS : DOE à préparer</span><button class="btn" id="edoeBG">Préparer</button><button class="btn" id="edoeBN">Plus tard</button>';
    document.body.appendChild(b);
    document.getElementById('edoeBG').onclick = function () { b.remove(); open(); };
    document.getElementById('edoeBN').onclick = function () { b.remove(); };
  }

  var CSS = '.edoe-dlg{position:fixed;inset:0;background:rgba(5,15,30,.55);z-index:9998;display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:12px}'
    + '.edoe-box{background:#fff;color:#14202e;border-radius:14px;width:100%;max-width:640px;padding:14px 16px 18px;box-shadow:0 12px 40px rgba(0,0,0,.35);font-size:15px}.edoe-box.lg{max-width:900px}'
    + '.edoe-h{display:flex;justify-content:space-between;align-items:center;gap:8px}.edoe-h h3{margin:0;font-size:19px}.edoe-h .b{min-width:44px;min-height:44px}'
    + '.edoe-box h4{margin:16px 0 6px;font-size:15px;color:#1F3864}.edoe-box label{display:block;font-weight:600;font-size:14px;margin:10px 0}'
    + '.edoe-box input:not([type=checkbox]):not([type=file]){display:block;width:100%;box-sizing:border-box;margin-top:4px;font-size:16px;padding:9px;border:1px solid #c9d2dc;border-radius:8px}'
    + '.edoe-c{display:flex!important;gap:8px;align-items:center;font-weight:400!important;margin:6px 0!important;min-height:32px}.edoe-c input{width:20px;height:20px}'
    + '.edoe-l{margin:0;padding-left:18px}.edoe-l li{margin:3px 0}.edoe-l small{color:#667}.edoe-w{color:#b56f00}.edoe-n{font-size:12.5px;color:#667}.edoe-ad{background:#f3f6fa;border-radius:10px;padding:8px 10px}'
    + '.edoe-b{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 4px}.edoe-b .btn{min-height:44px}'
    + '.edoe-k{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px}.edoe-k div{border:1px solid #dde3ea;border-left:5px solid #1F3864;border-radius:10px;padding:8px}.edoe-k b{display:block;font-size:26px}.edoe-k span{font-size:12.5px;color:#556}'
    + '.edoe-t{list-style:none;margin:8px 0;padding:0}.edoe-t li{display:flex;justify-content:space-between;align-items:center;gap:10px;border-top:1px solid #eef1f4;padding:8px 2px}.edoe-t small{color:#556}.edoe-t .btn{min-height:40px;flex:none}'
    + '.edoe-top{position:relative}.edoe-top span,.edoe-fab span{position:absolute;top:-6px;right:-6px;background:#d93a2f;color:#fff;font:700 11px/18px system-ui,sans-serif;min-width:18px;height:18px;border-radius:9px;padding:0 4px;box-sizing:border-box}'
    + '.edoe-fab{position:fixed;left:14px;bottom:calc(140px + env(safe-area-inset-bottom));width:52px;height:52px;border-radius:50%;border:0;background:#1F3864;color:#fff;font-size:22px;box-shadow:0 4px 14px rgba(0,0,0,.3);z-index:900;cursor:pointer}'
    + '#edoeBand{position:fixed;left:50%;transform:translateX(-50%);top:calc(10px + env(safe-area-inset-top));z-index:9997;background:#1F3864;color:#fff;border-radius:12px;padding:8px 10px 8px 14px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;box-shadow:0 6px 24px rgba(0,0,0,.35);max-width:calc(100% - 20px)}#edoeBand .btn{min-height:40px}';
  function init() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    poser(); new MutationObserver(poser).observe(document.body, { childList: true, subtree: true });
    addEventListener('hashchange', function () { if (location.hash === '#/doe') open(); });
    if (location.hash === '#/doe') setTimeout(open, 1500);
    setTimeout(nouvelles, 6000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.EvoludDOE = { open: open, preparer: preparer, aPreparer: aPreparer, fabriquer: fabriquer, version: VERSION };
})();
