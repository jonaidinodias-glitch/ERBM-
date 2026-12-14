/* Évolud · ERBM – 🎯 Suivi du planning Ubikey : chaque tâche réalisée au bon moment
   Conçu et développé par Saïd OUFQIR – fait par Saïd (ERBM 2026.12.3, 14/12/2026)
   Module autonome, en LECTURE SEULE : il ne modifie aucune donnée ni aucune fonction de l'appli.
   Compare, ligne par ligne, le planning Ubikey importé (date de début / de fin de chaque post-it) au réel
   (tâches intervenants passées à « Terminé », avec leur date) :
   - EN RETARD : date de fin dépassée et tâche pas terminée → jours de retard, entreprise, ce qui bloque (tâche d'avant pas finie) ;
   - AUJOURD'HUI / DEMAIN / CETTE SEMAINE : ce qui doit être fait, par entreprise ;
   - FAIT EN RETARD : terminé après la date de fin prévue (écart en jours) ;
   - RESPECT PAR ENTREPRISE : % de tâches terminées à temps, retards en cours ;
   - message de relance prêt à envoyer par entreprise, export CSV, ouverture du logement en un appui.
   Les lignes Ubikey sans tâche reconnue (post-it libre) ne sont pas comptées : seul ce qui est suivi dans l'appli est jugé.
   Ouverture : bouton « 🎯 Suivi planning » (onglet Planning), bouton rond 🎯 (avec le nombre de retards) ou #suivi.
   API : window.ErbmSuivi.open(), .lignes()
*/
(function () {
  'use strict';
  if (window.ErbmSuivi) return;
  var VERSION = 'suivi-planning 1.0 (ERBM 2026.12.3)';
  var HK = function () { return window.ERBM_HOOK || {}; };
  var etat = { onglet: 'retard', ent: '', parcours: 'tous' };

  function jl(d) { var x = new Date(d); if (isNaN(x)) return ''; return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  function jourDe(v) { if (!v) return ''; var s = String(v); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : jl(s); }
  function auj() { return jl(new Date()); }
  function plus(j, n) { var x = new Date(j + 'T12:00:00'); x.setDate(x.getDate() + n); return jl(x); }
  function ecart(a, b) { return Math.round((new Date(a + 'T12:00:00') - new Date(b + 'T12:00:00')) / 864e5); }
  function finSemaine(j) { var x = new Date(j + 'T12:00:00'); x.setDate(x.getDate() + (7 - ((x.getDay() + 6) % 7)) - 1); return jl(x); }
  function court(j) { return j ? new Date(j + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) : ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nomLog(l) { return ['UG ' + (l.ug || '?'), l.num ? 'N° ' + l.num : '', l.adresse || ''].filter(Boolean).join(' · '); }

  // ---------- une ligne par post-it Ubikey rattaché à des tâches de l'appli
  function lignes() {
    var L = []; try { L = HK().logArr ? HK().logArr() : []; } catch (e) { }
    var TK = HK().TK || [], TKI = {}; TK.forEach(function (t) { TKI[t.id] = t; });
    var j0 = auj(), out = [];
    L.forEach(function (l) {
      var P = l.plan; if (!P || !P.items) return;
      var tk = l.tk || {};
      P.items.forEach(function (x) {
        if (x.j || x.free || !x.d) return;
        var ids = x.tid || [];
        if (!ids.length && !x.x) return;                    // post-it non suivi dans l'appli
        var fin = x.f && x.f >= x.d ? x.f : x.d;
        var etats = ids.map(function (id) { return tk[id] || { st: 'todo' }; });
        var fait = !!x.x || (ids.length > 0 && etats.every(function (s) { return s.st === 'ok' || s.st === 'np'; }));
        var dFait = '';
        if (fait && !x.x) etats.forEach(function (s) { if (s.st === 'ok') { var d = jourDe(s.at || s.upd); if (d > dFait) dFait = d; } });
        var encours = !fait && etats.some(function (s) { return s.st === 'go'; });
        // ce qui bloque : tâche précédente (ordre imposé) pas terminée
        var bloque = [];
        ids.forEach(function (id) {
          var t = TKI[id]; if (!t) return;
          (t.pre || []).forEach(function (p) { var s = tk[p]; if (!(s && (s.st === 'ok' || s.st === 'np')) && bloque.indexOf(TKI[p] ? TKI[p].lib : p) < 0) bloque.push(TKI[p] ? TKI[p].lib : p); });
        });
        var st;
        if (fait) st = dFait && dFait > fin ? 'faitRetard' : 'aTemps';
        else if (fin < j0) st = 'retard';
        else if (x.d <= j0) st = 'jour';
        else st = 'avenir';
        out.push({
          l: l, t: x.t, ids: ids, ent: x.ent || 'Non attribué', d: x.d, fin: fin, st: st, fait: fait, dFait: dFait, encours: encours,
          retard: st === 'retard' ? ecart(j0, fin) : st === 'faitRetard' ? ecart(dFait, fin) : 0, bloque: fait ? [] : bloque, coche: !!x.x
        });
      });
    });
    return out;
  }
  function filtrees() {
    return lignes().filter(function (r) { return (!etat.ent || r.ent === etat.ent) && (etat.parcours === 'tous' || r.l.parcours === etat.parcours); });
  }

  // ---------- rendu
  function rendu() {
    var box = document.getElementById('esvBody'); if (!box) return;
    var R = filtrees(), j0 = auj(), dem = plus(j0, 1), fs = finSemaine(j0);
    if (!lignes().length) { box.innerHTML = '<p class="esv-n">Aucun planning Ubikey importé, ou aucune ligne rattachée à une tâche. Importez le planning de la semaine dans l\'onglet Planning, puis rouvrez cet écran.</p>'; return; }
    var retard = R.filter(function (r) { return r.st === 'retard'; }).sort(function (a, b) { return b.retard - a.retard; });
    var jour = R.filter(function (r) { return !r.fait && r.d <= j0 && r.fin >= j0; });
    var demain = R.filter(function (r) { return !r.fait && r.d === dem; });
    var semaine = R.filter(function (r) { return !r.fait && r.d > dem && r.d <= fs; });
    var echues = R.filter(function (r) { return r.fin < j0 || r.fait; });
    var aTemps = R.filter(function (r) { return r.st === 'aTemps'; }).length, fr = R.filter(function (r) { return r.st === 'faitRetard'; });
    var taux = echues.length ? Math.round(aTemps / echues.length * 100) : null;
    var logRet = {}; retard.forEach(function (r) { logRet[r.l.id] = 1; });

    var h = '<div class="esv-k">'
      + kpi(retard.length, 'tâches en retard · ' + Object.keys(logRet).length + ' logement(s)', retard.length ? 'r' : 'g', 'retard')
      + kpi(jour.length, 'à faire aujourd\'hui', 'o', 'jour')
      + kpi(demain.length, 'prévues demain', '', 'demain')
      + kpi(semaine.length, 'reste cette semaine', '', 'semaine')
      + kpi(taux == null ? '–' : taux + ' %', 'faites à temps (' + aTemps + ' / ' + echues.length + ')', taux == null ? '' : taux >= 90 ? 'g' : taux >= 70 ? 'o' : 'r', 'ent')
      + kpi(fr.length, 'faites en retard', fr.length ? 'o' : '', 'faitRetard')
      + '</div>';

    var O = {
      retard: ['En retard', retard, 'Rien en retard : toutes les tâches dont la date de fin est passée sont terminées.'],
      jour: ['Aujourd\'hui', jour, 'Aucune tâche prévue aujourd\'hui.'],
      demain: ['Demain', demain, 'Aucune tâche prévue demain.'],
      semaine: ['Cette semaine', semaine, 'Plus rien de prévu cette semaine.'],
      faitRetard: ['Faites en retard', fr.sort(function (a, b) { return b.retard - a.retard; }), 'Aucune tâche terminée après sa date de fin.'],
      ent: ['Par entreprise', null, '']
    };
    h += '<div class="esv-o" role="tablist">' + Object.keys(O).map(function (k) {
      return '<button role="tab" aria-selected="' + (etat.onglet === k) + '" class="' + (etat.onglet === k ? 'on' : '') + '" data-o="' + k + '">' + esc(O[k][0]) + (O[k][1] ? ' (' + O[k][1].length + ')' : '') + '</button>';
    }).join('') + '</div>';

    if (etat.onglet === 'ent') h += tableEnt(R);
    else {
      var liste = O[etat.onglet][1];
      if (!liste.length) h += '<p class="esv-vide">' + esc(O[etat.onglet][2]) + '</p>';
      else {
        var parEnt = {}; liste.forEach(function (r) { (parEnt[r.ent] = parEnt[r.ent] || []).push(r); });
        Object.keys(parEnt).sort(function (a, b) { return parEnt[b].length - parEnt[a].length; }).forEach(function (e) {
          h += '<div class="esv-e"><div class="esv-eh"><h4>' + esc(e) + ' <span>' + parEnt[e].length + '</span></h4>'
            + (etat.onglet !== 'faitRetard' ? '<button class="b" data-relance="' + esc(e) + '">📋 Message ' + (etat.onglet === 'retard' ? 'de relance' : 'du programme') + '</button>' : '') + '</div><ul>'
            + parEnt[e].map(ligneHtml).join('') + '</ul></div>';
        });
      }
    }
    h += '<p class="esv-n">Jugé sur la <b>date de fin</b> de chaque post-it Ubikey (ou sa date de début s\'il n\'en a pas) et la date où la tâche est passée à « Terminé » dans l\'appli. '
      + 'Post-it barré dans Ubikey = fait. Post-its libres et tâches non reconnues : non comptés.<br>' + VERSION + ' · conçu et développé par Saïd OUFQIR</p>';
    box.innerHTML = h;
  }
  function kpi(n, lib, cl, o) { return '<button class="esv-kp ' + (cl || '') + '" data-o="' + o + '"><b>' + n + '</b><span>' + esc(lib) + '</span></button>'; }
  function ligneHtml(r) {
    var info = r.st === 'retard' ? '<b class="r">' + r.retard + ' j de retard</b> · prévu ' + (r.d === r.fin ? 'le ' + esc(court(r.fin)) : 'du ' + esc(court(r.d)) + ' au ' + esc(court(r.fin)))
      : r.st === 'faitRetard' ? '<b class="o">+' + r.retard + ' j</b> · fini le ' + esc(court(r.dFait)) + ', prévu au plus tard le ' + esc(court(r.fin))
        : 'prévu ' + (r.d === r.fin ? 'le ' + esc(court(r.d)) : 'du ' + esc(court(r.d)) + ' au ' + esc(court(r.fin)));
    return '<li><button class="esv-l" data-log="' + esc(r.l.id) + '"><span class="t">' + esc(r.t) + '</span><span class="w">' + esc(nomLog(r.l)) + '</span>'
      + '<span class="i">' + info + (r.encours ? ' · <b class="b">en cours</b>' : '') + (r.bloque.length ? ' · <b class="r">⛔ attend : ' + esc(r.bloque.join(', ')) + '</b>' : '') + '</span></button></li>';
  }
  function tableEnt(R) {
    var E = {}, j0 = auj();
    R.forEach(function (r) {
      var e = E[r.ent] = E[r.ent] || { tot: 0, ech: 0, temps: 0, fr: 0, ret: 0, jr: 0 };
      e.tot++; if (r.fin < j0 || r.fait) e.ech++;
      if (r.st === 'aTemps') e.temps++; else if (r.st === 'faitRetard') e.fr++; else if (r.st === 'retard') { e.ret++; e.jr += r.retard; }
    });
    var k = Object.keys(E).sort(function (a, b) { return E[b].ret - E[a].ret || a.localeCompare(b); });
    return '<div class="esv-s"><table class="esv-t"><thead><tr><th>Entreprise</th><th>Faites à temps</th><th>Faites en retard</th><th>En retard</th><th>Retard moyen</th><th>Lignes</th></tr></thead><tbody>'
      + k.map(function (n) {
        var e = E[n], pc = e.ech ? Math.round(e.temps / e.ech * 100) : null;
        return '<tr><td class="g">' + esc(n) + '</td><td>' + (pc == null ? '–' : '<b class="' + (pc >= 90 ? 'gr' : pc >= 70 ? 'o' : 'r') + '">' + pc + ' %</b> <small>(' + e.temps + '/' + e.ech + ')</small>')
          + '</td><td>' + e.fr + '</td><td>' + (e.ret ? '<b class="r">' + e.ret + '</b>' : '0') + '</td><td>' + (e.ret ? Math.round(e.jr / e.ret) + ' j' : '–') + '</td><td>' + e.tot + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  // ---------- message de relance / programme
  function message(ent) {
    var j0 = auj(), R = filtrees().filter(function (r) { return r.ent === ent; }), txt;
    if (etat.onglet === 'retard') {
      var A = R.filter(function (r) { return r.st === 'retard'; }).sort(function (a, b) { return b.retard - a.retard; });
      txt = 'Bonjour,\nSuivi du planning ERBM au ' + new Date().toLocaleDateString('fr-FR') + ' – ' + ent + ' : ' + A.length + ' tâche(s) en retard.\n\n'
        + A.map(function (r) { return '• ' + nomLog(r.l) + ' – ' + r.t + ' – prévu au plus tard le ' + new Date(r.fin + 'T12:00').toLocaleDateString('fr-FR') + ' (' + r.retard + ' j de retard)' + (r.bloque.length ? ' – attend : ' + r.bloque.join(', ') : ''); }).join('\n')
        + '\n\nMerci de nous indiquer la date de réalisation de chaque tâche, ou ce qui vous bloque.\nCordialement';
    } else {
      var lim = etat.onglet === 'jour' ? [j0, j0] : etat.onglet === 'demain' ? [plus(j0, 1), plus(j0, 1)] : [plus(j0, 2), finSemaine(j0)];
      var B = R.filter(function (r) { return !r.fait && (etat.onglet === 'jour' ? (r.d <= j0 && r.fin >= j0) : (r.d >= lim[0] && r.d <= lim[1])); }).sort(function (a, b) { return a.d.localeCompare(b.d); });
      txt = 'Bonjour,\nProgramme ERBM – ' + ent + ' – ' + (etat.onglet === 'jour' ? 'aujourd\'hui' : etat.onglet === 'demain' ? 'demain' : 'reste de la semaine') + ' :\n\n'
        + B.map(function (r) { return '• ' + court(r.d) + ' – ' + nomLog(r.l) + ' – ' + r.t + (r.bloque.length ? ' (attention : ' + r.bloque.join(', ') + ' pas terminé)' : ''); }).join('\n')
        + '\n\nMerci de confirmer.\nCordialement';
    }
    return txt;
  }
  function montreMessage(ent) {
    var txt = message(ent), d = document.createElement('div'); d.className = 'esv-m';
    d.innerHTML = '<div><h4>Message pour ' + esc(ent) + '</h4><textarea readonly rows="12">' + esc(txt) + '</textarea>'
      + '<div class="esv-mb"><button class="b" data-mx>Fermer</button>' + (navigator.share ? '<button class="b" data-ms>Partager</button>' : '') + '<button class="b p" data-mc>Copier</button></div></div>';
    document.getElementById('esvDlg').appendChild(d);
    d.querySelector('[data-mx]').onclick = function () { d.remove(); };
    d.querySelector('[data-mc]').onclick = function () {
      var ta = d.querySelector('textarea'); ta.select();
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { t('Message copié'); }, function () { try { document.execCommand('copy'); t('Message copié'); } catch (e) { t('Sélectionnez le texte puis copiez'); } });
    };
    var s = d.querySelector('[data-ms]'); if (s) s.onclick = function () { navigator.share({ title: 'Planning ERBM – ' + ent, text: txt }).catch(function () { }); };
  }
  function t(m) { try { if (typeof toast === 'function') return toast(m); } catch (e) { } }

  function csv() {
    var R = filtrees().sort(function (a, b) { return a.fin.localeCompare(b.fin); });
    var L = { retard: 'en retard', jour: 'en cours (aujourd\'hui)', avenir: 'à venir', aTemps: 'fait à temps', faitRetard: 'fait en retard' };
    var q = function (v) { v = String(v == null ? '' : v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var rows = [['UG', 'N°', 'adresse', 'parcours', 'tâche Ubikey', 'entreprise', 'début prévu', 'fin prévue', 'statut', 'terminé le', 'jours de retard', 'attend']];
    R.forEach(function (r) { rows.push([r.l.ug || '', r.l.num || '', r.l.adresse || '', r.l.parcours || '', r.t, r.ent, r.d, r.fin, L[r.st] || r.st, r.dFait, r.retard || '', r.bloque.join(', ')]); });
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + rows.map(function (r) { return r.map(q).join(';'); }).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = 'ERBM_suivi_planning_' + auj() + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ---------- fenêtre
  function open() {
    if (document.getElementById('esvDlg')) return rendu();
    var ents = {}; lignes().forEach(function (r) { ents[r.ent] = 1; });
    var d = document.createElement('div'); d.id = 'esvDlg';
    d.innerHTML = '<div class="esv-box" role="dialog" aria-label="Suivi du planning">'
      + '<div class="esv-h"><h3>🎯 Suivi du planning Ubikey</h3><button class="b" id="esvX" aria-label="Fermer">✕</button></div>'
      + '<div class="esv-f"><label>Entreprise <select id="esvE"><option value="">Toutes</option>' + Object.keys(ents).sort().map(function (e) { return '<option>' + esc(e) + '</option>'; }).join('') + '</select></label>'
      + '<label>Parcours <select id="esvP"><option value="tous">Tous</option><option value="GR">GR · site occupé</option><option value="TIR">ATH · tiroir</option></select></label>'
      + '<button class="b" id="esvCsv">⬇ Export CSV</button></div><div id="esvBody"></div></div>';
    document.body.appendChild(d);
    document.getElementById('esvE').value = etat.ent; document.getElementById('esvP').value = etat.parcours;
    document.getElementById('esvX').onclick = fermer;
    document.getElementById('esvE').onchange = function (e) { etat.ent = e.target.value; rendu(); };
    document.getElementById('esvP').onchange = function (e) { etat.parcours = e.target.value; rendu(); };
    document.getElementById('esvCsv').onclick = csv;
    d.addEventListener('click', function (e) {
      if (e.target === d) return fermer();
      var o = e.target.closest('[data-o]'), lg = e.target.closest('[data-log]'), rl = e.target.closest('[data-relance]');
      if (o) { etat.onglet = o.dataset.o; rendu(); }
      else if (rl) montreMessage(rl.dataset.relance);
      else if (lg) { var id = lg.dataset.log; fermer(); try { if (HK().openPanel) HK().openPanel(id); } catch (x) { } }
    });
    document.addEventListener('keydown', echap);
    rendu();
  }
  function echap(e) { if (e.key === 'Escape') { var m = document.querySelector('.esv-m'); if (m) m.remove(); else fermer(); } }
  function fermer() { var d = document.getElementById('esvDlg'); if (d) d.remove(); document.removeEventListener('keydown', echap); if (location.hash === '#suivi') history.replaceState(null, '', location.pathname + '#planning'); }

  // ---------- accès : bouton rond avec le nombre de retards + bouton dans l'onglet Planning
  var dernierCompte = -1, minuterie = null;
  function majBadge() {
    var f = document.getElementById('esvFab'); if (!f) return;
    var n = 0; try { n = lignes().filter(function (r) { return r.st === 'retard'; }).length; } catch (e) { }
    if (n === dernierCompte) return; dernierCompte = n;
    f.querySelector('span').textContent = n ? (n > 99 ? '99+' : String(n)) : '';
    f.querySelector('span').style.display = n ? '' : 'none';
    f.title = n ? n + ' tâche(s) du planning en retard' : 'Suivi du planning'; f.setAttribute('aria-label', f.title);
  }
function barreERBM() {   // barre d'outils des modules ajoutés, en haut de l'écran courant (recréée à chaque affichage) – fait par Saïd
    var m = document.getElementById('main'); if (!m) return null;
    var b = document.getElementById('erbmBar');
    if (!b || b.parentNode !== m) { b = document.createElement('div'); b.id = 'erbmBar'; b.className = 'tools'; b.style.cssText = 'margin:0 0 12px;display:flex;flex-wrap:wrap;gap:8px'; m.insertBefore(b, m.firstChild); }
    return b;
  }
  function poseBoutons() {
    if (!document.getElementById('esvFab')) {
      var f = document.createElement('button'); f.id = 'esvFab'; f.type = 'button'; f.innerHTML = '🎯<span></span>'; f.onclick = open; document.body.appendChild(f);
    }
    if ((location.hash === '#planning') && !document.getElementById('esvTab')) {
      var tl = barreERBM();
      if (tl) { var b = document.createElement('button'); b.className = 'b p'; b.id = 'esvTab'; b.type = 'button'; b.textContent = '🎯 Suivi planning (retards)'; b.onclick = open; tl.appendChild(b); }
    }
    clearTimeout(minuterie); minuterie = setTimeout(majBadge, 400);
  }

  var CSS = '#esvDlg{position:fixed;inset:0;background:rgba(5,15,30,.55);z-index:9998;display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:12px}'
    + '#esvDlg .esv-box{background:#fff;color:#14202e;border-radius:14px;width:100%;max-width:1000px;padding:14px 14px 18px;box-shadow:0 12px 40px rgba(0,0,0,.35)}'
    + '.esv-h{display:flex;justify-content:space-between;align-items:center}.esv-h h3{margin:0;font-size:20px}.esv-h .b{min-width:44px}'
    + '.esv-f{display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin:10px 0}.esv-f label{font-size:13px;font-weight:600;display:flex;flex-direction:column;gap:3px}'
    + '.esv-f select{font-size:16px;padding:8px;border:1px solid #c9d2dc;border-radius:8px;min-height:44px}'
    + '.esv-k{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px}'
    + '.esv-kp{all:unset;cursor:pointer;border:1px solid #dde3ea;border-left:5px solid #185fa0;border-radius:10px;padding:8px 10px}.esv-kp:focus-visible{outline:2px solid #e8a33d}'
    + '.esv-kp b{display:block;font-size:28px;line-height:1.1}.esv-kp span{font-size:12.5px;color:#556}'
    + '.esv-kp.r{border-left-color:#c62828}.esv-kp.r b{color:#c62828}.esv-kp.o{border-left-color:#e08a00}.esv-kp.o b{color:#b56f00}.esv-kp.g{border-left-color:#1f9d55}.esv-kp.g b{color:#1f9d55}'
    + '.esv-o{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0 8px}.esv-o button{font:inherit;font-size:14px;min-height:40px;padding:6px 12px;border-radius:20px;border:1px solid #c9d2dc;background:#fff;cursor:pointer}'
    + '.esv-o button.on{background:#0b2340;color:#fff;border-color:#0b2340}'
    + '.esv-e{border:1px solid #e3e8ee;border-radius:10px;margin:10px 0;overflow:hidden}.esv-eh{display:flex;justify-content:space-between;align-items:center;gap:8px;background:#f3f6f9;padding:6px 10px;flex-wrap:wrap}'
    + '.esv-eh h4{margin:0;font-size:15px}.esv-eh h4 span{background:#0b2340;color:#fff;border-radius:10px;padding:1px 8px;font-size:12px;margin-left:4px}'
    + '.esv-e ul{list-style:none;margin:0;padding:0}.esv-e li{border-top:1px solid #eef1f4}'
    + '.esv-l{all:unset;cursor:pointer;display:grid;grid-template-columns:minmax(0,1fr);gap:1px;padding:8px 10px;width:100%;box-sizing:border-box}.esv-l:hover{background:#f7fafd}.esv-l:focus-visible{outline:2px solid #e8a33d}'
    + '.esv-l .t{font-weight:700}.esv-l .w{font-size:13.5px;color:#334}.esv-l .i{font-size:13px;color:#556}'
    + '#esvDlg b.r{color:#c62828}#esvDlg b.o{color:#b56f00}#esvDlg b.gr{color:#1f9d55}#esvDlg b.b{color:#185fa0}'
    + '.esv-vide{padding:14px;background:#f0faf4;border-radius:10px;color:#1f6b3a;font-weight:600}'
    + '.esv-s{overflow-x:auto}.esv-t{border-collapse:collapse;width:100%;font-size:14px}.esv-t th{background:#0b2340;color:#fff;padding:6px 8px;text-align:left;font-size:12.5px}'
    + '.esv-t td{border-bottom:1px solid #eef1f4;padding:6px 8px}.esv-t td.g{font-weight:700}.esv-t small{color:#667}'
    + '.esv-n{font-size:12.5px;color:#667;margin-top:12px}'
    + '.esv-m{position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;padding:12px;z-index:9999}'
    + '.esv-m>div{background:#fff;border-radius:12px;padding:14px;width:100%;max-width:620px}.esv-m h4{margin:0 0 8px}.esv-m textarea{width:100%;box-sizing:border-box;font:14px/1.45 system-ui,sans-serif;padding:8px;border:1px solid #c9d2dc;border-radius:8px}'
    + '.esv-mb{display:flex;gap:8px;justify-content:flex-end;margin-top:8px;flex-wrap:wrap}'
    + '#esvFab{position:fixed;right:14px;bottom:calc(74px + env(safe-area-inset-bottom));width:52px;height:52px;border-radius:50%;border:0;background:#0b2340;color:#fff;font-size:24px;box-shadow:0 4px 14px rgba(0,0,0,.3);z-index:900;cursor:pointer}'
    + '#esvFab span{position:absolute;top:-4px;right:-4px;background:#c62828;color:#fff;font:700 12px/20px system-ui,sans-serif;min-width:20px;height:20px;border-radius:10px;padding:0 4px;box-sizing:border-box}'
    + '@media print{#esvFab{display:none}}';
  function init() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    poseBoutons(); new MutationObserver(poseBoutons).observe(document.body, { childList: true, subtree: true });
    addEventListener('hashchange', function () { if (location.hash === '#suivi') open(); });
    if (location.hash === '#suivi') setTimeout(open, 800);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.ErbmSuivi = { open: open, lignes: lignes, version: VERSION };
})();
