/* Évolud · ERBM – 🤖 Dalux → ERBM (récupération automatique des VT Dalux)
   Conçu et développé par Saïd OUFQIR – fait par Saïd (ERBM 2026.12.1, 14/12/2026)
   Module autonome, ajouté à la page par une seule ligne <script src="dalux-auto.js"> : ne modifie aucune fonction existante.
   Principe (même logique que le bouton Gamma → Évolud) :
   - les PDF « Visite technique INT » exportés de Dalux sont déposés dans le dossier Google Drive « ERBM_Dalux_VT »
     (depuis le téléphone : Dalux › Exporter en PDF › Partager › Drive ; depuis le PC : enregistrer dans ce dossier) ;
   - un bouton dans l'onglet VT récupère UNIQUEMENT les nouveaux PDF, les importe avec le moteur d'import Dalux
     existant de l'appli (rattachement au logement par N° et rue, réponses dans la fiche VTE, pages gardées),
     puis le robot range chaque PDF importé dans « ERBM_Dalux_VT/Importés » (les non rattachés restent à traiter) ;
   - le robot est un petit script Google séparé (ERBM_Dalux.gs) : le serveur de synchro d'Évolud n'est pas touché.
   API : window.ErbmDalux.run(), .reglages(), .etat()
*/
(function () {
  'use strict';
  if (window.ErbmDalux) return;
  var VERSION = 'dalux-auto 1.1 (ERBM 2026.12.1)';
  var K_CFG = 'erbm_dalux_auto_cfg', K_LAST = 'erbm_dalux_auto_last';

  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } }
  function cfg() { return lsGet(K_CFG, { url: '', cle: '' }); }
  function t(m) { try { if (typeof toast === 'function') return toast(m); } catch (e) { } console.log(m); }
  function dire(m) { try { if (typeof info === 'function') return info(m); } catch (e) { } t(m); }
  var HK = function () { return window.ERBM_HOOK || {}; };
  function lectureSeule() { try { return !!HK().readonly; } catch (e) { return false; } }

  // --- appel du robot Google (même format que la synchro : POST texte JSON, pas d'en-tête → pas de pré-vol CORS)
  function robot(action, extra) {
    var c = cfg();
    if (!c.url) return Promise.reject(new Error('robot Dalux non réglé'));
    var corps = Object.assign({ action: action, cle: c.cle }, extra || {});
    return fetch(c.url, { method: 'POST', body: JSON.stringify(corps) })
      .then(function (r) { if (!r.ok) throw new Error('robot Dalux : erreur ' + r.status); return r.json(); })
      .then(function (j) { if (!j || !j.ok) throw new Error((j && j.error) || 'réponse du robot illisible'); return j; });
  }

  function b64VersFichier(b64, nom) {
    var bin = atob(b64), n = bin.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    var f;
    try { f = new File([u], nom, { type: 'application/pdf' }); }
    catch (e) { f = new Blob([u], { type: 'application/pdf' }); f.name = nom; }
    return f;
  }

  // anti-doublon par identifiant du fichier Drive (les noms Dalux « 00VTINT - copier1.pdf » se répètent d'un export à l'autre)
  var K_IDS = 'erbm_dalux_auto_ids';
  function idsFaits() { return lsGet(K_IDS, {}); }
  function marqueFait(id) { var m = idsFaits(); m[id] = Date.now(); lsSet(K_IDS, m); }

  var enCours = false;
  function run() {
    if (enCours) return t('Récupération Dalux déjà en cours…');
    if (lectureSeule()) return t('Lecture seule');
    if (typeof HK().importDalux !== 'function') return dire('Le moteur d\'import Dalux de l\'appli est introuvable : mettez l\'appli à jour.');
    if (!cfg().url) return reglages(true);
    enCours = true; majBouton();
    var bilan = { vus: 0, nouveaux: 0, importes: 0, doublons: 0, ko: [] };
    t('Robot Dalux : recherche des nouvelles visites…');
    robot('liste').then(function (j) {
      var fichiers = (j.fichiers || []).filter(function (f) { return /\.pdf$/i.test(f.nom) || f.type === 'application/pdf'; });
      bilan.vus = fichiers.length;
      var aPrendre = [], suite = Promise.resolve();
      fichiers.forEach(function (f, i) {
        suite = suite.then(function () {
          // ce fichier Drive a déjà été importé (rangement raté la dernière fois) → on le range sans le réimporter
          if (idsFaits()[f.id]) { bilan.doublons++; return robot('ranger', { id: f.id }).catch(function () { }); }
          t('Robot Dalux : téléchargement ' + (i + 1) + '/' + fichiers.length + ' – ' + f.nom);
          return robot('pdf', { id: f.id }).then(function (p) { aPrendre.push({ f: f, fichier: b64VersFichier(p.b64, f.nom) }); })
            .catch(function (e) { bilan.ko.push(f.nom + ' : ' + (e.message || e)); });
        });
      });
      return suite.then(function () {
        bilan.nouveaux = aPrendre.length;
        if (!aPrendre.length) return;
        // un seul passage dans le moteur d'import existant (un seul message pour les non rattachés)
        var t0 = Date.now();
        return Promise.resolve(HK().importDalux({ files: aPrendre.map(function (x) { return x.fichier; }), value: '' }, false)).then(function () {
          var r = Promise.resolve();
          aPrendre.forEach(function (x) {
            if (importeDepuis(x.f.nom, t0)) { bilan.importes++; marqueFait(x.f.id); r = r.then(function () { return robot('ranger', { id: x.f.id }).catch(function () { }); }); }
            else bilan.ko.push(x.f.nom);
          });
          return r;
        });
      });
    }).then(function () {
      var m = bilan.vus === 0 ? 'Aucune nouvelle visite Dalux dans le dossier Drive « ERBM_Dalux_VT ».'
        : bilan.importes + ' visite(s) Dalux importée(s) et rangée(s)'
          + (bilan.doublons ? ' · ' + bilan.doublons + ' déjà dans l\'appli (rangée(s))' : '')
          + (bilan.ko.length ? '\nÀ traiter à la main (restent dans le dossier) : ' + bilan.ko.join(' ; ') : '');
      lsSet(K_LAST, { date: new Date().toISOString(), importes: bilan.importes, ko: bilan.ko.length });
      if (bilan.ko.length || bilan.vus === 0) dire(m); else t(m);
    }).catch(function (e) {
      dire('Robot Dalux : ' + (e.message || e) + '.\nVérifiez la connexion et le réglage du robot (bouton ⚙️ à côté).');
    }).then(function () { enCours = false; majBouton();  });
  }

  // importé pendant CE passage : un logement porte ce fichier et vient d'être enregistré
  function importeDepuis(nom, t0) {
    try { return HK().logArr().some(function (l) { return l.dalux && l.dalux.fichier === nom && (l._u || 0) >= t0; }); } catch (e) { return false; }
  }
  function compteDalux(nom) {
    try { return HK().logArr().filter(function (l) { return l.dalux && (!nom || l.dalux.fichier === nom); }).length; } catch (e) { return 0; }
  }

  // --- réglages : URL du robot + clé (enregistrés sur cet appareil)
  function reglages(puisLancer) {
    var c = cfg(), d = document.createElement('div');
    d.id = 'edxDlg';
    d.innerHTML = '<div class="edx-box" role="dialog" aria-label="Réglage du robot Dalux">'
      + '<h3>🤖 Robot Dalux → ERBM</h3>'
      + '<p>Collez l\'adresse <b>/exec</b> du script Google « ERBM_Dalux » et sa clé (voir LIS_MOI, étape par étape).</p>'
      + '<label>Adresse du robot<input id="edxUrl" inputmode="url" placeholder="https://script.google.com/macros/s/…/exec" value="' + esc2(c.url) + '"></label>'
      + '<label>Clé du robot<input id="edxCle" placeholder="ERBM-DX-…" value="' + esc2(c.cle) + '"></label>'
      + '<p class="edx-n" id="edxMsg"></p>'
      + '<div class="edx-b"><button class="b" id="edxX">Fermer</button><button class="b" id="edxT">Tester</button><button class="b p" id="edxOk">Enregistrer</button></div>'
      + '<p class="edx-n">' + VERSION + ' · conçu et développé par Saïd OUFQIR</p></div>';
    document.body.appendChild(d);
    function lire() { return { url: document.getElementById('edxUrl').value.trim(), cle: document.getElementById('edxCle').value.trim() }; }
    function ferme() { d.remove(); }
    document.getElementById('edxX').onclick = ferme;
    d.addEventListener('click', function (e) { if (e.target === d) ferme(); });
    document.getElementById('edxT').onclick = function () {
      var m = document.getElementById('edxMsg'), v = lire();
      if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(v.url)) { m.textContent = 'L\'adresse doit commencer par https://script.google.com/'; return; }
      lsSet(K_CFG, v); m.textContent = 'Test en cours…';
      robot('liste').then(function (j) { m.textContent = '✅ Robot joignable · ' + (j.fichiers || []).length + ' PDF en attente dans « ' + (j.dossier || 'ERBM_Dalux_VT') + ' ».'; })
        .catch(function (e) { m.textContent = '❌ ' + (e.message || e); });
    };
    document.getElementById('edxOk').onclick = function () {
      var v = lire();
      if (v.url && !/^https:\/\/script\.google(usercontent)?\.com\//.test(v.url)) { document.getElementById('edxMsg').textContent = 'L\'adresse doit commencer par https://script.google.com/'; return; }
      lsSet(K_CFG, v); ferme(); t('Robot Dalux enregistré'); majBouton();
      if (puisLancer && v.url) run();
    };
  }
  function esc2(s) { return String(s || '').replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // --- bouton dans l'onglet VT, à côté de « Robot Dalux : importer des VT (PDF) »
  function majBouton() {
    var b = document.getElementById('edxRun'); if (!b) return;
    var l = lsGet(K_LAST, null);
    b.textContent = enCours ? '⏳ Dalux → ERBM…' : '🔄 Dalux → ERBM (auto)';
    b.title = l ? 'Dernière récupération : ' + new Date(l.date).toLocaleString('fr-FR') + ' · ' + l.importes + ' importée(s)' : 'Récupère les nouvelles VT déposées dans le dossier Drive ERBM_Dalux_VT';
    b.disabled = enCours;
  }
  function poseBouton() {
    var inp = document.getElementById('daluxbulk');
    if (!inp || document.getElementById('edxRun')) return;
    var lab = inp.closest('label'); if (!lab || !lab.parentNode) return;
    var b = document.createElement('button'); b.className = 'b p'; b.id = 'edxRun'; b.type = 'button';
    b.onclick = run;
    var g = document.createElement('button'); g.className = 'b'; g.id = 'edxCfg'; g.type = 'button'; g.textContent = '⚙️'; g.title = 'Régler le robot Dalux';
    g.setAttribute('aria-label', 'Régler le robot Dalux'); g.onclick = function () { reglages(false); };
    lab.parentNode.insertBefore(b, lab); lab.parentNode.insertBefore(g, lab);
    majBouton();
  }

  var CSS = '#edxDlg{position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px}'
    + '#edxDlg .edx-box{background:#fff;color:#1b2533;border-radius:14px;max-width:460px;width:100%;padding:18px;box-shadow:0 10px 40px rgba(0,0,0,.3)}'
    + '#edxDlg h3{margin:0 0 8px}#edxDlg label{display:block;font-weight:600;font-size:14px;margin:10px 0}'
    + '#edxDlg input{display:block;width:100%;margin-top:4px;font-size:16px;padding:10px;border:1px solid #c9d2dc;border-radius:8px}'
    + '#edxDlg .edx-b{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:10px}.edx-n{font-size:12.5px;color:#5b6675}'
    + '#edxCfg{min-width:44px}';
  function init() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    poseBouton();
    new MutationObserver(poseBouton).observe(document.body, { childList: true, subtree: true });
    if (location.hash === '#dalux') setTimeout(run, 1500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  window.ErbmDalux = { run: run, reglages: reglages, etat: function () { return { cfg: !!cfg().url, derniere: lsGet(K_LAST, null), version: VERSION }; } };
})();
