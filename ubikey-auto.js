/* Évolud · ERBM – 🔄 Ubikey → ERBM (import automatique du planning Ubikey)
   Conçu et développé par Saïd OUFQIR – fait par Saïd (ERBM 2026.12.3, 14/12/2026)
   Module autonome : une seule ligne <script src="ubikey-auto.js"> dans index.html ; aucune fonction existante modifiée.
   Principe (même robot Google que Dalux → ERBM, version 1.1) :
   - l'export Excel (.xlsx) du planning Ubikey est déposé dans le dossier Google Drive « ERBM_Ubikey » ;
   - le bouton « 🔄 Ubikey → ERBM » (onglet Planning) prend le fichier LE PLUS RÉCENT, l'importe avec l'import Ubikey
     existant de l'appli (rattachement des post-its aux logements et aux tâches), puis le robot le range dans
     « ERBM_Ubikey/Importés » ; les plus anciens restants sont rangés aussi (ils sont dépassés) ;
   - à l'ouverture de l'appli, si un planning plus récent attend dans le dossier, un bandeau propose de l'importer.
   Réglage : le même que le robot Dalux (⚙️ dans l'onglet VT).
   API : window.ErbmUbikey.run(), .verifier()
*/
(function () {
  'use strict';
  if (window.ErbmUbikey) return;
  var VERSION = 'ubikey-auto 1.0 (ERBM 2026.12.3)';
  var K_CFG = 'erbm_dalux_auto_cfg', K_LAST = 'erbm_ubikey_auto_last', DOS = 'ERBM_Ubikey';
  var HK = function () { return window.ERBM_HOOK || {}; };
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function cfg() { return lsGet(K_CFG, { url: '', cle: '' }); }
  function t(m) { try { if (typeof toast === 'function') return toast(m); } catch (e) { } }
  function dire(m) { try { if (typeof info === 'function') return info(m); } catch (e) { } t(m); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function robot(action, extra) {
    var c = cfg();
    if (!c.url) return Promise.reject(new Error('robot non réglé (⚙️ dans l\'onglet VT)'));
    return fetch(c.url, { method: 'POST', body: JSON.stringify(Object.assign({ action: action, cle: c.cle, dossier: DOS }, extra || {})) })
      .then(function (r) { if (!r.ok) throw new Error('robot : erreur ' + r.status); return r.json(); })
      .then(function (j) { if (!j || !j.ok) throw new Error((j && j.error) || 'réponse du robot illisible'); return j; });
  }
  function fichier(b64, nom) {
    var bin = atob(b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    var type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    try { return new File([u], nom, { type: type }); } catch (e) { var b = new Blob([u], { type: type }); b.name = nom; return b; }
  }
  function enAttente() {
    return robot('liste').then(function (j) {
      if (j.dossier !== DOS) throw new Error('le robot Google n\'est pas à jour : collez la version 1.1 du script ERBM_Dalux (voir LIS_MOI)');
      return (j.fichiers || []).filter(function (f) { return /\.xlsx$/i.test(f.nom); }).sort(function (a, b) { return String(b.modif).localeCompare(String(a.modif)); });
    });
  }

  var enCours = false;
  function run() {
    if (enCours) return;
    if (HK().readonly) return t('Lecture seule');
    if (typeof HK().importPlan !== 'function') return dire('L\'import Ubikey de l\'appli est introuvable : mettez l\'appli à jour.');
    if (!cfg().url) return dire('Réglez d\'abord le robot : onglet VT › ⚙️ à côté de « Dalux → ERBM ».');
    enCours = true; maj(); fermeBandeau();
    t('Robot : recherche du planning Ubikey…');
    var F;
    enAttente().then(function (L) {
      if (!L.length) { dire('Aucun planning Ubikey dans le dossier Drive « ' + DOS + ' ».\nDéposez-y l\'export Excel (.xlsx) d\'Ubikey, sans le modifier.'); return; }
      F = L[0];
      t('Robot : téléchargement de ' + F.nom + '…');
      return robot('pdf', { id: F.id }).then(function (p) {
        return Promise.resolve(HK().importPlan({ files: [fichier(p.b64, F.nom)], value: '' }));
      }).then(function () {
        lsSet(K_LAST, { date: new Date().toISOString(), nom: F.nom, modif: F.modif });
        // le plus récent est importé : on range tous ceux du dossier (les anciens sont dépassés)
        return L.reduce(function (pr, f) { return pr.then(function () { return robot('ranger', { id: f.id }).catch(function () { }); }); }, Promise.resolve());
      });
    }).catch(function (e) { dire('Ubikey → ERBM : ' + (e.message || e) + '.'); })
      .then(function () { enCours = false; maj(); });
  }

  // ---------- vérification à l'ouverture : bandeau si un planning plus récent attend
  var derniereVerif = 0;
  function verifier(force) {
    if (!cfg().url || HK().readonly) return Promise.resolve(null);
    if (!force && Date.now() - derniereVerif < 10 * 60 * 1000) return Promise.resolve(null);   // au plus toutes les 10 min
    derniereVerif = Date.now();
    return enAttente().then(function (L) {
      var d = lsGet(K_LAST, null);
      if (L.length && (!d || String(L[0].modif) > String(d.modif || ''))) bandeau(L[0]);
      return L[0] || null;
    }).catch(function () { return null; });
  }
  function bandeau(f) {
    if (document.getElementById('eubBand')) return;
    var b = document.createElement('div'); b.id = 'eubBand'; b.setAttribute('role', 'status');
    b.innerHTML = '<span>📅 Nouveau planning Ubikey dans le Drive : <b>' + esc(f.nom) + '</b></span><button class="b p" id="eubGo">Importer</button><button class="b" id="eubNo" aria-label="Plus tard">Plus tard</button>';
    document.body.appendChild(b);
    document.getElementById('eubGo').onclick = run;
    document.getElementById('eubNo').onclick = fermeBandeau;
  }
  function fermeBandeau() { var b = document.getElementById('eubBand'); if (b) b.remove(); }

  function maj() {
    var b = document.getElementById('eubRun'); if (!b) return;
    var l = lsGet(K_LAST, null);
    b.textContent = enCours ? '⏳ Ubikey → ERBM…' : '🔄 Ubikey → ERBM (auto)';
    b.title = l ? 'Dernier import : ' + l.nom + ' le ' + new Date(l.date).toLocaleString('fr-FR') : 'Importe le dernier planning Ubikey déposé dans le Drive (ERBM_Ubikey)';
    b.disabled = enCours;
    var r = document.getElementById('eubRunR'); if (r) { r.disabled = enCours; r.title = b.title; }
  }
function barreERBM() {   // barre d'outils des modules ajoutés, en haut de l'écran courant (recréée à chaque affichage) – fait par Saïd
    var m = document.getElementById('main'); if (!m) return null;
    var b = document.getElementById('erbmBar');
    if (!b || b.parentNode !== m) { b = document.createElement('div'); b.id = 'erbmBar'; b.className = 'tools'; b.style.cssText = 'margin:0 0 12px;display:flex;flex-wrap:wrap;gap:8px'; m.insertBefore(b, m.firstChild); }
    return b;
  }
  function poseBouton() {
    // Réglages : à côté de l'import manuel du planning Ubikey
    var pf = document.querySelector('input.planfile');
    if (pf && !document.getElementById('eubRunR')) {
      var lab = pf.closest('label'), tl0 = lab && lab.parentNode;
      if (tl0) { var r = document.createElement('button'); r.className = 'b p'; r.id = 'eubRunR'; r.type = 'button'; r.textContent = '🔄 Ubikey → ERBM (auto, depuis le Drive)'; r.onclick = run; tl0.insertBefore(r, lab); }
    }
    if (location.hash !== '#planning' || document.getElementById('eubRun')) return;
    var tl = barreERBM(); if (!tl) return;
    var b = document.createElement('button'); b.className = 'b p'; b.id = 'eubRun'; b.type = 'button'; b.onclick = run;
    tl.insertBefore(b, tl.firstChild); maj();
  }

  var CSS = '#eubBand{position:fixed;left:50%;transform:translateX(-50%);top:calc(10px + env(safe-area-inset-top));z-index:9997;background:#0b2340;color:#fff;border-radius:12px;'
    + 'padding:8px 10px 8px 14px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;box-shadow:0 6px 24px rgba(0,0,0,.35);max-width:calc(100% - 20px);font-size:14px}'
    + '#eubBand .b{min-height:40px}';
  function init() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    poseBouton(); new MutationObserver(poseBouton).observe(document.body, { childList: true, subtree: true });
    setTimeout(verifier, 4000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(verifier, 1500); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.ErbmUbikey = { run: run, verifier: verifier, version: VERSION };
})();
