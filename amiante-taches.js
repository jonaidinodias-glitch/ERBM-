/* Évolud · ERBM – ☢️ Analyse amiante TÂCHE PAR TÂCHE + 📤 demandes de diag complémentaire
   Conçu et développé par Saïd OUFQIR – fait par Saïd (ERBM 2026.12.5, 14/12/2026)
   Module autonome. Il LIT les logements et le diag amiante déjà importé (l.diag : matériaux amiantés, zones non visitées)
   et croise chaque travail prévu avec l'endroit précis où il se fait (pièce + mur / sol / plafond / menuiserie / conduit…).
   Sources des travaux : tâches du planning intervenants (non « Non prévu »), lignes de la fiche travaux (BPU),
   provisions relevées en VTE (pièce + code BPU), éléments de curage (élément + localisation).
   Résultat par travail : ☣️ amiante (mode opératoire SS3/SS4) · 🔴 zone non diagnostiquée (diag complémentaire)
   · 🟠 à vérifier · ✔ couvert sans amiante · ⚪ sans règle.
   Seule écriture : quand on prépare l'envoi au client, la date de demande est notée dans le logement (l.dgc) pour
   ne pas redemander deux fois la même zone. Rien d'autre n'est modifié.
   HYPOTHÈSE (à valider par Saïd) : le fichier de diags ERBM ne liste pas les sondages un par un ; « couvert » veut dire
   « pièce visitée par le diagnostiqueur et aucun matériau amianté de cette famille dans cette pièce ».
   API : window.ErbmAmiante.open(id?), .analyse(l), .demandes(opts)
*/
(function () {
  'use strict';
  if (window.ErbmAmiante) return;
  var VERSION = 'amiante-taches 1.0 (ERBM 2026.12.5)';
  var HK = function () { return window.ERBM_HOOK || {}; };

  // ---------- outils
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function sans(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function jourLocal(d) { var x = new Date(d); if (isNaN(x)) return ''; return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  function jourDe(v) { if (!v) return ''; var s = String(v); return /^\d{4}-\d{2}-\d{2}/.test(s) && s.length <= 10 ? s.slice(0, 10) : jourLocal(s); }
  function auj() { return jourLocal(new Date()); }
  function frDate(j) { if (!j) return ''; var x = new Date(j + 'T12:00:00'); return isNaN(x) ? j : x.toLocaleDateString('fr-FR'); }
  function t(m) { try { if (typeof toast === 'function') return toast(m); } catch (e) { } }
  function dire(m) { try { if (typeof info === 'function') return info(m); } catch (e) { } alert(m); }
  function logements() { try { return HK().logArr ? HK().logArr() : []; } catch (e) { return []; } }
  function nomLog(l) { return ['UG ' + (l.ug || '?'), l.num ? 'N° ' + l.num : '', l.adresse || ''].filter(Boolean).join(' · '); }

  // ---------- pièces (codes courts) et familles de matériaux / ouvrages
  var PIECES = [
    ['CAVE', /\b(cave|sous[- ]?sol|soupirail|vide sanitaire)\b/],
    ['COMB', /\b(combles?|grenier|rampants?)\b/],
    ['CUI', /\bcuisine\b/],
    ['SDB', /\b(salle d.?eau|salle de bains?|sdb|sde)\b/],
    ['WC', /\b(wc|toilettes?)\b/],
    ['SEJ', /\b(sejour|salon|salle a manger)\b/],
    ['CH', /\b(chambres?|ch ?\d)\b/],
    ['ENT', /\b(entree|hall|sas)\b/],
    ['CIRC', /\b(escaliers?|palier|degagement|couloir|circulation|marches?)\b/],
    ['ANX', /\b(garage|annexe|cellier|buanderie|remise|appentis|debarras)\b/],
    ['EXT', /\b(exterieur|facade|toiture|jardin|cour|pignon)\b/]
  ];
  var LIB_PIECE = { CAVE: 'Cave', COMB: 'Combles', CUI: 'Cuisine', SDB: 'Salle d\'eau', WC: 'WC', SEJ: 'Séjour', CH: 'Chambres', ENT: 'Entrée', CIRC: 'Escalier / dégagement', ANX: 'Annexe / garage', EXT: 'Extérieur / toiture' };
  var FAM = [
    ['sol', /\b(sols?|dalles? de sol|dalle vinyle|vinyle|thermoplastique|linoleum|lino|ragreage|parquet|revetement de sol|colle de sol|chape)\b/],
    ['plafond', /\b(plafonds?|faux[- ]?plafond|staff|sous[- ]face|trappes?|isolation|isolants?|soufflage|laine|rampants?)\b/],
    ['faience', /\b(faiences?|carreaux? muraux|colle de carrelage|colle faience)\b/],
    ['mur', /\b(murs?|cloisons?|doublages?|trappes?|isolation|isolants?|enduits?|platre|peintures?|crepi|plaques? de platre|placo|bandes?|parements?|refends?)\b/],
    ['menext', /\b(fenetres?|menuiseries? ext\w*|chassis|appuis?|mastics?|joints? de (vitrage|menuiserie|fenetre)|vitrages?|linteaux?|allege|imposte|volets?|porte[- ]fenetre|tableaux? de fenetre|bloc porte bs|porte bs|porte d.?entree|seuil)\b/],
    ['menint', /\b(portes?|huisseries?|plinthes?|escaliers?|marches?|contremarches?|bati|placards?)\b/],
    ['conduit', /\b(conduits?|gaines?|vmc|ventilation|fibres?[- ]ciment|amiante[- ]ciment|canalisations?|descentes?|evacuations?|tuyaux?|reseaux?|calorifug\w*|flocage|souches?|cheminees?|chaudieres?|radiateurs?|chauffage)\b/],
    ['elec', /\b(tableaux? electrique|tableau elec|disjoncteurs?|compteurs?|fusibles?|platines?|goulottes?|prises?|interrupteurs?|electricite)\b/],
    ['toiture', /\b(toitures?|couvertures?|tuiles?|ardoises?|plaques? ondulees?|rives?|egouts?|faitages?|gouttieres?|cheneaux?|ecran sous toiture)\b/],
    ['structure', /\b(voutains?|dallages?|planchers?|solives?|solivages?|poutres?|hourdis|tremies?|linteau porteur)\b/]
  ];
  var LIB_FAM = { sol: 'sols', plafond: 'plafonds', faience: 'faïence', mur: 'murs / cloisons', menext: 'menuiseries ext. (appuis, joints, mastics)', menint: 'portes / plinthes / escalier', conduit: 'conduits / réseaux / VMC', elec: 'électricité', toiture: 'toiture', structure: 'planchers / voûtains / dallage' };
  function pieces(txt) { var s = sans(txt), o = []; PIECES.forEach(function (p) { if (p[1].test(s)) o.push(p[0]); }); return o; }
  function familles(txt) { var s = sans(txt), o = []; FAM.forEach(function (f) { if (f[1].test(s)) o.push(f[0]); }); return o; }
  function inter(a, b) { return a.filter(function (x) { return b.indexOf(x) >= 0; }); }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }

  // tâches du planning intervenants → familles touchées (+ pièces si limitées). [] = tout le logement
  var REGLES_TK = {
    cons_e: [['elec'], []], cons_g: [['conduit'], []], cons_w: [['conduit'], []],
    curage: [['sol', 'plafond', 'faience', 'mur', 'menint', 'conduit', 'elec', 'structure'], []],
    inc_e: [['mur', 'plafond', 'sol', 'elec'], []], inc_p: [['mur', 'sol', 'conduit', 'faience'], []],
    mext: [['menext', 'mur'], []], placo: [['mur', 'plafond'], []], enduit: [['mur', 'plafond'], []],
    mint: [['menint', 'mur'], []], faience: [['faience', 'mur'], ['SDB', 'CUI', 'WC']], carrel: [['sol', 'structure'], []],
    poncage: [['mur', 'plafond'], []], pein1: [['mur', 'plafond'], []], pein2: [['mur', 'plafond'], []],
    app_p: [['conduit', 'faience'], ['SDB', 'CUI', 'WC']], app_e: [['elec', 'mur'], []], solsoup: [['sol'], []],
    test_v: [['conduit'], []]
  };
  var SANS_RISQUE = ['net1', 'netf', 'mee', 'test_e'];   // nettoyage, essais : aucun matériau touché

  // ---------- liste des travaux d'un logement
  function travaux(l) {
    var out = [], TK = HK().TK || [], tk = l.tk || {};
    TK.forEach(function (x) {
      var s = tk[x.id] || {}; if (s.st === 'np' || SANS_RISQUE.indexOf(x.id) >= 0) return;
      if (l.parcours === 'GR' && !tk[x.id]) return;            // site occupé : seulement les tâches réellement ouvertes
      var r = REGLES_TK[x.id];
      out.push({ src: 'Planning intervenants', lib: x.lib, fams: r ? r[0] : familles(x.lib), pcs: r ? r[1] : pieces(x.lib), fait: s.st === 'ok', ent: s.ent || '' });
    });
    (l.ft || []).forEach(function (f) {
      var txt = (f.d || '') + ' ' + (f.c || '');
      out.push({ src: 'Fiche travaux (BPU)', lib: (f.c ? f.c + ' – ' : '') + (f.d || 'ligne BPU'), fams: familles(txt), pcs: pieces(txt), fait: false });
    });
    (l.prov || []).forEach(function (p) {
      var txt = (p.type || '') + ' ' + (p.d || '') + ' ' + (p.com || '');
      var pc = pieces((p.piece || '') + ' ' + (p.com || '')); if (!pc.length) pc = pieces(p.type || '');
      out.push({ src: 'Provision VTE', lib: (p.type || 'Provision') + (p.piece ? ' · ' + p.piece : ''), fams: familles(txt), pcs: pc, fait: false });
    });
    (l.cur || []).forEach(function (c) {
      if (/conserver|proteger/i.test(sans(c.act))) return;
      var txt = (c.el || '') + ' ' + (c.loc || '');
      out.push({ src: 'Curage (VTE)', lib: (c.act || '') + ' ' + (c.el || '') + (c.loc ? ' · ' + c.loc : ''), fams: familles(c.el || txt), pcs: pieces(c.loc || ''), fait: false });
    });
    return out;
  }

  // ---------- analyse d'un logement
  // niveaux : A amiante · R non diagnostiqué · O à vérifier · W sans règle · G couvert
  var ANNEXES = ['CAVE', 'COMB', 'ANX', 'EXT'];
  var RANG = { A: 4, R: 5, O: 3, W: 2, G: 1 };
  var LIB_NIV = { A: '☣️ Amiante : mode opératoire SS3 / SS4', R: '🔴 Non diagnostiqué : diag complémentaire', O: '🟠 À vérifier', W: '⚪ Sans règle', G: '✔ Couvert, sans amiante' };
  var COUL = { A: '#c0392b', R: '#b3001b', O: '#d97706', W: '#8a94a3', G: '#1f9d55' };

  function analyse(l) {
    var D = l.diag || null, am = (l.vte || {}).am || '', T = travaux(l), res = [];
    var mats = D ? (D.mat || []).map(function (m) { var tx = (m.desc || '') + ' ' + (m.loc || ''); return { m: m, f: familles(tx), p: pieces(m.loc || '') }; }) : [];
    var nvs = D ? (D.nonvis || []).map(function (n) { var s = typeof n === 'string' ? n : (n.loc || n.zone || n.desc || JSON.stringify(n)); return { n: s, f: familles(s), p: pieces(s) }; }) : [];
    T.forEach(function (w) {
      var r = { w: w, niv: 'G', amiante: [], zones: [], note: '' };
      if (!w.fams.length) { r.niv = 'W'; r.note = 'Travail non reconnu : à classer (pièce / mur / sol…)'; res.push(r); return; }
      if (!D) {
        if (/attente/i.test(am) || !am) { r.niv = 'R'; r.zones.push('Repérage amiante avant travaux complet'); r.note = 'Aucun diag amiante analysé pour ce logement'; }
        else { r.niv = 'O'; r.note = 'Diag noté « ' + am + ' » dans la VTE mais pas importé dans l\'appli'; }
        res.push(r); return;
      }
      mats.forEach(function (x) {
        var famOk = inter(w.fams, x.f).length > 0 || (!x.f.length);
        var pcOk = w.pcs.length ? (!x.p.length || inter(w.pcs, x.p).length > 0) : (!x.p.length || x.p.some(function (p) { return ANNEXES.indexOf(p) < 0; }));
        if (famOk && pcOk && (x.f.length || x.p.length)) r.amiante.push(x.m);
      });
      nvs.forEach(function (x) {
        var touche;
        // un travail « tout le logement » ne touche pas les annexes (cave, combles, garage, extérieur) sauf s'il les nomme
        if (x.p.length) touche = (w.pcs.length ? inter(w.pcs, x.p).length > 0 : x.p.some(function (p) { return ANNEXES.indexOf(p) < 0; })) && (!x.f.length || inter(w.fams, x.f).length > 0);
        else if (x.f.length) touche = inter(w.fams, x.f).length > 0;
        else { touche = null; }
        if (touche) r.zones.push(x.n);
        else if (touche === null && r.niv === 'G') { r.niv = 'O'; r.note = 'Zone non visitée « ' + x.n + ' » : lieu non reconnu, à vérifier'; }
      });
      if (r.zones.length) r.niv = 'R';
      else if (r.amiante.length) r.niv = 'A';
      res.push(r);
    });
    var pire = res.reduce(function (a, r) { return RANG[r.niv] > RANG[a] ? r.niv : a; }, 'G');
    var cpt = { A: 0, R: 0, O: 0, W: 0, G: 0 }, nAm = 0; res.forEach(function (r) { cpt[r.niv]++; if (r.amiante.length) nAm++; });
    // zones à demander (regroupées)
    var Z = {}; res.forEach(function (r) { r.zones.forEach(function (z) { (Z[z] = Z[z] || []).push(r.w.lib); }); });
    var dem = Object.keys(Z).map(function (z) { return { zone: z, taches: uniq(Z[z]) }; });
    var deja = (l.dgc && l.dgc.zones) || {};
    dem.forEach(function (d) { d.demandeLe = deja[d.zone] || ''; });
    return { l: l, diag: !!D, dateDiag: D ? D.date || '' : '', res: res, pire: res.length ? pire : null, cpt: cpt, nAm: nAm, dem: dem };
  }

  // ---------- demandes de diag complémentaire
  function dateVte(l) { return jourDe((l.vte || {}).date) || jourDe((l.dalux || {}).importe) || ''; }
  function demandes(o) {
    o = o || {}; var out = [];
    logements().forEach(function (l) {
      var dv = dateVte(l);
      if (o.jour && dv !== o.jour) return;
      if (!o.jour && !dv && !o.tous) return;            // sans VTE : pas encore de travaux connus
      var A = analyse(l);
      var dem = A.dem.filter(function (d) { return o.inclureDeja || !d.demandeLe; });
      if (dem.length) out.push({ l: l, A: A, dem: dem, dv: dv });
    });
    return out;
  }
  function joursVte() {
    var c = {}; logements().forEach(function (l) { var d = dateVte(l); if (d) c[d] = (c[d] || 0) + 1; });
    return Object.keys(c).sort().reverse().slice(0, 60).map(function (d) { return [d, c[d]]; });
  }

  function texteMail(L, jour) {
    var lignes = L.map(function (x) {
      return '• ' + nomLog(x.l) + (x.l.cite ? ' (' + x.l.cite + ')' : '') + '\n' + x.dem.map(function (d) { return '    – ' + d.zone + ' : travaux concernés ' + d.taches.join(', '); }).join('\n');
    }).join('\n');
    return 'Objet : ERBM – demandes de diagnostics amiante complémentaires' + (jour ? ' – VTE du ' + frDate(jour) : '') + '\n\n'
      + 'Bonjour,\n\nÀ la suite des visites techniques' + (jour ? ' du ' + frDate(jour) : '') + ', les travaux prévus touchent des zones non couvertes par le repérage amiante avant travaux.\n'
      + 'Merci de bien vouloir faire réaliser les diagnostics complémentaires suivants avant toute intervention :\n\n' + lignes
      + '\n\nLes travaux de ces zones restent suspendus jusqu\'à réception des rapports.\n\nCordialement,\nSaïd OUFQIR – Bouygues Bâtiment Nord-Est';
  }

  function excel(L, jour) {
    var H = HK(); if (typeof H.xlsxBlob !== 'function' || typeof H.dl !== 'function') return dire('Export Excel indisponible : l\'appli n\'est pas à jour (index.html 2026.12.5).');
    var titre = { v: 'Demandes de diagnostics amiante complémentaires' + (jour ? ' – VTE du ' + frDate(jour) : ''), s: 6 };
    var h = ['Code UG', 'N°', 'Adresse', 'Cité', 'Parcours', 'Date VTE', 'Date diag existant', 'Zone à diagnostiquer', 'Travaux concernés', 'Déjà demandé le'].map(function (v) { return { v: v, s: 2 }; });
    var r1 = [[titre], ['Émis le ' + frDate(auj()) + ' · BBNE · fait par Saïd'], [], h];
    L.forEach(function (x) { x.dem.forEach(function (d) { r1.push([x.l.ug || '', x.l.num || '', x.l.adresse || '', x.l.cite || '', x.l.parcours === 'TIR' ? 'ATH (tiroir)' : 'GR (site occupé)', frDate(x.dv), x.A.dateDiag || 'aucun', { v: d.zone, s: 5 }, d.taches.join(' ; '), d.demandeLe ? frDate(d.demandeLe) : '']); }); });
    var h2 = ['Code UG', 'N°', 'Adresse', 'Source', 'Travail', 'Pièces', 'Familles touchées', 'Résultat', 'Détail'].map(function (v) { return { v: v, s: 2 }; });
    var r2 = [h2];
    L.forEach(function (x) {
      x.A.res.forEach(function (r) {
        var st = r.niv === 'G' ? 3 : r.niv === 'O' ? 4 : (r.niv === 'R' || r.niv === 'A') ? 5 : 9;
        r2.push([x.l.ug || '', x.l.num || '', x.l.adresse || '', r.w.src, r.w.lib, r.w.pcs.map(function (p) { return LIB_PIECE[p]; }).join(', ') || 'tout le logement', r.w.fams.map(function (f) { return LIB_FAM[f]; }).join(', '), { v: LIB_NIV[r.niv].replace(/^[^\wÀ-ÿ]+/, ''), s: st }, detail(r)]);
      });
    });
    H.dl('ERBM_demandes_diag_compl_' + (jour || auj()) + '.xlsx', H.xlsxBlob([
      { name: 'Demandes diag compl', rows: r1, freeze: 4, cols: [10, 6, 30, 16, 14, 11, 13, 40, 50, 13] },
      { name: 'Analyse complète', rows: r2, freeze: 1, cols: [10, 6, 30, 20, 40, 22, 36, 30, 60] }
    ]));
    t('Excel prêt');
  }
  function detail(r) {
    var p = [];
    if (r.zones.length) p.push('Non visité : ' + r.zones.join(' ; '));
    if (r.amiante.length) p.push('Amiante : ' + r.amiante.map(function (m) { return (m.desc || '') + (m.loc ? ' (' + m.loc + ')' : ''); }).join(' ; '));
    if (r.note) p.push(r.note);
    return p.join(' · ');
  }

  function imprimer(L, jour) {
    var w = window.open('', '_blank'); if (!w) return dire('La fenêtre d\'impression a été bloquée : autorisez les fenêtres pour ce site.');
    var rows = '';
    L.forEach(function (x) { x.dem.forEach(function (d) { rows += '<tr><td>' + esc(x.l.ug || '') + '</td><td>' + esc((x.l.num ? x.l.num + ' ' : '') + (x.l.adresse || '')) + '</td><td>' + esc(x.l.cite || '') + '</td><td>' + esc(frDate(x.dv)) + '</td><td><b>' + esc(d.zone) + '</b></td><td>' + esc(d.taches.join(', ')) + '</td></tr>'; }); });
    w.document.write('<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Demandes diag amiante complémentaires</title><style>body{font:12px Arial,sans-serif;color:#14202e;margin:18mm}h1{font-size:18px;color:#0b2340;margin:0 0 4px}p{margin:2px 0 10px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #c9d2dc;padding:5px;text-align:left;vertical-align:top}th{background:#0b2340;color:#fff}footer{margin-top:16px;font-size:10px;color:#667}</style></head><body>'
      + '<h1>Demandes de diagnostics amiante complémentaires</h1><p>Chantier ERBM · Maisons &amp; Cités · ' + (jour ? 'VTE du ' + esc(frDate(jour)) + ' · ' : '') + 'émis le ' + esc(frDate(auj())) + ' par BBNE</p>'
      + '<table><thead><tr><th>Code UG</th><th>Adresse</th><th>Cité</th><th>VTE</th><th>Zone à diagnostiquer</th><th>Travaux concernés</th></tr></thead><tbody>' + rows + '</tbody></table>'
      + '<p style="margin-top:12px">Les travaux de ces zones restent suspendus jusqu\'à réception des rapports.</p><footer>ERBM · conçu et développé par Saïd OUFQIR</footer>'
      + '<script>setTimeout(function(){print()},400)<\/script></body></html>');
    w.document.close();
  }

  // note la date de demande dans chaque logement (évite les doublons) – seule écriture du module
  function marquerDemande(L) {
    var H = HK(); if (H.readonly) return t('Lecture seule : demandes non notées');
    if (typeof H.saveLog !== 'function' || typeof H.getLog !== 'function') return;
    var j = auj(), n = 0;
    L.forEach(function (x) {
      var cur = H.getLog(x.l.id); if (!cur) return;
      var c = JSON.parse(JSON.stringify(cur)), z = (c.dgc && c.dgc.zones) || {};
      x.dem.forEach(function (d) { if (!z[d.zone]) { z[d.zone] = j; n++; } });
      c.dgc = { date: j, zones: z };
      c.journal = (c.journal || []).concat([{ d: j, t: 'Demande de diag amiante complémentaire : ' + x.dem.map(function (d) { return d.zone; }).join(' ; ') }]);
      H.saveLog(x.l.id, c);
    });
    t(n + ' zone(s) notée(s) « demandée le ' + frDate(j) + ' »');
  }

  // ---------- écrans
  var etat = { jour: '', inclureDeja: false, id: null };
  function badge(niv, n) { return '<span class="eam-bd" style="background:' + COUL[niv] + '">' + n + '</span>'; }
  function carteLog(A, ouvert) {
    var l = A.l, h = '<div class="eam-log"><div class="eam-lh"><b>' + esc(nomLog(l)) + '</b> <span class="eam-m">' + (l.parcours === 'TIR' ? 'ATH' : 'GR') + (A.diag ? ' · diag du ' + esc(A.dateDiag || '?') : ' · aucun diag importé') + '</span>'
      + ' <span>' + ['R', 'A', 'O', 'W', 'G'].filter(function (k) { return A.cpt[k]; }).map(function (k) { return badge(k, A.cpt[k] + ' ' + LIB_NIV[k].split(':')[0].replace(/^\S+\s/, '').toLowerCase()); }).join(' ') + (A.nAm && !A.cpt.A ? ' ' + badge('A', A.nAm + ' en zone amiantée') : '') + '</span>'
      + (HK().openPanel ? ' <button class="b" data-eam-open="' + esc(l.id) + '">Fiche</button>' : '') + '</div>';
    if (!A.res.length) return h + '<p class="eam-m">Aucun travail connu (pas de tâche, de fiche travaux ni de provision).</p></div>';
    if (A.dem.length) h += '<div class="eam-dem"><b>📤 À demander au client :</b><ul>' + A.dem.map(function (d) { return '<li><b>' + esc(d.zone) + '</b> – ' + esc(d.taches.join(', ')) + (d.demandeLe ? ' <i>(demandé le ' + esc(frDate(d.demandeLe)) + ')</i>' : '') + '</li>'; }).join('') + '</ul></div>';
    h += '<details' + (ouvert ? ' open' : '') + '><summary>Détail tâche par tâche (' + A.res.length + ')</summary><table class="eam-t"><thead><tr><th>Travail</th><th>Où</th><th>Touche</th><th>Résultat</th></tr></thead><tbody>'
      + A.res.slice().sort(function (a, b) { return RANG[b.niv] - RANG[a.niv]; }).map(function (r) {
        return '<tr><td>' + esc(r.w.lib) + '<br><small>' + esc(r.w.src) + (r.w.fait ? ' · déjà fait' : '') + '</small></td><td>' + esc(r.w.pcs.map(function (p) { return LIB_PIECE[p]; }).join(', ') || 'tout le logement') + '</td><td>' + esc(r.w.fams.map(function (f) { return LIB_FAM[f]; }).join(', ') || '—') + '</td>'
          + '<td style="color:' + COUL[r.niv] + '"><b>' + esc(LIB_NIV[r.niv]) + '</b>' + (detail(r) ? '<br><small>' + esc(detail(r)) + '</small>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></details></div>';
    return h;
  }

  function rendu() {
    var box = document.getElementById('eamBody'); if (!box) return;
    var html = '';
    if (etat.id) {
      var l = logements().filter(function (x) { return x.id === etat.id; })[0];
      if (!l) { box.innerHTML = '<p class="eam-m">Logement introuvable.</p>'; return; }
      var A = analyse(l);
      html += carteLog(A, true);
      if (A.dem.length) html += '<div class="eam-act"><button class="b p" data-eam="xl1">⬇ Excel</button><button class="b" data-eam="pdf1">🖨 PDF client</button><button class="b" data-eam="mail1">✉️ Texte du mail</button></div>';
      html += '<p class="eam-m">Règle : on ne touche à rien dans une zone ☣️ sans mode opératoire validé, ni dans une zone 🔴 sans diag complémentaire reçu.</p>';
      box.innerHTML = html; return;
    }
    var J = joursVte();
    html += '<div class="eam-f"><label>VTE du <select id="eamJ"><option value="">Toutes les VTE faites</option>' + J.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === etat.jour ? ' selected' : '') + '>' + esc(frDate(x[0])) + ' (' + x[1] + ')</option>'; }).join('') + '</select></label>'
      + '<label class="eam-c"><input type="checkbox" id="eamD"' + (etat.inclureDeja ? ' checked' : '') + '> inclure les zones déjà demandées</label></div>';
    var L = demandes({ jour: etat.jour, inclureDeja: etat.inclureDeja });
    var nz = L.reduce(function (s, x) { return s + x.dem.length; }, 0);
    var tousA = logements().filter(function (l) { return !etat.jour || dateVte(l) === etat.jour; }).map(analyse).filter(function (A) { return A.res.length; });
    var nA = tousA.filter(function (A) { return A.nAm; }).length;
    html += '<div class="eam-k"><div><b>' + L.length + '</b><span>logement(s) avec demande</span></div><div><b>' + nz + '</b><span>zone(s) à diagnostiquer</span></div><div><b>' + nA + '</b><span>logement(s) avec travaux en zone amiantée</span></div><div><b>' + tousA.length + '</b><span>logement(s) analysé(s)</span></div></div>';
    html += '<div class="eam-act"><button class="b p" data-eam="xl"' + (L.length ? '' : ' disabled') + '>⬇ Excel (client + analyse)</button><button class="b" data-eam="pdf"' + (L.length ? '' : ' disabled') + '>🖨 PDF client</button><button class="b" data-eam="mail"' + (L.length ? '' : ' disabled') + '>✉️ Texte du mail</button><button class="b" data-eam="mark"' + (L.length ? '' : ' disabled') + '>✅ Noter « envoyé aujourd\'hui »</button></div>';
    html += L.length ? L.map(function (x) { return carteLog(x.A, false); }).join('') : '<p class="eam-m">Aucune zone à demander' + (etat.jour ? ' pour les VTE du ' + esc(frDate(etat.jour)) : '') + '.</p>';
    var amOnly = tousA.filter(function (A) { return A.nAm && !L.some(function (x) { return x.l.id === A.l.id; }); });
    if (amOnly.length) html += '<h4>☣️ Travaux en zone amiantée (mode opératoire à prévoir)</h4>' + amOnly.map(function (A) { return carteLog(A, false); }).join('');
    html += '<p class="eam-m">Hypothèse : le fichier de diags ne liste pas chaque sondage ; « couvert » = pièce visitée et aucun matériau amianté de cette famille dans la pièce. ' + esc(VERSION) + '.</p>';
    box.innerHTML = html;
  }
  function courant() {
    if (etat.id) { var l = logements().filter(function (x) { return x.id === etat.id; })[0]; if (!l) return []; var A = analyse(l); return A.dem.length ? [{ l: l, A: A, dem: A.dem, dv: dateVte(l) }] : []; }
    return demandes({ jour: etat.jour, inclureDeja: etat.inclureDeja });
  }
  function copier(txt) {
    var ok = function () { t('Texte copié'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, function () { montrer(txt); });
    else montrer(txt);
  }
  function montrer(txt) { var b = document.getElementById('eamBody'); var ta = document.createElement('textarea'); ta.value = txt; ta.style.cssText = 'width:100%;min-height:220px;font-size:14px;margin-top:10px'; b.insertBefore(ta, b.firstChild); ta.select(); }

  function open(id) {
    etat.id = typeof id === 'string' ? id : null;
    var d = document.getElementById('eamDlg');
    if (!d) {
      d = document.createElement('div'); d.id = 'eamDlg';
      d.innerHTML = '<div class="eam-box" role="dialog" aria-label="Analyse amiante par tâche"><div class="eam-h"><h3 id="eamTi"></h3><button class="b" id="eamX" aria-label="Fermer">✕</button></div><div id="eamBody"></div></div>';
      document.body.appendChild(d);
      document.getElementById('eamX').onclick = fermer;
      d.addEventListener('click', function (e) {
        if (e.target === d) return fermer();
        var o = e.target.closest('[data-eam-open]'); if (o) { fermer(); try { HK().openPanel(o.getAttribute('data-eam-open')); } catch (x) { } return; }
        var b = e.target.closest('[data-eam]'); if (!b) return;
        var a = b.getAttribute('data-eam'), L = courant(), j = etat.id ? '' : etat.jour;
        if (a === 'xl' || a === 'xl1') excel(L, j);
        else if (a === 'pdf' || a === 'pdf1') imprimer(L, j);
        else if (a === 'mail' || a === 'mail1') copier(texteMail(L, j));
        else if (a === 'mark') { Promise.resolve(typeof ask === 'function' ? ask('Noter ces ' + L.reduce(function (s, x) { return s + x.dem.length; }, 0) + ' zone(s) comme demandées au client aujourd\'hui ?') : true).then(function (ok) { if (ok) { marquerDemande(L); setTimeout(rendu, 300); } }); }
      });
      d.addEventListener('change', function (e) {
        if (e.target.id === 'eamJ') { etat.jour = e.target.value; rendu(); }
        if (e.target.id === 'eamD') { etat.inclureDeja = e.target.checked; rendu(); }
      });
      document.addEventListener('keydown', echap);
    }
    document.getElementById('eamTi').textContent = etat.id ? '☢️ Amiante tâche par tâche' : '📤 Diags amiante complémentaires';
    rendu();
  }
  function echap(e) { if (e.key === 'Escape') fermer(); }
  function fermer() { var d = document.getElementById('eamDlg'); if (d) d.remove(); document.removeEventListener('keydown', echap); if (location.hash === '#amiante') history.replaceState(null, '', location.pathname + '#tableau'); }

  // ---------- boutons : barre des modules (Tableau, VT) + fiche logement
  function barreERBM() {
    var m = document.getElementById('main'); if (!m) return null;
    var b = document.getElementById('erbmBar');
    if (!b || b.parentNode !== m) { b = document.createElement('div'); b.id = 'erbmBar'; b.className = 'tools'; b.style.cssText = 'margin:0 0 12px;display:flex;flex-wrap:wrap;gap:8px'; m.insertBefore(b, m.firstChild); }
    return b;
  }
  function poseBoutons() {
    var h = location.hash || '#tableau';
    if ((h === '#tableau' || h === '#vt') && !document.getElementById('eamTab')) {
      var bar = barreERBM();
      if (bar) { var n = 0; try { n = demandes({}).reduce(function (s, x) { return s + x.dem.length; }, 0); } catch (e) { }
        var b = document.createElement('button'); b.className = 'b'; b.id = 'eamTab'; b.type = 'button'; b.textContent = '📤 Diags compl.' + (n ? ' (' + n + ')' : ''); b.onclick = function () { open(); }; bar.appendChild(b); }
    }
    var sh = document.getElementById('sheet'), p = document.getElementById('panel'), H = HK();
    if (sh && p && sh.classList.contains('on') && H.openId && !document.getElementById('eamFiche')) {
      var top = p.querySelector('.top'); var id = H.openId; if (!top || !id) return;
      var zone = document.getElementById('erbmFicheBar');
      if (!zone) { zone = document.createElement('div'); zone.id = 'erbmFicheBar'; zone.className = 'tools'; zone.style.cssText = 'margin:8px 0;display:flex;flex-wrap:wrap;gap:8px'; top.parentNode.insertBefore(zone, top.nextSibling); }
      var l = logements().filter(function (x) { return x.id === id; })[0], A = l ? analyse(l) : null;
      var bt = document.createElement('button'); bt.className = 'b'; bt.id = 'eamFiche'; bt.type = 'button';
      bt.textContent = '☢️ Amiante par tâche' + (A && A.pire ? ' ' + ({ R: '🔴', A: '☣️', O: '🟠', W: '⚪', G: '✔' })[A.pire] : '');
      if (A && A.pire) bt.style.borderColor = COUL[A.pire];
      bt.onclick = function () { open(id); }; zone.appendChild(bt);
    }
  }

  var CSS = '#eamDlg{position:fixed;inset:0;background:rgba(5,15,30,.55);z-index:9998;display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:12px}'
    + '#eamDlg .eam-box{background:#fff;color:#14202e;border-radius:14px;width:100%;max-width:1000px;padding:14px 14px 18px;box-shadow:0 12px 40px rgba(0,0,0,.35)}'
    + '.eam-h{display:flex;justify-content:space-between;align-items:center;gap:8px}.eam-h h3{margin:0;font-size:20px}.eam-h .b{min-width:44px}'
    + '.eam-f{display:flex;flex-wrap:wrap;gap:12px;align-items:end;margin:10px 0}.eam-f label{font-size:13px;font-weight:600;display:flex;flex-direction:column;gap:3px}.eam-f label.eam-c{flex-direction:row;align-items:center;gap:8px;min-height:44px}.eam-f label.eam-c input{width:22px!important;height:22px;min-height:0;margin:0;flex:none}'
    + '.eam-f select{font-size:16px;padding:8px;border:1px solid #c9d2dc;border-radius:8px;min-height:44px}'
    + '.eam-k{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:6px 0 10px}.eam-k div{border:1px solid #dde3ea;border-left:5px solid #b3001b;border-radius:10px;padding:8px 10px}.eam-k b{display:block;font-size:26px}.eam-k span{font-size:12.5px;color:#556}'
    + '.eam-act{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 12px}'
    + '.eam-log{border:1px solid #e1e6ec;border-radius:12px;padding:10px 12px;margin:8px 0}.eam-lh{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.eam-lh .b{margin-left:auto;min-height:36px}'
    + '.eam-bd{color:#fff;border-radius:999px;padding:2px 8px;font-size:12px;font-weight:700;white-space:nowrap}.eam-m{color:#5b6675;font-size:13px}'
    + '.eam-dem{background:#fff4f4;border:1px solid #f3c2c7;border-radius:10px;padding:8px 10px;margin:8px 0}.eam-dem ul{margin:4px 0 0;padding-left:18px}.eam-dem i{color:#5b6675}'
    + '#eamDlg details{margin-top:6px}#eamDlg summary{cursor:pointer;font-weight:600;min-height:32px;display:flex;align-items:center}'
    + '.eam-t{border-collapse:collapse;width:100%;font-size:13px;margin-top:6px}.eam-t th,.eam-t td{border-bottom:1px solid #eef1f4;padding:5px;text-align:left;vertical-align:top}.eam-t th{background:#0b2340;color:#fff;font-size:12px}.eam-t small{color:#5b6675}'
    + '#eamDlg h4{margin:16px 0 6px}';
  function init() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    poseBoutons(); new MutationObserver(poseBoutons).observe(document.body, { childList: true, subtree: true });
    addEventListener('hashchange', function () { if (location.hash === '#amiante') open(); });
    if (location.hash === '#amiante') setTimeout(open, 800);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.ErbmAmiante = { open: open, analyse: analyse, demandes: demandes, travaux: travaux, version: VERSION };
})();
