/* Évolud · ERBM – ☀️ Ma journée (brief du matin) + 🔄 Tout récupérer + 🧭 guide des modules
   Conçu et développé par Saïd OUFQIR – fait par Saïd (ERBM 2026.12.5, 14/12/2026)
   Module autonome en LECTURE SEULE. Un seul écran pour démarrer la journée :
   - 🔄 Tout récupérer : VT Dalux puis planning Ubikey (robots déjà en place), l'un après l'autre ;
   - aujourd'hui : VT à faire (RDV du jour), RDV logements, tâches Ubikey du jour et en retard, tiroirs qui reviennent,
     découvertes urgentes, réserves ouvertes, demandes de diag amiante complémentaire à envoyer, réalisé d'hier ;
   - « Partager le brief » : texte prêt à envoyer à l'équipe (partage du téléphone ou copie) ;
   - 🧭 guide des modules ajoutés (à quoi ils servent + bouton pour les ouvrir).
   API : window.ErbmJournee.open(), .brief(), .toutRecuperer()
*/
(function () {
  'use strict';
  if (window.ErbmJournee) return;
  var VERSION = 'journee 1.0 (ERBM 2026.12.5)';
  var HK = function () { return window.ERBM_HOOK || {}; };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function jourLocal(d) { var x = new Date(d); if (isNaN(x)) return ''; return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  function jourDe(v) { if (!v) return ''; var s = String(v); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : jourLocal(s); }
  function decale(j, n) { var x = new Date(j + 'T12:00:00'); x.setDate(x.getDate() + n); return jourLocal(x); }
  function auj() { return jourLocal(new Date()); }
  function heure(v) { var d = new Date(v); return isNaN(d) || !/T\d/.test(String(v)) ? '' : ('0' + d.getHours()).slice(-2) + 'h' + ('0' + d.getMinutes()).slice(-2); }
  function logements() { try { return HK().logArr ? HK().logArr() : []; } catch (e) { return []; } }
  function nomLog(l) { return ['UG ' + (l.ug || '?'), l.num ? 'N° ' + l.num : '', l.adresse || ''].filter(Boolean).join(' · '); }
  function t(m) { try { if (typeof toast === 'function') return toast(m); } catch (e) { } }
  function vtFaite(l) { return !!(l.dalux || (l.vte && (l.vte.date || l.vte.ok))); }

  // ---------- collecte
  function brief() {
    var j0 = auj(), j1 = decale(j0, -1), L = logements(), B = { j: j0, vt: [], rdv: [], tir: [], dec: [], res: 0, resL: 0, uj: [], ur: [], dem: 0, demL: 0, hier: 0, hierDet: {}, nL: L.length };
    L.forEach(function (l) {
      var v = l.vte || {};
      if (v.rdv && jourDe(v.rdv) === j0 && !vtFaite(l)) B.vt.push({ l: l, h: heure(v.rdv) });
      (l.rdv || []).forEach(function (r) { if (jourDe(r.dt) === j0 && r.st !== 'Annulé') B.rdv.push({ l: l, r: r, h: heure(r.dt) }); });
      if (l.tir && l.tir.au && l.tir.au >= j0 && l.tir.au <= decale(j0, 7)) B.tir.push({ l: l, au: l.tir.au });
      (l.dec || []).forEach(function (d) { if (d.st !== 'Traitée' && (d.grav === 'Urgent sécurité' || /amiante/i.test(d.cat || ''))) B.dec.push({ l: l, d: d }); });
      var ro = (l.res || []).filter(function (r) { return r.etat !== 'levée'; }).length; if (ro) { B.res += ro; B.resL++; }
    });
    B.vt.sort(function (a, b) { return a.h.localeCompare(b.h); }); B.rdv.sort(function (a, b) { return a.h.localeCompare(b.h); });
    try { if (window.ErbmSuivi) ErbmSuivi.lignes().forEach(function (r) { if (r.st === 'jour') B.uj.push(r); else if (r.st === 'retard') B.ur.push(r); }); } catch (e) { }
    B.ur.sort(function (a, b) { return b.retard - a.retard; });
    try { if (window.ErbmAmiante) { var D = ErbmAmiante.demandes({}); B.demL = D.length; B.dem = D.reduce(function (s, x) { return s + x.dem.length; }, 0); } } catch (e) { }
    try { if (window.ErbmRealise) ErbmRealise.donnees().ev.forEach(function (e) { if (e.j === j1 && e.k.charAt(0) === 't') { B.hier++; B.hierDet[e.lib] = (B.hierDet[e.lib] || 0) + 1; } }); } catch (e) { }
    return B;
  }

  function texte(B) {
    var d = new Date(B.j + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    var s = '☀️ ERBM – brief du ' + d + '\n';
    s += '\n📋 VT à faire aujourd\'hui : ' + B.vt.length + (B.vt.length ? '\n' + B.vt.map(function (x) { return '  • ' + (x.h ? x.h + ' ' : '') + nomLog(x.l); }).join('\n') : '');
    if (B.rdv.length) s += '\n📅 RDV : ' + B.rdv.length + '\n' + B.rdv.map(function (x) { return '  • ' + (x.h ? x.h + ' ' : '') + (x.r.type || 'RDV') + ' – ' + nomLog(x.l); }).join('\n');
    s += '\n🎯 Planning Ubikey : ' + B.uj.length + ' tâche(s) aujourd\'hui · ' + B.ur.length + ' en retard';
    if (B.ur.length) s += '\n' + B.ur.slice(0, 8).map(function (r) { return '  • ' + r.t + ' – ' + nomLog(r.l) + ' (' + r.ent + ', ' + r.retard + ' j)'; }).join('\n');
    if (B.tir.length) s += '\n🔁 Retours de tiroir sous 7 jours : ' + B.tir.map(function (x) { return nomLog(x.l) + ' le ' + new Date(x.au + 'T12:00:00').toLocaleDateString('fr-FR'); }).join(' ; ');
    if (B.dec.length) s += '\n🔎 Découvertes urgentes : ' + B.dec.length;
    if (B.dem) s += '\n☢️ Diags amiante complémentaires à demander : ' + B.dem + ' zone(s) sur ' + B.demL + ' logement(s)';
    s += '\n⚠️ Réserves ouvertes : ' + B.res + (B.resL ? ' sur ' + B.resL + ' logement(s)' : '');
    s += '\n📈 Réalisé hier : ' + B.hier + ' tâche(s)' + (B.hier ? ' (' + Object.keys(B.hierDet).map(function (k) { return k + ' ' + B.hierDet[k]; }).join(', ') + ')' : '');
    return s + '\n\nBonne journée – Saïd';
  }

  // ---------- tout récupérer : Dalux puis Ubikey, l'un après l'autre
  var enCours = false;
  function attendre(cond, max) {
    return new Promise(function (ok) { var t0 = Date.now(); (function boucle() { if (cond() || Date.now() - t0 > max) return ok(); setTimeout(boucle, 800); })(); });
  }
  function dlgOuvert() { var d = document.getElementById('dlg'); return !!(d && d.classList.contains('on')) || !!document.getElementById('edxDlg'); }
  function toutRecuperer() {
    if (enCours) return t('Récupération déjà en cours…');
    if (HK().readonly) return t('Lecture seule');
    var Dx = window.ErbmDalux, Ub = window.ErbmUbikey;
    if (!Dx && !Ub) return t('Robots Dalux / Ubikey absents de cette version');
    var e = Dx && Dx.etat ? Dx.etat() : { cfg: false };
    if (!e.cfg) { fermer(); if (Dx) Dx.reglages(); return; }
    enCours = true; maj(); fermer();
    var avant = JSON.stringify(e.derniere || null);
    Dx.run();
    attendre(function () { return JSON.stringify((Dx.etat() || {}).derniere || null) !== avant; }, 240000)
      .then(function () { return attendre(function () { return !dlgOuvert(); }, 600000); })
      .then(function () { if (Ub) Ub.run(); })
      .then(function () { enCours = false; maj(); localStorage.setItem('erbm_tout_last', new Date().toISOString()); });
  }

  // ---------- écran
  var MODULES = [
    ['📤', 'Diags amiante complémentaires', 'Croise chaque travail prévu (tâches, fiche BPU, provisions, curage) avec le diag : zones non diagnostiquées à demander au client (Excel, PDF, mail) et travaux en zone amiantée.', function () { window.ErbmAmiante && ErbmAmiante.open(); }],
    ['🗓️', 'Journal du chantier', 'Tout ce qui s\'est passé un jour donné, sur tous les logements. Dans chaque fiche : 📜 Historique daté du logement (preuve face au client), PDF et CSV.', function () { window.ErbmHisto && ErbmHisto.open(); }],
    ['📈', 'Réalisé jour par jour', 'Nombre exact de tâches terminées aujourd\'hui, hier, 7 jours ; tableau tâche × jour ; export CSV.', function () { window.ErbmRealise && ErbmRealise.open(); }],
    ['🎯', 'Suivi du planning Ubikey', 'Retards, tâches du jour et de demain, ce qui bloque, respect par entreprise, message de relance.', function () { window.ErbmSuivi && ErbmSuivi.open(); }],
    ['🏙️', 'Cité en 3D', 'Une maison par logement, toit coloré selon l\'état, bulles d\'alerte cliquables.', function () { window.ErbmCite3D && ErbmCite3D.open(); }],
    ['📘', 'Réponse DTU', 'Une question technique (garde-corps, hauteur d\'allège…) : réponse appuyée sur le texte de référence, hors ligne.', function () { if (window.EvoludDTU) EvoludDTU.open(); }],
    ['🔄', 'Robots Dalux et Ubikey', 'Dalux : PDF de VT déposés dans le Drive ERBM_Dalux_VT. Ubikey : export .xlsx dans ERBM_Ubikey. « Tout récupérer » lance les deux.', toutRecuperer]
  ];
  function rendu() {
    var box = document.getElementById('ejoBody'); if (!box) return;
    var B = brief(), last = localStorage.getItem('erbm_tout_last');
    var k = function (n, lib, c, act) { return '<button class="ejo-k ' + (c || '') + '"' + (act ? ' data-ejo="' + act + '"' : '') + '><b>' + n + '</b><span>' + lib + '</span></button>'; };
    var h = '<div class="ejo-top"><button class="b p" data-ejo="tout"' + (enCours ? ' disabled' : '') + '>' + (enCours ? '⏳ Récupération…' : '🔄 Tout récupérer (Dalux + Ubikey)') + '</button><button class="b" data-ejo="share">📤 Partager le brief</button>'
      + '<span class="ejo-m">' + (last ? 'Dernière récupération : ' + esc(new Date(last).toLocaleString('fr-FR')) : 'Pas encore de récupération groupée sur cet appareil') + '</span></div>';
    h += '<div class="ejo-ks">' + k(B.vt.length, 'VT à faire aujourd\'hui', B.vt.length ? 'b' : '') + k(B.uj.length, 'tâches Ubikey du jour', '', 'suivi') + k(B.ur.length, 'tâches en retard', B.ur.length ? 'r' : 'g', 'suivi')
      + k(B.dem, 'zones diag amiante à demander', B.dem ? 'r' : 'g', 'amiante') + k(B.dec.length, 'découvertes urgentes', B.dec.length ? 'r' : 'g') + k(B.res, 'réserves ouvertes', B.res ? 'o' : 'g') + k(B.hier, 'tâches terminées hier', 'g', 'realise') + '</div>';
    var liste = function (titre, arr, f) { return arr.length ? '<h4>' + titre + '</h4><ul class="ejo-l">' + arr.map(f).join('') + '</ul>' : ''; };
    h += liste('📋 VT du jour', B.vt, function (x) { return '<li><button data-open="' + esc(x.l.id) + '">' + (x.h ? '<b>' + x.h + '</b> ' : '') + esc(nomLog(x.l)) + '</button></li>'; });
    h += liste('📅 RDV du jour', B.rdv, function (x) { return '<li><button data-open="' + esc(x.l.id) + '">' + (x.h ? '<b>' + x.h + '</b> ' : '') + esc((x.r.type || 'RDV') + ' – ' + nomLog(x.l)) + (x.r.qui ? ' <small>(' + esc(x.r.qui) + ')</small>' : '') + '</button></li>'; });
    h += liste('⏰ En retard au planning Ubikey', B.ur.slice(0, 10), function (r) { return '<li><button data-open="' + esc(r.l.id) + '"><b>' + esc(r.t || '') + '</b> – ' + esc(nomLog(r.l)) + ' <small>(' + esc(r.ent) + ', ' + r.retard + ' j' + (r.bloque.length ? ', bloqué par ' + esc(r.bloque.join(', ')) : '') + ')</small></button></li>'; });
    h += liste('🔁 Retours de tiroir sous 7 jours', B.tir, function (x) { return '<li><button data-open="' + esc(x.l.id) + '">' + esc(nomLog(x.l)) + ' <small>le ' + esc(new Date(x.au + 'T12:00:00').toLocaleDateString('fr-FR')) + '</small></button></li>'; });
    h += liste('🔎 Découvertes urgentes', B.dec, function (x) { return '<li><button data-open="' + esc(x.l.id) + '"><b>' + esc(x.d.cat || '') + '</b> – ' + esc(nomLog(x.l)) + '</button></li>'; });
    if (!B.nL) h += '<p class="ejo-m">Aucun logement chargé : faites une synchro.</p>';
    h += '<h4>🧭 Les modules ajoutés</h4><div class="ejo-mods">' + MODULES.map(function (m, i) { return '<button class="ejo-mod" data-mod="' + i + '"><b>' + m[0] + ' ' + esc(m[1]) + '</b><span>' + esc(m[2]) + '</span></button>'; }).join('') + '</div>';
    h += '<p class="ejo-m">' + esc(VERSION) + ' · conçu et développé par Saïd OUFQIR</p>';
    box.innerHTML = h;
  }
  function partager() {
    var s = texte(brief());
    if (navigator.share) { navigator.share({ title: 'Brief ERBM', text: s }).catch(function () { }); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s).then(function () { t('Brief copié'); }, function () { montrer(s); }); else montrer(s);
  }
  function montrer(s) { var b = document.getElementById('ejoBody'); if (!b) return; var ta = document.createElement('textarea'); ta.value = s; ta.style.cssText = 'width:100%;min-height:240px;font-size:14px'; b.insertBefore(ta, b.firstChild); ta.select(); }
  function open() {
    var d = document.getElementById('ejoDlg'); if (d) return rendu();
    d = document.createElement('div'); d.id = 'ejoDlg';
    var titre = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    d.innerHTML = '<div class="ejo-box" role="dialog" aria-label="Ma journée"><div class="ejo-h"><h3>☀️ Ma journée · ' + esc(titre) + '</h3><button class="b" id="ejoX" aria-label="Fermer">✕</button></div><div id="ejoBody"></div></div>';
    document.body.appendChild(d);
    document.getElementById('ejoX').onclick = fermer;
    d.addEventListener('click', function (e) {
      if (e.target === d) return fermer();
      var o = e.target.closest('[data-open]'); if (o) { var id = o.getAttribute('data-open'); fermer(); try { HK().openPanel(id); } catch (x) { } return; }
      var m = e.target.closest('[data-mod]'); if (m) { var f = MODULES[+m.getAttribute('data-mod')][3]; if (f !== toutRecuperer) fermer(); f(); return; }
      var b = e.target.closest('[data-ejo]'); if (!b) return; var a = b.getAttribute('data-ejo');
      if (a === 'tout') toutRecuperer(); else if (a === 'share') partager();
      else if (a === 'suivi' && window.ErbmSuivi) { fermer(); ErbmSuivi.open(); }
      else if (a === 'amiante' && window.ErbmAmiante) { fermer(); ErbmAmiante.open(); }
      else if (a === 'realise' && window.ErbmRealise) { fermer(); ErbmRealise.open(); }
    });
    document.addEventListener('keydown', echap);
    rendu();
  }
  function echap(e) { if (e.key === 'Escape') fermer(); }
  function fermer() { var d = document.getElementById('ejoDlg'); if (d) d.remove(); document.removeEventListener('keydown', echap); if (location.hash === '#journee') history.replaceState(null, '', location.pathname + '#tableau'); }
  function maj() { var b = document.getElementById('ejoTab'); if (b) b.textContent = enCours ? '⏳ Récupération…' : '☀️ Ma journée'; if (document.getElementById('ejoDlg')) rendu(); }

  function barreERBM() {
    var m = document.getElementById('main'); if (!m) return null;
    var b = document.getElementById('erbmBar');
    if (!b || b.parentNode !== m) { b = document.createElement('div'); b.id = 'erbmBar'; b.className = 'tools'; b.style.cssText = 'margin:0 0 12px;display:flex;flex-wrap:wrap;gap:8px'; m.insertBefore(b, m.firstChild); }
    return b;
  }
  function poseBoutons() {
    var h = location.hash || '#tableau';
    if (h === '#tableau' && !document.getElementById('ejoTab')) {
      var bar = barreERBM(); if (bar) { var b = document.createElement('button'); b.className = 'b p'; b.id = 'ejoTab'; b.type = 'button'; b.textContent = enCours ? '⏳ Récupération…' : '☀️ Ma journée'; b.onclick = open; bar.insertBefore(b, bar.firstChild); }
    }
  }
  var CSS = '#ejoDlg{position:fixed;inset:0;background:rgba(5,15,30,.55);z-index:9998;display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:12px}'
    + '#ejoDlg .ejo-box{background:#fff;color:#14202e;border-radius:14px;width:100%;max-width:900px;padding:14px 14px 18px;box-shadow:0 12px 40px rgba(0,0,0,.35)}'
    + '.ejo-h{display:flex;justify-content:space-between;align-items:center;gap:8px}.ejo-h h3{margin:0;font-size:20px;text-transform:none}.ejo-h .b{min-width:44px}'
    + '.ejo-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}.ejo-m{color:#5b6675;font-size:12.5px}'
    + '.ejo-ks{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}.ejo-k{all:unset;cursor:pointer;border:1px solid #dde3ea;border-left:5px solid #185fa0;border-radius:10px;padding:8px 10px;min-height:44px}.ejo-k:focus-visible{outline:2px solid #e8a33d}'
    + '.ejo-k b{display:block;font-size:26px;line-height:1.1}.ejo-k span{font-size:12.5px;color:#556}.ejo-k.r{border-left-color:#c0392b}.ejo-k.r b{color:#c0392b}.ejo-k.o{border-left-color:#d97706}.ejo-k.g{border-left-color:#1f9d55}.ejo-k.b{border-left-color:#185fa0}'
    + '#ejoDlg h4{margin:16px 0 6px;font-size:15px}.ejo-l{list-style:none;margin:0;padding:0}.ejo-l li button{all:unset;cursor:pointer;display:block;width:100%;padding:8px 6px;border-bottom:1px solid #eef1f4;font-size:14px;min-height:28px}.ejo-l small{color:#667}'
    + '.ejo-mods{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px}.ejo-mod{all:unset;cursor:pointer;border:1px solid #dde3ea;border-radius:10px;padding:10px;background:#f7fafc}.ejo-mod b{display:block;margin-bottom:3px}.ejo-mod span{font-size:13px;color:#4a5563}.ejo-mod:focus-visible{outline:2px solid #e8a33d}';
  function init() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    poseBoutons(); new MutationObserver(poseBoutons).observe(document.body, { childList: true, subtree: true });
    addEventListener('hashchange', function () { if (location.hash === '#journee') open(); });
    if (location.hash === '#journee') setTimeout(open, 900);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.ErbmJournee = { open: open, brief: brief, texte: texte, toutRecuperer: toutRecuperer, version: VERSION };
})();
