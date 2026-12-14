/* Évolud · ERBM – 📜 Historique daté (preuve des dates face au client)
   Conçu et développé par Saïd OUFQIR – fait par Saïd (ERBM 2026.12.5, 14/12/2026)
   Module autonome en LECTURE SEULE : il rassemble TOUT ce qui est daté dans l'appli pour un logement
   (étapes, RDV et VTE, VT Dalux, diag amiante et demandes complémentaires, tâches des intervenants, provisions,
   réserves et levées, découvertes, pointages, concessionnaires, tiroir, balance, points d'arrêt, journal, planning Ubikey)
   et l'affiche en frise chronologique, filtrable, imprimable (PDF) et exportable (CSV).
   2 vues : 📜 Historique d'un logement (bouton dans la fiche) · 🗓️ Journal du chantier pour un jour donné (tous logements).
   API : window.ErbmHisto.open(id?), .evenements(l), .jour(j)
*/
(function () {
  'use strict';
  if (window.ErbmHisto) return;
  var VERSION = 'historique 1.0 (ERBM 2026.12.5)';
  var HK = function () { return window.ERBM_HOOK || {}; };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function jourLocal(d) { var x = new Date(d); if (isNaN(x)) return ''; return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  function iso(v) { if (!v) return null; var s = String(v); if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return { j: s, h: '' }; var d = new Date(s); if (isNaN(d)) return null; var hh = /T\d{2}:\d{2}/.test(s) ? ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) : ''; return { j: jourLocal(d), h: hh }; }
  function auj() { return jourLocal(new Date()); }
  function frDate(j) { var x = new Date(j + 'T12:00:00'); return isNaN(x) ? j : x.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
  function frCourt(j) { var x = new Date(j + 'T12:00:00'); return isNaN(x) ? j : x.toLocaleDateString('fr-FR'); }
  function logements() { try { return HK().logArr ? HK().logArr() : []; } catch (e) { return []; } }
  function nomLog(l) { return ['UG ' + (l.ug || '?'), l.num ? 'N° ' + l.num : '', l.adresse || ''].filter(Boolean).join(' · '); }
  function t(m) { try { if (typeof toast === 'function') return toast(m); } catch (e) { } }

  var CAT = {
    etape: ['🏁', 'Étapes'], vte: ['📋', 'VTE / Dalux'], amiante: ['☢️', 'Amiante'], tache: ['🔧', 'Travaux'], prov: ['📐', 'Provisions'],
    res: ['⚠️', 'Réserves'], dec: ['🔎', 'Découvertes'], pt: ['🕒', 'Pointages'], cn: ['⚡', 'Réseaux'], rdv: ['📅', 'RDV'],
    tir: ['🔁', 'Tiroir'], bal: ['💶', 'Balance'], pa: ['🛑', 'Points d\'arrêt'], jr: ['📝', 'Journal'], plan: ['🗓️', 'Planning prévu']
  };

  function evenements(l) {
    var E = [], add = function (cat, v, txt, qui, prevu) { var d = iso(v); if (d && txt) E.push({ cat: cat, j: d.j, h: d.h, txt: txt, qui: qui || '', prevu: !!prevu, l: l }); };
    var etapes = []; try { etapes = HK().etapes ? HK().etapes(l) : []; } catch (e) { }
    Object.keys(l.et || {}).forEach(function (i) { add('etape', l.et[i], 'Étape validée : ' + (etapes[i] || ('n° ' + (+i + 1)))); });
    var v = l.vte || {};
    if (v.rdv) add('vte', v.rdv, 'RDV de VTE fixé avec le locataire', '', jourLocal(v.rdv) > auj());
    if (v.date) add('vte', v.date, 'VTE faite' + (v.am ? ' · amiante : ' + v.am : '') + (v.pb ? ' · plomb : ' + v.pb : ''), v.par);
    var dx = l.dalux; if (dx) { if (dx.cree) add('vte', dx.cree, 'VT créée dans Dalux (' + (dx.titre || 'Visite technique') + ')', dx.creePar); if (dx.modifie && dx.modifie !== dx.cree) add('vte', dx.modifie, 'VT modifiée dans Dalux', dx.modifiePar); if (dx.importe) add('vte', dx.importe, 'VT Dalux importée dans l\'appli' + (dx.fichier ? ' (' + dx.fichier + ')' : '')); }
    var D = l.diag; if (D && D.date) { var dd = /^\d{2}\/\d{2}\/\d{4}$/.test(D.date) ? D.date.split('/').reverse().join('-') : D.date; add('amiante', dd, 'Repérage amiante avant travaux : ' + ((D.mat || []).length ? (D.mat.length + ' matériau(x) amianté(s)') : 'pas d\'amiante relevé') + ((D.nonvis || []).length ? ' · ' + D.nonvis.length + ' zone(s) non visitée(s)' : '')); }
    var z = (l.dgc && l.dgc.zones) || {}; var parJ = {}; Object.keys(z).forEach(function (k) { (parJ[z[k]] = parJ[z[k]] || []).push(k); });
    Object.keys(parJ).forEach(function (j) { add('amiante', j, 'Diag complémentaire demandé au client : ' + parJ[j].join(' ; ')); });
    var TK = HK().TK || [], TKI = {}; TK.forEach(function (x) { TKI[x.id] = x.lib; });
    Object.keys(l.tk || {}).forEach(function (id) { var s = l.tk[id] || {}, lib = TKI[id] || id; var qui = [s.by, s.ent].filter(Boolean).join(' · ');
      if (s.st === 'ok') add('tache', s.at || s.upd, 'Terminé : ' + lib, qui); else if (s.st === 'go') add('tache', s.upd || s.at, 'En cours : ' + lib, qui); else if (s.st === 'np') add('tache', s.upd || s.at, 'Non prévu : ' + lib, qui); });
    (l.prov || []).forEach(function (p) { add('prov', p.date, 'Provision relevée : ' + (p.type || '') + (p.piece ? ' (' + p.piece + ')' : '') + (p.q ? ' · ' + p.q + ' ' + (p.u || '') : '') + (p.c ? ' · ' + p.c : '') + (p.st === 'ok' ? ' · validée' : ' · à valider') + (p.com ? ' – ' + p.com : '')); });
    (l.res || []).forEach(function (r) { add('res', r.date, 'Réserve : ' + (r.txt || '') + (r.lot ? ' (' + r.lot + ')' : '')); if (r.lev) add('res', r.lev, 'Réserve levée : ' + (r.txt || '')); });
    (l.dec || []).forEach(function (d) { add('dec', d.at || d.date, 'Découverte ' + (d.grav ? '(' + d.grav + ') ' : '') + ': ' + (d.cat || '') + (d.txt ? ' – ' + d.txt : '') + (d.st ? ' · ' + d.st : ''), d.by); });
    (l.pt || []).forEach(function (p) { var q = [p.n, p.e].filter(Boolean).join(' · '); add('pt', p.in, 'Arrivée sur le logement' + (p.m ? ' (' + p.m + ')' : ''), q); if (p.out) add('pt', p.out, 'Départ du logement', q); });
    (l.cn || []).forEach(function (d) { var o = (d.conc || '') + (d.objet ? ' – ' + d.objet : ''); add('cn', d.dDem, 'Demande concessionnaire : ' + o + (d.ref ? ' (réf. ' + d.ref + ')' : '')); if (d.dRdv) add('cn', d.dRdv, 'RDV concessionnaire : ' + o, '', jourLocal(d.dRdv) > auj()); (d.hist || []).forEach(function (h) { add('cn', h.d, (d.conc || 'Concessionnaire') + ' : ' + (h.t || '')); }); });
    (l.rdv || []).forEach(function (r) { add('rdv', r.dt, 'RDV ' + (r.type || '') + (r.obj ? ' : ' + r.obj : '') + (r.st ? ' · ' + r.st : ''), r.qui, jourLocal(r.dt) > auj()); });
    if (l.tir) { if (l.tir.du) add('tir', l.tir.du, 'Départ du locataire en logement tiroir'); if (l.tir.au) add('tir', l.tir.au, 'Retour du locataire prévu', '', l.tir.au > auj()); }
    (l.bal || []).forEach(function (b) { add('bal', b.date, 'Balance ' + (b.sens === '-' ? 'moins-value' : 'plus-value') + ' : ' + (b.d || '') + (b.motif ? ' – ' + b.motif : '') + (b.st ? ' · ' + b.st : '')); });
    Object.keys(l.pa || {}).forEach(function (k) { var c = l.pa[k] || {}; if (c.at) add('pa', c.at, 'Point d\'arrêt « ' + k + ' » : ' + (c.st || ''), c.by); (c.ph || []).forEach(function (p) { add('pa', p.ts, 'Photo de point d\'arrêt « ' + k + ' »'); }); });
    (l.journal || []).forEach(function (x) { add('jr', x.d, x.t); });
    var P = l.plan; if (P && P.items) P.items.forEach(function (x) { if (x.j || x.free || !x.d) return; add('plan', x.d, 'Planning Ubikey : ' + (x.t || '') + (x.f && x.f !== x.d ? ' (jusqu\'au ' + frCourt(x.f) + ')' : '') + (x.x ? ' · barré (fait)' : ''), x.ent, x.d > auj()); });
    E.sort(function (a, b) { return a.j === b.j ? (a.h || '99').localeCompare(b.h || '99') : a.j.localeCompare(b.j); });
    return E;
  }
  function jour(j) { var o = []; logements().forEach(function (l) { evenements(l).forEach(function (e) { if (e.j === j && e.cat !== 'plan') o.push(e); }); }); o.sort(function (a, b) { return (a.h || '99').localeCompare(b.h || '99'); }); return o; }

  var etat = { id: null, j: '', cats: {}, q: '', prevu: true };
  function filtre(E) { var q = etat.q.toLowerCase(); return E.filter(function (e) { return !etat.cats[e.cat] && (etat.prevu || !e.prevu) && (!q || (e.txt + ' ' + e.qui + ' ' + nomLog(e.l)).toLowerCase().indexOf(q) >= 0); }); }
  function source() { if (etat.id) { var l = logements().filter(function (x) { return x.id === etat.id; })[0]; return l ? evenements(l) : []; } return jour(etat.j || auj()); }

  function rendu() {
    var box = document.getElementById('ehiBody'); if (!box) return;
    var all = source(), E = filtre(all), html = '';
    var presentes = {}; all.forEach(function (e) { presentes[e.cat] = (presentes[e.cat] || 0) + 1; });
    html += '<div class="ehi-chips">' + Object.keys(CAT).filter(function (k) { return presentes[k]; }).map(function (k) { return '<button class="ehi-chip' + (etat.cats[k] ? ' off' : '') + '" data-cat="' + k + '">' + CAT[k][0] + ' ' + CAT[k][1] + ' <b>' + presentes[k] + '</b></button>'; }).join('') + '</div>';
    if (!E.length) { box.innerHTML = html + '<p class="ehi-m">Aucun événement daté' + (etat.id ? ' pour ce logement.' : ' ce jour-là.') + '</p>'; return; }
    var g = {}; E.forEach(function (e) { (g[e.j] = g[e.j] || []).push(e); });
    var jours = Object.keys(g).sort(); if (etat.id) jours.reverse();
    html += jours.map(function (j) {
      return '<div class="ehi-j"><h4>' + esc(frDate(j)) + (j === auj() ? ' · aujourd\'hui' : '') + '</h4><ul>' + g[j].map(function (e) {
        return '<li class="' + (e.prevu ? 'prevu' : '') + '"><span class="ehi-i">' + CAT[e.cat][0] + '</span><span class="ehi-h">' + esc(e.h || '') + '</span><span class="ehi-x">' + esc(e.txt) + (e.qui ? ' <small>– ' + esc(e.qui) + '</small>' : '') + (!etat.id ? ' <button class="ehi-l" data-ehi-open="' + esc(e.l.id) + '">' + esc(nomLog(e.l)) + '</button>' : '') + (e.prevu ? ' <small class="ehi-p">prévu</small>' : '') + '</span></li>';
      }).join('') + '</ul></div>';
    }).join('');
    html += '<p class="ehi-m">' + E.length + ' événement(s) · source : saisies datées de l\'appli (heure si connue) · ' + esc(VERSION) + '</p>';
    box.innerHTML = html;
  }
  function csv() {
    var E = filtre(source()), r = [['Date', 'Heure', 'Code UG', 'N°', 'Adresse', 'Catégorie', 'Événement', 'Qui', 'Prévu']];
    E.forEach(function (e) { r.push([frCourt(e.j), e.h, e.l.ug || '', e.l.num || '', e.l.adresse || '', CAT[e.cat][1], e.txt, e.qui, e.prevu ? 'oui' : '']); });
    var txt = '﻿' + r.map(function (x) { return x.map(function (c) { c = String(c == null ? '' : c); return /[;"\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(';'); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = 'ERBM_historique_' + (etat.id ? 'UG' + (titreLog() || '') : etat.j || auj()) + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }
  function titreLog() { var l = logements().filter(function (x) { return x.id === etat.id; })[0]; return l ? (l.ug || l.num || '') : ''; }
  function imprimer() {
    var E = filtre(source()); var w = window.open('', '_blank'); if (!w) return t('Fenêtre bloquée : autorisez les fenêtres pour ce site');
    var l = etat.id ? logements().filter(function (x) { return x.id === etat.id; })[0] : null;
    var titre = l ? 'Historique du logement ' + nomLog(l) : 'Journal du chantier ERBM – ' + frDate(etat.j || auj());
    w.document.write('<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>' + esc(titre) + '</title><style>body{font:12px Arial,sans-serif;margin:16mm;color:#14202e}h1{font-size:17px;color:#0b2340}table{border-collapse:collapse;width:100%}th,td{border:1px solid #c9d2dc;padding:4px 6px;text-align:left;vertical-align:top}th{background:#0b2340;color:#fff}tr.p td{color:#667;font-style:italic}footer{margin-top:14px;font-size:10px;color:#667}</style></head><body>'
      + '<h1>' + esc(titre) + '</h1><p>' + (l ? esc((l.cite || '') + ' · ' + (l.parcours === 'TIR' ? 'ATH (tiroir)' : 'GR (site occupé)')) + ' · ' : '') + 'édité le ' + esc(frCourt(auj())) + ' · BBNE</p>'
      + '<table><thead><tr><th>Date</th><th>Heure</th>' + (l ? '' : '<th>Logement</th>') + '<th>Événement</th><th>Qui</th></tr></thead><tbody>'
      + E.map(function (e) { return '<tr class="' + (e.prevu ? 'p' : '') + '"><td>' + esc(frCourt(e.j)) + '</td><td>' + esc(e.h) + '</td>' + (l ? '' : '<td>' + esc(nomLog(e.l)) + '</td>') + '<td>' + CAT[e.cat][0] + ' ' + esc(e.txt) + (e.prevu ? ' (prévu)' : '') + '</td><td>' + esc(e.qui) + '</td></tr>'; }).join('')
      + '</tbody></table><footer>Dates issues des saisies horodatées de l\'appli ERBM · conçu et développé par Saïd OUFQIR</footer><script>setTimeout(function(){print()},400)<\/script></body></html>');
    w.document.close();
  }

  function open(id) {
    etat.id = typeof id === 'string' ? id : null; etat.cats = {}; etat.q = '';
    var d = document.getElementById('ehiDlg'); if (d) d.remove();
    d = document.createElement('div'); d.id = 'ehiDlg';
    var l = etat.id ? logements().filter(function (x) { return x.id === etat.id; })[0] : null;
    d.innerHTML = '<div class="ehi-box" role="dialog" aria-label="Historique"><div class="ehi-hd"><h3>' + (l ? '📜 Historique · ' + esc(nomLog(l)) : '🗓️ Journal du chantier') + '</h3><button class="b" id="ehiX" aria-label="Fermer">✕</button></div>'
      + '<div class="ehi-f">' + (l ? '' : '<label>Jour <input type="date" id="ehiJ" value="' + (etat.j || auj()) + '"></label>') + '<label>Rechercher <input type="search" id="ehiQ" placeholder="mot, entreprise, nom…"></label>'
      + '<label class="ehi-c"><input type="checkbox" id="ehiP" checked> afficher le prévu</label><button class="b" id="ehiPdf">🖨 PDF</button><button class="b" id="ehiCsv">⬇ CSV</button></div><div id="ehiBody"></div></div>';
    document.body.appendChild(d);
    document.getElementById('ehiX').onclick = fermer; document.getElementById('ehiPdf').onclick = imprimer; document.getElementById('ehiCsv').onclick = csv;
    document.getElementById('ehiQ').oninput = function (e) { etat.q = e.target.value; rendu(); };
    document.getElementById('ehiP').onchange = function (e) { etat.prevu = e.target.checked; rendu(); };
    var J = document.getElementById('ehiJ'); if (J) J.onchange = function (e) { etat.j = e.target.value; rendu(); };
    d.addEventListener('click', function (e) {
      if (e.target === d) return fermer();
      var c = e.target.closest('[data-cat]'); if (c) { var k = c.getAttribute('data-cat'); etat.cats[k] = !etat.cats[k]; return rendu(); }
      var o = e.target.closest('[data-ehi-open]'); if (o) { var i = o.getAttribute('data-ehi-open'); fermer(); try { HK().openPanel(i); } catch (x) { } }
    });
    document.addEventListener('keydown', echap);
    rendu();
  }
  function echap(e) { if (e.key === 'Escape') fermer(); }
  function fermer() { var d = document.getElementById('ehiDlg'); if (d) d.remove(); document.removeEventListener('keydown', echap); if (location.hash === '#journal') history.replaceState(null, '', location.pathname + '#tableau'); }

  function barreERBM() {
    var m = document.getElementById('main'); if (!m) return null;
    var b = document.getElementById('erbmBar');
    if (!b || b.parentNode !== m) { b = document.createElement('div'); b.id = 'erbmBar'; b.className = 'tools'; b.style.cssText = 'margin:0 0 12px;display:flex;flex-wrap:wrap;gap:8px'; m.insertBefore(b, m.firstChild); }
    return b;
  }
  function poseBoutons() {
    var h = location.hash || '#tableau';
    if ((h === '#tableau' || h === '#logements') && !document.getElementById('ehiTab')) {
      var bar = barreERBM(); if (bar) { var b = document.createElement('button'); b.className = 'b'; b.id = 'ehiTab'; b.type = 'button'; b.textContent = '🗓️ Journal du chantier'; b.onclick = function () { open(); }; bar.appendChild(b); }
    }
    var sh = document.getElementById('sheet'), p = document.getElementById('panel'), id = HK().openId;
    if (sh && p && sh.classList.contains('on') && id && !document.getElementById('ehiFiche')) {
      var top = p.querySelector('.top'); if (!top) return;
      var zone = document.getElementById('erbmFicheBar');
      if (!zone) { zone = document.createElement('div'); zone.id = 'erbmFicheBar'; zone.className = 'tools'; zone.style.cssText = 'margin:8px 0;display:flex;flex-wrap:wrap;gap:8px'; top.parentNode.insertBefore(zone, top.nextSibling); }
      var bt = document.createElement('button'); bt.className = 'b'; bt.id = 'ehiFiche'; bt.type = 'button'; bt.textContent = '📜 Historique daté'; bt.onclick = function () { open(id); }; zone.appendChild(bt);
    }
  }
  var CSS = '#ehiDlg{position:fixed;inset:0;background:rgba(5,15,30,.55);z-index:9998;display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:12px}'
    + '#ehiDlg .ehi-box{background:#fff;color:#14202e;border-radius:14px;width:100%;max-width:900px;padding:14px 14px 18px;box-shadow:0 12px 40px rgba(0,0,0,.35)}'
    + '.ehi-hd{display:flex;justify-content:space-between;align-items:center;gap:8px}.ehi-hd h3{margin:0;font-size:19px}.ehi-hd .b{min-width:44px}'
    + '.ehi-f{display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin:10px 0}.ehi-f label{font-size:13px;font-weight:600;display:flex;flex-direction:column;gap:3px}.ehi-f label.ehi-c{flex-direction:row;align-items:center;gap:8px;min-height:44px}.ehi-f label.ehi-c input{width:22px!important;height:22px;min-height:0;margin:0;flex:none}'
    + '.ehi-f input[type=date],.ehi-f input[type=search]{font-size:16px;padding:8px;border:1px solid #c9d2dc;border-radius:8px;min-height:44px}'
    + '.ehi-chips{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}.ehi-chip{border:1px solid #c9d2dc;background:#f3f7fb;border-radius:999px;padding:6px 10px;font-size:13px;cursor:pointer;min-height:36px}.ehi-chip.off{opacity:.4;text-decoration:line-through}'
    + '.ehi-j h4{margin:14px 0 4px;font-size:14px;color:#185fa0;text-transform:capitalize;border-bottom:1px solid #e3e8ee;padding-bottom:3px}.ehi-j ul{list-style:none;margin:0;padding:0}'
    + '.ehi-j li{display:flex;gap:8px;padding:5px 0;border-bottom:1px dashed #eef1f4;font-size:14px}.ehi-j li.prevu{color:#667}.ehi-i{width:22px;text-align:center}.ehi-h{width:42px;color:#667;font-size:12.5px;padding-top:1px}.ehi-x{flex:1}.ehi-x small{color:#667}'
    + '.ehi-p{background:#eef3f8;border-radius:6px;padding:1px 5px}.ehi-l{border:0;background:#eaf2fb;color:#185fa0;border-radius:6px;padding:2px 6px;font-size:12px;cursor:pointer;margin-left:4px}.ehi-m{color:#5b6675;font-size:13px;margin-top:10px}';
  function init() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    poseBoutons(); new MutationObserver(poseBoutons).observe(document.body, { childList: true, subtree: true });
    addEventListener('hashchange', function () { if (location.hash === '#journal') open(); });
    if (location.hash === '#journal') setTimeout(open, 800);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.ErbmHisto = { open: open, evenements: evenements, jour: jour, version: VERSION };
})();
