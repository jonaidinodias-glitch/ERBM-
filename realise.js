/* Évolud · ERBM – 📈 Réalisé jour par jour (indicateur du réalisé à l'instant T)
   Conçu et développé par Saïd OUFQIR – fait par Saïd (ERBM 2026.12.2, 14/12/2026)
   Module autonome, en LECTURE SEULE : il ne modifie aucune donnée ni aucune fonction de l'appli.
   Sources (déjà saisies dans l'appli) :
   - tâches intervenants (consignations, curage, incorporations, MEXT, placo… nettoyage final) : statut « Terminé » + date/heure ;
   - étapes de parcours (VTE, RDV, travaux, réception, réserves levées, retour locataire…) : date de l'étape cochée.
   Écran : chiffres du jour / hier / 7 jours / total, courbe des 30 derniers jours, tableau tâche × jour,
   détail cliquable (UG, adresse, qui, entreprise, heure), filtres parcours et entreprise, export CSV.
   Ouverture : bouton « 📈 Réalisé » (onglet Tableau et bouton rond) ou #realise dans l'adresse.
   API : window.ErbmRealise.open(), .donnees()
*/
(function () {
  'use strict';
  if (window.ErbmRealise) return;
  var VERSION = 'realise 1.0 (ERBM 2026.12.2)';
  var HK = function () { return window.ERBM_HOOK || {}; };
  var JOURS = 14;          // colonnes du tableau tâche × jour
  var COURBE = 30;         // jours de la courbe
  var etat = { parcours: 'tous', ent: '', vue: 'taches', sel: null };

  // ---------- dates (heure locale, jamais toISOString pour le jour)
  function jourLocal(d) { var x = new Date(d); if (isNaN(x)) return ''; return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  function jourDe(v) { if (!v) return ''; var s = String(v); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : jourLocal(s); }
  function decale(j, n) { var x = new Date(j + 'T12:00:00'); x.setDate(x.getDate() + n); return jourLocal(x); }
  function auj() { return jourLocal(new Date()); }
  function court(j) { var x = new Date(j + 'T12:00:00'); return x.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'numeric' }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ---------- collecte des événements « fait »
  function logements() { try { return HK().logArr ? HK().logArr() : []; } catch (e) { return []; } }
  function nomLog(l) { return ['UG ' + (l.ug || '?'), l.num ? 'N° ' + l.num : '', l.adresse || ''].filter(Boolean).join(' · '); }
  function parcoursOk(l) { return etat.parcours === 'tous' || l.parcours === etat.parcours; }

  function donnees() {
    var TK = HK().TK || [], etapes = HK().etapes || function () { return []; };
    var L = logements(), ev = [], ents = {};
    L.forEach(function (l) {
      var tk = l.tk || {};
      TK.forEach(function (t) {
        var s = tk[t.id]; if (!s) return;
        if (s.ent) ents[s.ent] = 1;
        if (s.st !== 'ok') return;
        var j = jourDe(s.at || s.upd); if (!j) return;
        ev.push({ k: 't:' + t.id, lib: t.lib, ph: t.ph, j: j, h: s.at || '', l: l, par: s.by || '', ent: s.ent || '' });
      });
      var E = etapes(l), et = l.et || {};
      E.forEach(function (lib, i) {
        var v = et[i]; if (!v) return;
        var j = jourDe(v); if (!j) return;
        ev.push({ k: 'e:' + lib, lib: lib, ph: 'Étapes du parcours', j: j, h: '', l: l, par: '', ent: '' });
      });
    });
    return { L: L, ev: ev, ents: Object.keys(ents).sort(), TK: TK };
  }

  // nombre de logements concernés par une tâche (hors « non prévu »)
  function concernes(L, t) { return L.filter(function (l) { var s = (l.tk || {})[t.id]; return !(s && s.st === 'np'); }).length; }

  // ---------- rendu
  function filtre(ev) {
    return ev.filter(function (e) { return parcoursOk(e.l) && (!etat.ent || e.ent === etat.ent); });
  }

  function rendu() {
    var box = document.getElementById('erzBody'); if (!box) return;
    var D = donnees(), L = D.L.filter(parcoursOk), EV = filtre(D.ev), j0 = auj();
    var tasks = EV.filter(function (e) { return e.k.charAt(0) === 't'; });
    var cpt = function (arr, j) { return arr.filter(function (e) { return e.j === j; }).length; };
    var sur7 = tasks.filter(function (e) { return e.j > decale(j0, -7) && e.j <= j0; }).length;
    var html = '';
    if (!D.L.length) { box.innerHTML = '<p class="erz-n">Aucun logement chargé : faites une synchro, puis rouvrez cet écran.</p>'; return; }

    // chiffres clés
    html += '<div class="erz-k">'
      + kpi(cpt(tasks, j0), 'tâches terminées aujourd\'hui', 'a')
      + kpi(cpt(tasks, decale(j0, -1)), 'hier')
      + kpi(sur7, '7 derniers jours')
      + kpi(tasks.length, 'au total (' + L.length + ' logements)')
      + '</div>';

    // courbe 30 jours (barres HTML)
    var jours = [], max = 1;
    for (var i = COURBE - 1; i >= 0; i--) { var j = decale(j0, -i), n = cpt(tasks, j); jours.push([j, n]); if (n > max) max = n; }
    html += '<h4>Tâches terminées par jour · 30 derniers jours</h4><div class="erz-c" role="img" aria-label="Tâches terminées par jour">'
      + jours.map(function (x) {
        var we = [0, 6].indexOf(new Date(x[0] + 'T12:00:00').getDay()) >= 0;
        return '<button class="erz-b' + (x[0] === j0 ? ' auj' : '') + (we ? ' we' : '') + '" data-jour="' + x[0] + '" title="' + esc(court(x[0]) + ' : ' + x[1] + ' tâche(s)') + '">'
          + '<i style="height:' + Math.round(x[1] / max * 100) + '%"></i><span>' + (x[1] || '') + '</span></button>';
      }).join('') + '</div><div class="erz-cx"><span>' + court(jours[0][0]) + '</span><span>aujourd\'hui</span></div>';

    // tableau tâche × jour
    var cols = []; for (var c = JOURS - 1; c >= 0; c--) cols.push(decale(j0, -c));
    var lignes = [], groupe = '';
    D.TK.forEach(function (t) {
      var mine = tasks.filter(function (e) { return e.k === 't:' + t.id; });
      lignes.push({ g: t.ph, k: 't:' + t.id, lib: t.lib, tot: mine.length, conc: concernes(L, t), ev: mine });
    });
    var etp = {}; EV.filter(function (e) { return e.k.charAt(0) === 'e'; }).forEach(function (e) { (etp[e.k] = etp[e.k] || []).push(e); });
    Object.keys(etp).forEach(function (k) { lignes.push({ g: 'Étapes du parcours', k: k, lib: k.slice(2), tot: etp[k].length, conc: null, ev: etp[k] }); });
    var maxCell = 1; lignes.forEach(function (r) { cols.forEach(function (j) { var n = cpt(r.ev, j); if (n > maxCell) maxCell = n; }); });

    html += '<h4>Détail par tâche · ' + JOURS + ' derniers jours <small>(touchez un chiffre pour voir les logements)</small></h4>'
      + '<div class="erz-s"><table class="erz-t"><thead><tr><th class="erz-l">Tâche</th><th>Total</th>'
      + cols.map(function (j) { return '<th class="' + (j === j0 ? 'auj' : '') + '">' + esc(court(j)) + '</th>'; }).join('') + '</tr></thead><tbody>';
    lignes.forEach(function (r) {
      if (r.g !== groupe) { groupe = r.g; html += '<tr class="erz-g"><td colspan="' + (cols.length + 2) + '">' + esc(groupe) + '</td></tr>'; }
      var pc = r.conc ? Math.round(r.tot / r.conc * 100) : null;
      html += '<tr><td class="erz-l">' + esc(r.lib) + '</td><td class="erz-tot"><button data-k="' + esc(r.k) + '" data-j="">' + r.tot
        + (r.conc != null ? '<small> / ' + r.conc + '</small>' : '') + '</button>'
        + (pc != null ? '<span class="erz-p"><i style="width:' + Math.min(pc, 100) + '%"></i></span>' : '') + '</td>'
        + cols.map(function (j) {
          var n = cpt(r.ev, j); if (!n) return '<td class="' + (j === j0 ? 'auj' : '') + '"></td>';
          var a = 0.15 + 0.85 * n / maxCell;
          return '<td class="' + (j === j0 ? 'auj' : '') + '"><button data-k="' + esc(r.k) + '" data-j="' + j + '" style="background:rgba(24,95,160,' + a.toFixed(2) + ');color:' + (a > .55 ? '#fff' : '#0b2340') + '">' + n + '</button></td>';
        }).join('') + '</tr>';
    });
    html += '</tbody></table></div>';

    // détail sélectionné
    if (etat.sel) {
      var sel = EV.filter(function (e) { return e.k === etat.sel.k && (!etat.sel.j || e.j === etat.sel.j); })
        .sort(function (a, b) { return String(b.h || b.j).localeCompare(String(a.h || a.j)); });
      var libSel = (sel[0] && sel[0].lib) || ((D.TK.filter(function (t) { return 't:' + t.id === etat.sel.k; })[0] || {}).lib) || etat.sel.k.slice(2);
      html += '<div class="erz-d" id="erzDet"><h4>' + esc(libSel) + (etat.sel.j ? ' · ' + esc(court(etat.sel.j)) : ' · tout') + ' · ' + sel.length + ' logement(s)</h4>'
        + (sel.length ? '<ul>' + sel.map(function (e) {
          return '<li><b>' + esc(nomLog(e.l)) + '</b><span>' + esc(court(e.j)) + (e.h && e.h.length > 10 ? ' ' + esc(new Date(e.h).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })) : '')
            + (e.par ? ' · ' + esc(e.par) : '') + (e.ent ? ' (' + esc(e.ent) + ')' : '') + '</span></li>';
        }).join('') + '</ul>' : '<p class="erz-n">Aucun.</p>') + '</div>';
    }
    html += '<p class="erz-n">Compté : tâches au statut « Terminé » (date du passage à Terminé) et étapes cochées (date de l\'étape). « Non prévu » n\'est pas compté. '
      + 'Une tâche repassée à Terminé est datée de son dernier changement.<br>' + VERSION + ' · conçu et développé par Saïd OUFQIR</p>';
    box.innerHTML = html;
  }
  function kpi(n, lib, cl) { return '<div class="erz-kp ' + (cl || '') + '"><b>' + n + '</b><span>' + esc(lib) + '</span></div>'; }

  // ---------- export CSV (tous les événements filtrés)
  function csv() {
    var D = donnees(), EV = filtre(D.ev).sort(function (a, b) { return a.j.localeCompare(b.j); });
    var q = function (v) { v = String(v == null ? '' : v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var rows = [['date', 'heure', 'type', 'tâche / étape', 'phase', 'UG', 'N°', 'adresse', 'parcours', 'fait par', 'entreprise']];
    EV.forEach(function (e) {
      rows.push([e.j, e.h && e.h.length > 10 ? new Date(e.h).toLocaleTimeString('fr-FR') : '', e.k.charAt(0) === 't' ? 'tâche' : 'étape', e.lib, e.ph, e.l.ug || '', e.l.num || '', e.l.adresse || '', e.l.parcours || '', e.par, e.ent]);
    });
    var txt = '﻿' + rows.map(function (r) { return r.map(q).join(';'); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' }));
    a.download = 'ERBM_realise_' + auj() + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ---------- fenêtre
  function open() {
    if (document.getElementById('erzDlg')) return rendu();
    var D = donnees(), d = document.createElement('div'); d.id = 'erzDlg';
    d.innerHTML = '<div class="erz-box" role="dialog" aria-label="Réalisé jour par jour">'
      + '<div class="erz-h"><h3>📈 Réalisé jour par jour</h3><button class="b" id="erzX" aria-label="Fermer">✕</button></div>'
      + '<div class="erz-f"><label>Parcours <select id="erzP"><option value="tous">Tous</option><option value="GR">GR · site occupé</option><option value="TIR">ATH · tiroir</option></select></label>'
      + '<label>Entreprise <select id="erzE"><option value="">Toutes</option>' + D.ents.map(function (e) { return '<option>' + esc(e) + '</option>'; }).join('') + '</select></label>'
      + '<button class="b" id="erzCsv">⬇ Export CSV</button></div><div id="erzBody"></div></div>';
    document.body.appendChild(d);
    document.getElementById('erzP').value = etat.parcours; document.getElementById('erzE').value = etat.ent;
    document.getElementById('erzX').onclick = fermer;
    document.getElementById('erzP').onchange = function (e) { etat.parcours = e.target.value; etat.sel = null; rendu(); };
    document.getElementById('erzE').onchange = function (e) { etat.ent = e.target.value; etat.sel = null; rendu(); };
    document.getElementById('erzCsv').onclick = csv;
    d.addEventListener('click', function (e) {
      if (e.target === d) return fermer();
      var b = e.target.closest('button[data-k]'), j = e.target.closest('button[data-jour]');
      if (b) { etat.sel = { k: b.dataset.k, j: b.dataset.j }; rendu(); var x = document.getElementById('erzDet'); if (x) x.scrollIntoView({ block: 'nearest' }); }
      else if (j) { etat.sel = null; etat.jour = j.dataset.jour; listeJour(j.dataset.jour); }
    });
    document.addEventListener('keydown', echap);
    rendu();
  }
  function listeJour(j) {
    var EV = filtre(donnees().ev).filter(function (e) { return e.j === j && e.k.charAt(0) === 't'; }), c = {};
    EV.forEach(function (e) { c[e.lib] = (c[e.lib] || 0) + 1; });
    rendu();
    var box = document.getElementById('erzBody'), p = document.createElement('div'); p.className = 'erz-d'; p.id = 'erzDet';
    p.innerHTML = '<h4>' + esc(court(j)) + ' · ' + EV.length + ' tâche(s) terminée(s)</h4>' + (EV.length ? '<ul>' + Object.keys(c).sort(function (a, b) { return c[b] - c[a]; })
      .map(function (k) { return '<li><b>' + esc(k) + '</b><span>' + c[k] + '</span></li>'; }).join('') + '</ul>' : '<p class="erz-n">Aucune tâche terminée ce jour-là.</p>');
    var h = box.querySelector('h4:nth-of-type(2)'); box.insertBefore(p, h); p.scrollIntoView({ block: 'nearest' });
  }
  function echap(e) { if (e.key === 'Escape') fermer(); }
  function fermer() { var d = document.getElementById('erzDlg'); if (d) d.remove(); document.removeEventListener('keydown', echap); if (location.hash === '#realise') history.replaceState(null, '', location.pathname + '#tableau'); }

  // ---------- boutons d'accès
function barreERBM() {   // barre d'outils des modules ajoutés, en haut de l'écran courant (recréée à chaque affichage) – fait par Saïd
    var m = document.getElementById('main'); if (!m) return null;
    var b = document.getElementById('erbmBar');
    if (!b || b.parentNode !== m) { b = document.createElement('div'); b.id = 'erbmBar'; b.className = 'tools'; b.style.cssText = 'margin:0 0 12px;display:flex;flex-wrap:wrap;gap:8px'; m.insertBefore(b, m.firstChild); }
    return b;
  }
  function poseBoutons() {
    if (!document.getElementById('erzFab')) {
      var f = document.createElement('button'); f.id = 'erzFab'; f.type = 'button'; f.title = 'Réalisé jour par jour'; f.setAttribute('aria-label', 'Réalisé jour par jour');
      f.textContent = '📈'; f.onclick = open; document.body.appendChild(f);
    }
    var h = location.hash || '#tableau';
    if (h === '#tableau' && !document.getElementById('erzTab')) {
      var t = barreERBM();
      if (t) { var b = document.createElement('button'); b.className = 'b p'; b.id = 'erzTab'; b.type = 'button'; b.textContent = '📈 Réalisé jour par jour'; b.onclick = open; t.insertBefore(b, t.firstChild); }
    }
  }

  var CSS = '#erzDlg{position:fixed;inset:0;background:rgba(5,15,30,.55);z-index:9998;display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:12px}'
    + '#erzDlg .erz-box{background:#fff;color:#14202e;border-radius:14px;width:100%;max-width:1100px;padding:14px 14px 18px;box-shadow:0 12px 40px rgba(0,0,0,.35)}'
    + '.erz-h{display:flex;justify-content:space-between;align-items:center;gap:8px}.erz-h h3{margin:0;font-size:20px}.erz-h .b{min-width:44px}'
    + '.erz-f{display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin:10px 0}.erz-f label{font-size:13px;font-weight:600;display:flex;flex-direction:column;gap:3px}'
    + '.erz-f select{font-size:16px;padding:8px;border:1px solid #c9d2dc;border-radius:8px;min-height:44px}'
    + '.erz-k{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px}.erz-kp{border:1px solid #dde3ea;border-left:5px solid #185fa0;border-radius:10px;padding:8px 10px}'
    + '.erz-kp b{display:block;font-size:28px;line-height:1.1}.erz-kp span{font-size:12.5px;color:#556}.erz-kp.a{border-left-color:#1f9d55}.erz-kp.a b{color:#1f9d55}'
    + '#erzDlg h4{margin:16px 0 6px;font-size:15px}#erzDlg h4 small{font-weight:400;color:#667}'
    + '.erz-c{display:grid;grid-template-columns:repeat(30,minmax(0,1fr));gap:3px;height:130px;align-items:end;border-bottom:1px solid #c9d2dc}'
    + '.erz-b{all:unset;cursor:pointer;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;position:relative}'
    + '.erz-b i{display:block;width:100%;background:#185fa0;border-radius:3px 3px 0 0;min-height:2px}.erz-b.we i{background:#8fb3d6}.erz-b.auj i{background:#1f9d55}'
    + '.erz-b span{font-size:10px;color:#334;position:absolute;top:0}.erz-b:focus-visible{outline:2px solid #e8a33d}'
    + '.erz-cx{display:flex;justify-content:space-between;font-size:11.5px;color:#667;margin-top:3px}'
    + '.erz-s{overflow-x:auto;border:1px solid #e3e8ee;border-radius:10px}.erz-t{border-collapse:collapse;width:100%;font-size:13px}'
    + '.erz-t th,.erz-t td{border-bottom:1px solid #eef1f4;padding:3px 4px;text-align:center;white-space:nowrap}.erz-t th{background:#0b2340;color:#fff;font-weight:600;font-size:11.5px;position:sticky;top:0}'
    + '.erz-t th.auj{background:#1f9d55}.erz-t td.auj{background:#f0faf4}.erz-l{text-align:left!important;position:sticky;left:0;background:#fff;min-width:170px}.erz-t th.erz-l{background:#0b2340}'
    + '.erz-t button{all:unset;cursor:pointer;display:inline-block;min-width:26px;padding:3px 5px;border-radius:5px;font-weight:700}.erz-t button:focus-visible{outline:2px solid #e8a33d}'
    + '.erz-tot{min-width:90px}.erz-tot small{font-weight:400;color:#667}.erz-p{display:block;height:4px;background:#e6ebf0;border-radius:2px;margin-top:2px}.erz-p i{display:block;height:100%;background:#1f9d55;border-radius:2px}'
    + '.erz-g td{background:#f3f6f9;text-align:left;font-weight:700;color:#185fa0;font-size:12px;position:sticky;left:0}'
    + '.erz-d{border:1px solid #cfe0f0;background:#f6faff;border-radius:10px;padding:8px 12px;margin-top:12px}.erz-d ul{margin:0;padding-left:18px}.erz-d li{margin:3px 0}.erz-d li span{color:#556;margin-left:6px;font-size:13px}'
    + '.erz-n{font-size:12.5px;color:#667;margin-top:12px}'
    + '#erzFab{position:fixed;right:14px;bottom:calc(140px + env(safe-area-inset-bottom));width:52px;height:52px;border-radius:50%;border:0;background:#0b2340;color:#fff;font-size:24px;box-shadow:0 4px 14px rgba(0,0,0,.3);z-index:900;cursor:pointer}'
    + '@media print{#erzFab{display:none}}';
  function init() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    poseBoutons(); new MutationObserver(poseBoutons).observe(document.body, { childList: true, subtree: true });
    addEventListener('hashchange', function () { if (location.hash === '#realise') open(); });
    if (location.hash === '#realise') setTimeout(open, 800);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.ErbmRealise = { open: open, donnees: donnees, version: VERSION };
})();
