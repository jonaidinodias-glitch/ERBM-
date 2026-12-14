/* Évolud · ERBM – 🏙️ Cité en 3D : le chantier vu d'en haut, chaque maison à la couleur de son état
   Conçu et développé par Saïd OUFQIR – fait par Saïd (ERBM 2026.12.4, 14/12/2026)
   Module autonome, en LECTURE SEULE, SANS BIBLIOTHÈQUE (moteur 3D maison sur <canvas>) : fonctionne hors ligne.
   - une rangée par rue, une maison par logement (rangée dans l'ordre des numéros), toit à la couleur de l'état :
       rouge = urgent (tâche du planning en retard, RDV de VT passé sans VT, livraison dépassée),
       orange = à surveiller (tâche prévue aujourd'hui/demain, VT faite à valider, réserves ouvertes),
       vert = OK / réceptionné, gris = pas démarré ;
     la hauteur du « remplissage » de la façade montre l'avancement du parcours (étapes cochées) ;
   - bulles flottantes accrochées à la cité : retards, aujourd'hui, VT à valider, réserves, réceptionnés → un appui ouvre l'écran concerné ;
   - glisser = tourner, molette / pincer = zoom, 2 doigts ou clic droit = déplacer, appui sur une maison = sa carte + « Ouvrir la fiche » ;
   - filtres : parcours GR / ATH, « urgents seulement ».
   Ouverture : bouton « 🏙️ Cité en 3D » (onglet Tableau) ou #cite3d.  API : window.ErbmCite3D.open(), .etats()
*/
(function () {
  'use strict';
  if (window.ErbmCite3D) return;
  var VERSION = 'cite3d 1.0 (ERBM 2026.12.4)';
  var HK = function () { return window.ERBM_HOOK || {}; };
  var COUL = { r: '#d93a2f', o: '#f0a020', v: '#2fa866', g: '#9aa3ad' };
  var LIB = { r: 'Urgent', o: 'À surveiller', v: 'OK', g: 'Pas démarré' };
  var reduit = false; try { reduit = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { }

  function jl(d) { var x = new Date(d); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nrm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim(); }

  // ---------- état de chaque logement
  function etats() {
    var L = []; try { L = HK().logArr ? HK().logArr() : []; } catch (e) { }
    var etapes = HK().etapes || function () { return []; };
    var j0 = jl(new Date()), dem = jl(Date.now() + 864e5), now = new Date().toISOString().slice(0, 16);
    var suivi = {}; try { if (window.ErbmSuivi) ErbmSuivi.lignes().forEach(function (r) { (suivi[r.l.id] = suivi[r.l.id] || []).push(r); }); } catch (e) { }
    return L.map(function (l) {
      var R = [], O = [], E = etapes(l), et = l.et || {}, n = E.length, fait = 0;
      for (var i = 0; i < n; i++) if (et[i]) fait++;
      var recu = E.indexOf('Réception') >= 0 && et[E.indexOf('Réception')];
      (suivi[l.id] || []).forEach(function (r) {
        if (r.st === 'retard') R.push(r.t + ' : ' + r.retard + ' j de retard');
        else if (!r.fait && r.d <= dem && r.fin >= j0) O.push(r.t + (r.d > j0 ? ' prévu demain' : ' prévu aujourd\'hui'));
      });
      var v = l.vte || {}, vtFaite = !!(l.dalux || v.date || v.ok);
      if (!vtFaite && v.rdv && v.rdv < now) R.push('RDV de VT passé sans VT');
      if (vtFaite && !v.ok) O.push('VT faite, à valider');
      var J = (l.plan && l.plan.jal) || {};
      if (J.livr && J.livr < j0 && !recu) R.push('Livraison prévue le ' + new Date(J.livr + 'T12:00').toLocaleDateString('fr-FR') + ' dépassée');
      var res = (l.res || []).filter(function (x) { return x.etat !== 'levée'; }).length;
      if (res) O.push(res + ' réserve(s) ouverte(s)');
      var st = R.length ? 'r' : O.length ? 'o' : (recu || fait > 0) ? 'v' : 'g';
      return { l: l, st: st, R: R, O: O, av: n ? fait / n : 0, recu: !!recu, vtValider: vtFaite && !v.ok, res: res };
    });
  }

  // ---------- disposition : rues en rangées, maisons dans l'ordre des numéros
  var M = null;   // modèle 3D
  function rueDe(l) { var a = String(l.adresse || 'Sans adresse').replace(/^\s*\d+\s*(bis|ter)?\s*,?\s*/i, '').trim(); return a || 'Sans adresse'; }
  function construire(E) {
    var rues = {};
    E.forEach(function (e) { var r = rueDe(e.l), k = nrm(r); (rues[k] = rues[k] || { nom: r, m: [] }).m.push(e); });
    var R = Object.keys(rues).map(function (k) { var x = rues[k]; x.m.sort(function (a, b) { return (parseInt(a.l.num) || 0) - (parseInt(b.l.num) || 0); }); return x; })
      .sort(function (a, b) { return b.m.length - a.m.length; });
    var W = 1.15, GAP = 0.35, PAS = W + GAP, LMAX = 26;  // maisons par tronçon
    var lignes = [];   // tronçons de rue
    R.forEach(function (r) { for (var i = 0; i < r.m.length; i += LMAX) lignes.push({ nom: r.nom + (r.m.length > LMAX ? ' (' + (i / LMAX + 1) + ')' : ''), m: r.m.slice(i, i + LMAX) }); });
    var maisons = [], routes = [], arbres = [], z = 0, largeur = 0;
    // deux colonnes de rangées si beaucoup de rues
    var cols = lignes.length > 8 && (window.innerWidth || 1000) > 700 ? 2 : 1, parCol = Math.ceil(lignes.length / cols), colW = LMAX * PAS + 4;
    lignes.forEach(function (t, i) {
      var c = Math.floor(i / parCol), row = i % parCol, x0 = c * colW, z0 = row * 4.2;
      var lg = t.m.length * PAS; largeur = Math.max(largeur, x0 + lg);
      routes.push({ x0: x0 - 0.8, x1: x0 + lg + 0.2, z: z0 + 1.55, nom: t.nom });
      t.m.forEach(function (e, j) {
        var h = e.l.parcours === 'TIR' ? 1.25 : 1.0;   // tiroir (ATH) un peu plus haut pour les distinguer
        maisons.push({ e: e, x: x0 + j * PAS, z: z0, w: W, d: 1.1, h: h });
      });
      z = Math.max(z, z0 + 4.2);
    });
    // arbres décoratifs (position déterministe)
    var s = 7; function rnd() { s = (s * 9301 + 49297) % 233280; return s / 233280; }
    for (var k = 0; k < Math.min(60, maisons.length / 2 + 10); k++) arbres.push({ x: -2 - rnd() * 3 + (rnd() > .5 ? largeur + 5 : 0), z: rnd() * z, r: .35 + rnd() * .3 });
    var cx = largeur / 2, cz = z / 2 - 1;
    maisons.forEach(function (m) { m.x -= cx; m.z -= cz; }); routes.forEach(function (r) { r.x0 -= cx; r.x1 -= cx; r.z -= cz; }); arbres.forEach(function (a) { a.x -= cx; a.z -= cz; });
    return { maisons: maisons, routes: routes, arbres: arbres, taille: Math.max(largeur, z) + 6, sx: largeur + 8, sz: z + 6 };
  }

  // ---------- caméra et projection
  var cam = { yaw: -0.5, pitch: 0.58, dist: 1, px: 0, pz: 0, fit: 1, ox: 0, oy: 0 }, cv, ctx, W = 0, H = 0, dpr = 1, poly = [], anime = 0, sel = null, filtre = { p: 'tous', urg: false };
  function proj(x, y, z) {
    x -= cam.px; z -= cam.pz;
    var cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), xr = x * cy - z * sy, zr = x * sy + z * cy;
    var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), yr = y * cp - zr * sp, zz = y * sp + zr * cp;
    var D = M.taille * 1.35, f = Math.min(W, H) * 1.1 / (M.taille * 0.9) * cam.fit / cam.dist, k = D / (D + zz);
    return { x: W / 2 + cam.ox + xr * f * k, y: H * 0.5 + cam.oy - yr * f * k, d: zz };
  }
  function ombre(hex, f) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
    r = Math.round(Math.min(255, r * f)); g = Math.round(Math.min(255, g * f)); b = Math.round(Math.min(255, b * f));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  function face(pts, coul, trait, ref, prof) { poly.push({ p: pts, c: coul, s: trait, ref: ref, d: prof }); }

  function boite(m, x, z, w, d, h, cMur, cToit, ref) {
    var P = function (a, b, c) { return proj(a, b, c); };
    var c = [[x, 0, z], [x + w, 0, z], [x + w, 0, z + d], [x, 0, z + d]];
    var top = c.map(function (q) { return [q[0], h, q[2]]; });
    var cyw = Math.cos(cam.yaw), syw = Math.sin(cam.yaw);
    // murs : seulement les faces tournées vers la caméra
    var murs = [[0, 1, -0, -1], [1, 2, 1, 0], [2, 3, 0, 1], [3, 0, -1, 0]];
    murs.forEach(function (mm) {
      var nx = mm[2], nz = mm[3];
      var vz = nx * syw + nz * cyw;           // composante vers l'arrière de la vue
      if (vz > 0.02) return;
      var a = c[mm[0]], b = c[mm[1]];
      var pts = [P(a[0], 0, a[2]), P(b[0], 0, b[2]), P(b[0], h, b[2]), P(a[0], h, a[2])];
      var lum = 0.78 + 0.22 * Math.abs(nx * cyw - nz * syw);
      face(pts, ombre(cMur, lum), 'rgba(0,0,0,.18)', ref, (pts[0].d + pts[1].d + pts[2].d + pts[3].d) / 4);
      // remplissage d'avancement sur la façade
      if (m && m.e.av > 0 && m.e.st !== 'g') {
        var hh = Math.max(0.05, h * m.e.av * 0.92);
        var q = [P(a[0], 0, a[2]), P(b[0], 0, b[2]), P(b[0], hh, b[2]), P(a[0], hh, a[2])];
        face(q, ombre(COUL[m.e.st], 0.72 * lum), null, ref, (pts[0].d + pts[1].d + pts[2].d + pts[3].d) / 4 - 0.001);
      }
    });
    // toit à deux pans (faîtage dans le sens x)
    var rh = h + 0.55, mid = z + d / 2;
    var pans = [[[x, h, z], [x + w, h, z], [x + w, rh, mid], [x, rh, mid]], [[x, h, z + d], [x + w, h, z + d], [x + w, rh, mid], [x, rh, mid]]];
    pans.forEach(function (pn, i) {
      var pts = pn.map(function (q) { return P(q[0], q[1], q[2]); });
      var lum = i === 0 ? (syw * 0 + (Math.cos(cam.yaw) > 0 ? 1.05 : 0.85)) : (Math.cos(cam.yaw) > 0 ? 0.85 : 1.05);
      face(pts, ombre(cToit, lum), 'rgba(0,0,0,.22)', ref, (pts[0].d + pts[1].d + pts[2].d + pts[3].d) / 4 - 0.002);
    });
    // pignons
    [[x], [x + w]].forEach(function (xx, i) {
      var nx = i ? 1 : -1, vz = nx * syw; if (vz > 0.02) return;
      var pts = [P(xx[0], h, z), P(xx[0], h, z + d), P(xx[0], rh, mid)];
      face(pts, ombre(cMur, 0.9), 'rgba(0,0,0,.15)', ref, (pts[0].d + pts[1].d + pts[2].d) / 3);
    });
  }

  function dessiner() {
    if (!ctx) return;
    poly = [];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#eef3f8'); g.addColorStop(1, '#dfe8ef');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // sol
    var s = M.sx / 2 + 2, t = M.sz / 2 + 2, sol = [proj(-s, 0, -t), proj(s, 0, -t), proj(s, 0, t), proj(-s, 0, t)];
    pathe(sol); ctx.fillStyle = '#f7f9f6'; ctx.fill(); ctx.strokeStyle = '#d6dee6'; ctx.lineWidth = 1; ctx.stroke();
    // routes + noms
    M.routes.forEach(function (r) {
      var q = [proj(r.x0, 0, r.z - .32), proj(r.x1, 0, r.z - .32), proj(r.x1, 0, r.z + .32), proj(r.x0, 0, r.z + .32)];
      pathe(q); ctx.fillStyle = '#cfd6de'; ctx.fill();
      var a = proj(r.x0, 0, r.z), b = proj(r.x1, 0, r.z); ctx.setLineDash([6, 6]); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
    });
    // arbres (après tri avec les maisons)
    var vis = M.maisons.filter(function (m) { return (filtre.p === 'tous' || m.e.l.parcours === filtre.p) && (!filtre.urg || m.e.st === 'r'); });
    vis.forEach(function (m) {
      var hl = sel && sel.e.l.id === m.e.l.id;
      boite(m, m.x, m.z, m.w, m.d, m.h, hl ? '#ffffff' : '#f4efe6', COUL[m.e.st], m);
    });
    M.arbres.forEach(function (a) {
      var b = proj(a.x, 0, a.z), top = proj(a.x, a.r * 3.2, a.z), r = Math.max(2, (b.y - top.y) * 0.42);
      poly.push({ arbre: 1, x: b.x, y: b.y, t: top.y, r: r, d: b.d });
    });
    poly.sort(function (a, b) { return b.d - a.d; });
    poly.forEach(function (p) {
      if (p.arbre) {
        ctx.strokeStyle = '#8a6a4a'; ctx.lineWidth = Math.max(1, p.r / 3); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.t + p.r); ctx.stroke();
        ctx.fillStyle = '#5fbf6a'; ctx.beginPath(); ctx.arc(p.x, p.t + p.r * .6, p.r, 0, 7); ctx.fill(); return;
      }
      pathe(p.p); ctx.fillStyle = p.c; ctx.fill(); if (p.s) { ctx.strokeStyle = p.s; ctx.lineWidth = .8; ctx.stroke(); }
    });
    // noms de rues (par-dessus)
    ctx.font = '600 12px system-ui,sans-serif'; ctx.textAlign = 'left';
    M.routes.forEach(function (r) {
      var a = proj(r.x0 - .2, 0, r.z + .9); if (a.x < -50 || a.x > W + 10 || a.y < 0 || a.y > H) return;
      ctx.fillStyle = 'rgba(255,255,255,.85)'; var tw = ctx.measureText(r.nom).width; ctx.fillRect(a.x - 3, a.y - 11, tw + 6, 15);
      ctx.fillStyle = '#33414f'; ctx.fillText(r.nom, a.x, a.y);
    });
    placerBulles();
  }
  // cadrage automatique : la cité remplit l'écran (recalculé à l'ouverture, au redimensionnement et au recentrage)
  function cadrer() {
    if (!M || !M.maisons.length || !W) return;
    var d0 = cam.dist; cam.fit = 1; cam.ox = 0; cam.oy = 0; cam.dist = 1;
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    M.maisons.forEach(function (m) { [[m.x, 0, m.z], [m.x + m.w, 0, m.z + m.d], [m.x, m.h + .6, m.z], [m.x + m.w, m.h + .6, m.z + m.d]].forEach(function (q) { var p = proj(q[0], q[1], q[2]); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }); });
    var bw = x1 - x0, bh = y1 - y0, haut = W < 600 ? 0.62 : 0.72;   // place laissée aux bulles au-dessus
    cam.fit = Math.min(W * 0.92 / bw, H * haut / bh);
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    cam.ox = (W / 2 - cx) * cam.fit; cam.oy = (H * 0.5 - cy) * cam.fit + H * (1 - haut) * 0.42;
    cam.dist = d0;
  }
  function pathe(pts) { ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); ctx.closePath(); }

  // ---------- bulles flottantes (HTML accroché à la 3D)
  var BUL = [];
  function bulles(E) {
    var nR = E.filter(function (e) { return e.st === 'r'; }).length, ret = 0, auj = 0, j0 = jl(new Date());
    try { if (window.ErbmSuivi) ErbmSuivi.lignes().forEach(function (r) { if (r.st === 'retard') ret++; else if (!r.fait && r.d <= j0 && r.fin >= j0) auj++; }); } catch (e) { }
    var vtv = E.filter(function (e) { return e.vtValider; }).length, res = E.reduce(function (s, e) { return s + e.res; }, 0), rec = E.filter(function (e) { return e.recu; }).length;
    // ancrage : maisons représentatives
    // ancrage réparti : pour chaque bulle, la maison concernée la plus éloignée des bulles déjà placées
    var pris = [];
    var pick = function (f) {
      var m = M.maisons.filter(function (x) { return f(x.e); }); if (!m.length) m = M.maisons;
      var best = m[0], bd = -1;
      m.forEach(function (x) { var d = pris.length ? Math.min.apply(null, pris.map(function (q) { return Math.hypot(q.x - x.x, q.z - x.z); })) : -Math.abs(x.x) - Math.abs(x.z); if (d > bd) { bd = d; best = x; } });
      pris.push(best); return best;
    };
    BUL = [
      { k: 'ret', ic: '⏱', t: 'Planning', v: ret + ' tâche(s) en retard', n: ret ? 'r' : 'v', m: pick(function (e) { return e.st === 'r'; }), go: function () { if (window.ErbmSuivi) { fermer(); ErbmSuivi.open(); } } },
      { k: 'urg', ic: '🚨', t: 'Logements urgents', v: nR + ' / ' + E.length, n: nR ? 'r' : 'v', m: pick(function (e) { return e.st === 'r'; }), go: function () { filtre.urg = !filtre.urg; majFiltres(); dessiner(); } },
      { k: 'auj', ic: '🛠', t: 'Aujourd\'hui', v: auj + ' tâche(s) prévue(s)', n: auj ? 'o' : 'v', m: pick(function (e) { return e.st === 'o'; }), go: function () { if (window.ErbmSuivi) { fermer(); ErbmSuivi.open(); } } },
      { k: 'vt', ic: '📋', t: 'VT à valider', v: String(vtv), n: vtv ? 'o' : 'v', m: pick(function (e) { return e.vtValider; }), go: function () { fermer(); location.hash = '#vt'; } },
      { k: 'res', ic: '⚠️', t: 'Réserves ouvertes', v: String(res), n: res ? 'o' : 'v', m: pick(function (e) { return e.res > 0; }), go: function () { fermer(); location.hash = '#reserves'; } },
      { k: 'rec', ic: '✅', t: 'Réceptionnés', v: rec + ' / ' + E.length, n: 'v', m: pick(function (e) { return e.recu; }), go: function () { if (window.ErbmRealise) { fermer(); ErbmRealise.open(); } } }
    ].filter(function (b) { return b.m; });
    var box = document.getElementById('e3dBul'); box.innerHTML = '';
    BUL.forEach(function (b, i) {
      var el = document.createElement('button'); el.className = 'e3d-b ' + b.n; el.type = 'button';
      el.innerHTML = '<i>' + b.ic + '</i><span><b>' + esc(b.t) + '</b><small>' + esc(b.v) + '</small></span>';
      el.onclick = function (ev) { ev.stopPropagation(); b.go(); }; b.el = el; b.dy = 2.4 + (i % 3) * 0.9; box.appendChild(el);
    });
  }
  function placerBulles() {
    var pris = [];
    BUL.forEach(function (b) {
      var m = b.m, p = proj(m.x + m.w / 2, m.h + b.dy, m.z + m.d / 2), base = proj(m.x + m.w / 2, m.h + 0.6, m.z + m.d / 2);
      var x = p.x, y = p.y, bw = b.el.offsetWidth || 150, bh = b.el.offsetHeight || 40;
      // évite les chevauchements entre bulles
      for (var k = 0; k < 8; k++) { var c = pris.some(function (q) { return Math.abs(q.x - x) < bw * .9 && Math.abs(q.y - y) < bh + 4; }); if (!c) break; y -= bh + 6; }
      pris.push({ x: x, y: y });
      x = Math.max(bw / 2 + 4, Math.min(W - bw / 2 - 4, x)); y = Math.max(bh / 2 + 4, Math.min(H - bh / 2 - 4, y));
      b.el.style.transform = 'translate(' + Math.round(x - bw / 2) + 'px,' + Math.round(y - bh / 2) + 'px)';
      // tige jusqu'à la maison
      ctx.strokeStyle = 'rgba(11,35,64,.35)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(x, y + bh / 2); ctx.lineTo(base.x, base.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = COUL[b.n === 'v' ? 'v' : b.n]; ctx.beginPath(); ctx.arc(base.x, base.y, 3.5, 0, 7); ctx.fill();
    });
  }

  // ---------- interaction
  var pt = {}, glisse = false, depart = null;
  function sur(x, y) {   // maison sous le doigt (polygone le plus proche de la caméra)
    for (var i = poly.length - 1; i >= 0; i--) { var p = poly[i]; if (!p.ref || p.arbre) continue; if (dedans(p.p, x, y)) return p.ref; }
    return null;
  }
  function dedans(P, x, y) { var c = false; for (var i = 0, j = P.length - 1; i < P.length; j = i++) { if (((P[i].y > y) !== (P[j].y > y)) && (x < (P[j].x - P[i].x) * (y - P[i].y) / (P[j].y - P[i].y) + P[i].x)) c = !c; } return c; }
  function evts() {
    cv.addEventListener('pointerdown', function (e) { cv.setPointerCapture(e.pointerId); pt[e.pointerId] = { x: e.clientX, y: e.clientY, b: e.button }; glisse = false; depart = { x: e.clientX, y: e.clientY }; stopAuto(); });
    cv.addEventListener('pointermove', function (e) {
      var p = pt[e.pointerId]; if (!p) return;
      var ids = Object.keys(pt), dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (Math.abs(e.clientX - depart.x) + Math.abs(e.clientY - depart.y) > 6) glisse = true;
      if (ids.length === 2) {
        var o = pt[ids[0] == e.pointerId ? ids[1] : ids[0]], d0 = Math.hypot(p.x - o.x, p.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y);
        if (d0 > 0) cam.dist = Math.max(0.35, Math.min(2.2, cam.dist * d0 / d1));
        deplacer(dx / 2, dy / 2);
      } else if (p.b === 2 || e.shiftKey) deplacer(dx, dy);
      else { cam.yaw -= dx * 0.008; cam.pitch = Math.max(0.25, Math.min(1.35, cam.pitch + dy * 0.005)); }
      p.x = e.clientX; p.y = e.clientY; dessiner();
    });
    var fin = function (e) {
      var p = pt[e.pointerId]; delete pt[e.pointerId];
      if (p && !glisse && e.type === 'pointerup') { var r = cv.getBoundingClientRect(), m = sur(e.clientX - r.left, e.clientY - r.top); choisir(m); }
    };
    cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin);
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    cv.addEventListener('wheel', function (e) { e.preventDefault(); stopAuto(); cam.dist = Math.max(0.35, Math.min(2.2, cam.dist * (e.deltaY > 0 ? 1.1 : 0.9))); dessiner(); }, { passive: false });
    cv.addEventListener('keydown', function (e) {
      var k = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, -0.06], ArrowDown: [0, 0.06] }[e.key];
      if (k) { e.preventDefault(); cam.yaw += k[0]; cam.pitch = Math.max(0.25, Math.min(1.35, cam.pitch + k[1])); dessiner(); }
      if (e.key === '+' || e.key === '-') { cam.dist = Math.max(0.35, Math.min(2.2, cam.dist * (e.key === '+' ? 0.9 : 1.1))); dessiner(); }
    });
  }
  function deplacer(dx, dy) {
    var f = M.taille / Math.min(W, H) * 1.1 * cam.dist, c = Math.cos(cam.yaw), s = Math.sin(cam.yaw);
    cam.px -= (dx * c + dy * s / Math.sin(cam.pitch)) * f * 0.8; cam.pz -= (-dx * s + dy * c / Math.sin(cam.pitch)) * f * 0.8;
  }
  function choisir(m) {
    sel = m; dessiner();
    var c = document.getElementById('e3dCarte');
    if (!m) { c.hidden = true; return; }
    var e = m.e, l = e.l;
    c.innerHTML = '<div class="e3d-ch"><span class="e3d-pill ' + e.st + '">' + LIB[e.st] + '</span><button class="b" data-x aria-label="Fermer">✕</button></div>'
      + '<b>' + esc(['UG ' + (l.ug || '?'), l.num ? 'N° ' + l.num : '', l.adresse || ''].filter(Boolean).join(' · ')) + '</b>'
      + '<small>' + esc(l.parcours === 'TIR' ? 'ATH · opération tiroir' : 'GR · site occupé') + (l.type ? ' · ' + esc(l.type) : '') + ' · avancement ' + Math.round(e.av * 100) + ' %</small>'
      + (e.R.length ? '<ul class="r">' + e.R.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '')
      + (e.O.length ? '<ul class="o">' + e.O.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '')
      + (!e.R.length && !e.O.length ? '<p>Rien à signaler.</p>' : '')
      + '<button class="b p" data-ouvre>Ouvrir la fiche du logement</button>';
    c.hidden = false;
    c.querySelector('[data-x]').onclick = function () { choisir(null); };
    c.querySelector('[data-ouvre]').onclick = function () { var id = l.id; fermer(); try { HK().openPanel(id); } catch (x) { } };
  }
  var tAuto = 0;
  function auto() { if (reduit) return; var t0 = performance.now(); (function f(t) { if (!tAuto) return; cam.yaw += 0.0016; dessiner(); anime = requestAnimationFrame(f); })(t0); }
  function stopAuto() { tAuto = 0; cancelAnimationFrame(anime); }

  // ---------- fenêtre
  var E0 = [];
  function majFiltres() { var u = document.getElementById('e3dU'); if (u) { u.setAttribute('aria-pressed', filtre.urg); u.classList.toggle('on', filtre.urg); } }
  function taille() {
    var w = document.getElementById('e3dZone'); if (!w || !cv) return;
    dpr = Math.min(2, window.devicePixelRatio || 1); W = w.clientWidth; H = w.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; cadrer(); dessiner();
  }
  function open() {
    if (document.getElementById('e3dDlg')) return;
    E0 = etats();
    var d = document.createElement('div'); d.id = 'e3dDlg';
    var nb = { r: 0, o: 0, v: 0, g: 0 }; E0.forEach(function (e) { nb[e.st]++; });
    d.innerHTML = '<div class="e3d-box" role="dialog" aria-label="Cité en 3D">'
      + '<div class="e3d-h"><h3>🏙️ La cité en 3D</h3><div class="e3d-f"><select id="e3dP" aria-label="Parcours"><option value="tous">Tous</option><option value="GR">GR · site occupé</option><option value="TIR">ATH · tiroir</option></select>'
      + '<button class="b" id="e3dU" aria-pressed="false">🚨 Urgents seulement</button><button class="b" id="e3dR" title="Recentrer">↺</button><button class="b" id="e3dX" aria-label="Fermer">✕</button></div></div>'
      + '<div id="e3dZone"><canvas id="e3dCv" tabindex="0" aria-label="Vue 3D de la cité : une maison par logement, couleur selon l\'état"></canvas><div id="e3dBul"></div><div id="e3dCarte" hidden></div>'
      + (E0.length ? '' : '<p class="e3d-vide">Aucun logement chargé : faites une synchro puis rouvrez.</p>') + '</div>'
      + '<div class="e3d-l"><span><i style="background:' + COUL.r + '"></i>Urgent ' + nb.r + '</span><span><i style="background:' + COUL.o + '"></i>À surveiller ' + nb.o + '</span><span><i style="background:' + COUL.v + '"></i>OK ' + nb.v + '</span><span><i style="background:' + COUL.g + '"></i>Pas démarré ' + nb.g + '</span>'
      + '<em>Glisser : tourner · molette / pincer : zoom · clic droit / 2 doigts : déplacer · façade colorée = avancement</em></div>'
      + '<p class="e3d-n">' + VERSION + ' · conçu et développé par Saïd OUFQIR</p></div>';
    document.body.appendChild(d); document.body.classList.add('e3d-on');
    cv = document.getElementById('e3dCv'); ctx = cv.getContext('2d');
    M = construire(E0.length ? E0 : []);
    if (!M.maisons.length) M = { maisons: [], routes: [], arbres: [], taille: 10, sx: 10, sz: 10 };
    evts(); taille(); if (M.maisons.length) bulles(E0); dessiner();
    document.getElementById('e3dX').onclick = fermer;
    document.getElementById('e3dR').onclick = function () { cam = { yaw: -0.5, pitch: 0.58, dist: 1, px: 0, pz: 0, fit: 1, ox: 0, oy: 0 }; cadrer(); dessiner(); };
    document.getElementById('e3dP').onchange = function (e) { filtre.p = e.target.value; choisir(null); };
    document.getElementById('e3dU').onclick = function () { filtre.urg = !filtre.urg; majFiltres(); choisir(null); };
    addEventListener('resize', taille); document.addEventListener('keydown', echap);
    tAuto = 1; auto(); setTimeout(stopAuto, 6000);
  }
  function echap(e) { if (e.key === 'Escape') fermer(); }
  function fermer() {
    stopAuto(); var d = document.getElementById('e3dDlg'); if (d) d.remove(); document.body.classList.remove('e3d-on');
    removeEventListener('resize', taille); document.removeEventListener('keydown', echap); ctx = null; sel = null;
    if (location.hash === '#cite3d') history.replaceState(null, '', location.pathname + '#tableau');
  }

  function barreERBM() {
    var m = document.getElementById('main'); if (!m) return null;
    var b = document.getElementById('erbmBar');
    if (!b || b.parentNode !== m) { b = document.createElement('div'); b.id = 'erbmBar'; b.className = 'tools'; b.style.cssText = 'margin:0 0 12px;display:flex;flex-wrap:wrap;gap:8px'; m.insertBefore(b, m.firstChild); }
    return b;
  }
  function poseBouton() {
    if ((location.hash || '#tableau') !== '#tableau' || document.getElementById('e3dTab')) return;
    var t = barreERBM(); if (!t) return;
    var b = document.createElement('button'); b.className = 'b p'; b.id = 'e3dTab'; b.type = 'button'; b.textContent = '🏙️ Cité en 3D'; b.onclick = open; t.insertBefore(b, t.firstChild);
  }

  var CSS = '#e3dDlg{position:fixed;inset:0;background:rgba(5,15,30,.6);z-index:9998;display:flex;justify-content:center;align-items:center;padding:10px}'
    + '#e3dDlg .e3d-box{background:#fff;color:#14202e;border-radius:16px;width:100%;max-width:1200px;height:min(92vh,860px);display:flex;flex-direction:column;padding:12px;box-shadow:0 12px 40px rgba(0,0,0,.35)}'
    + '.e3d-h{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.e3d-h h3{margin:0;font-size:20px}'
    + '.e3d-f{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.e3d-f select{font-size:16px;min-height:44px;padding:6px;border:1px solid #c9d2dc;border-radius:8px}.e3d-f .b{min-height:44px;min-width:44px}.e3d-f .b.on{background:#d93a2f;color:#fff;border-color:#d93a2f}'
    + '#e3dZone{position:relative;flex:1;min-height:260px;margin-top:8px;border-radius:14px;overflow:hidden;border:1px solid #e1e7ee}'
    + '#e3dCv{display:block;touch-action:none;cursor:grab;outline:none}#e3dCv:active{cursor:grabbing}#e3dCv:focus-visible{box-shadow:inset 0 0 0 3px #e8a33d}'
    + '#e3dBul{position:absolute;inset:0;pointer-events:none}'
    + '.e3d-b{position:absolute;left:0;top:0;pointer-events:auto;display:flex;gap:7px;align-items:center;background:#fff;border:0;border-radius:24px;padding:5px 12px 5px 5px;'
    + 'box-shadow:0 4px 16px rgba(11,35,64,.18);cursor:pointer;font:inherit;text-align:left;white-space:nowrap;will-change:transform}'
    + '.e3d-b i{font-style:normal;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-size:15px;background:#eaf6ef}'
    + '.e3d-b.r i{background:#fde7e5;box-shadow:0 0 0 3px rgba(217,58,47,.25)}.e3d-b.o i{background:#fff2dc}.e3d-b b{display:block;font-size:12.5px;color:#14202e}'
    + '.e3d-b small{display:block;font-size:12px;font-weight:700;color:#2fa866}.e3d-b.r small{color:#d93a2f}.e3d-b.o small{color:#b56f00}.e3d-b:focus-visible{outline:2px solid #e8a33d}'
    + '#e3dCarte{position:absolute;left:10px;bottom:10px;width:min(330px,calc(100% - 20px));background:#fff;border-radius:12px;padding:10px 12px;box-shadow:0 6px 24px rgba(11,35,64,.25);font-size:14px}'
    + '#e3dCarte b{display:block;margin:6px 0 2px}#e3dCarte small{color:#556}#e3dCarte ul{margin:6px 0;padding-left:18px}#e3dCarte ul.r{color:#b3261e}#e3dCarte ul.o{color:#8a5a00}#e3dCarte p{margin:6px 0;color:#2f7d4f}'
    + '#e3dCarte .b.p{width:100%;min-height:44px;margin-top:4px}.e3d-ch{display:flex;justify-content:space-between;align-items:center}.e3d-ch .b{min-width:40px;min-height:40px}'
    + '.e3d-pill{font-size:12px;font-weight:700;color:#fff;border-radius:10px;padding:2px 9px}.e3d-pill.r{background:#d93a2f}.e3d-pill.o{background:#f0a020}.e3d-pill.v{background:#2fa866}.e3d-pill.g{background:#9aa3ad}'
    + '.e3d-l{display:flex;flex-wrap:wrap;gap:12px;align-items:center;font-size:13px;margin-top:8px}.e3d-l i{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:5px;vertical-align:-1px}.e3d-l em{color:#667;font-style:normal;font-size:12px}'
    + '.e3d-n{font-size:11.5px;color:#889;margin:4px 0 0}.e3d-vide{position:absolute;inset:0;display:grid;place-items:center;color:#556}'
    + 'body.e3d-on #edtuFab,body.e3d-on #erzFab,body.e3d-on #esvFab{display:none!important}'
    + '@media (max-width:600px){#e3dDlg{padding:0}#e3dDlg .e3d-box{height:100%;border-radius:0}.e3d-b{padding:3px 9px 3px 3px}.e3d-b i{width:24px;height:24px;font-size:13px}.e3d-l em{display:none}}';
  function init() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    poseBouton(); new MutationObserver(poseBouton).observe(document.body, { childList: true, subtree: true });
    addEventListener('hashchange', function () { if (location.hash === '#cite3d') open(); });
    if (location.hash === '#cite3d') setTimeout(open, 900);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.ErbmCite3D = { open: open, etats: etats, version: VERSION };
})();
