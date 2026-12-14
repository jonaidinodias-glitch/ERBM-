/**
 * ERBM_Dalux — robot de récupération des visites techniques Dalux pour l'appli ERBM
 * Conçu et développé par Saïd OUFQIR — fait par Saïd (v1.0, 14/12/2026)
 *
 * Script Google SÉPARÉ : il ne touche ni au serveur de synchro d'Évolud, ni au Google Sheet.
 * Il lit seulement le dossier Drive « ERBM_Dalux_VT » (créé tout seul au premier appel) :
 *   - action « liste »  : PDF en attente dans le dossier (hors sous-dossier « Importés »)
 *   - action « pdf »    : contenu d'un PDF (base64) pour l'appli
 *   - action « ranger » : déplace un PDF importé dans « ERBM_Dalux_VT/Importés »
 * Rien n'est jamais supprimé.
 *
 * INSTALLATION (une seule fois) : voir LIS_MOI_ERBM_2026.12.1.md, partie « Robot Dalux ».
 */
const CLE_DALUX = 'A_REMPLACER_PAR_VOTRE_CLE';   // ← mettre une clé longue et secrète, la même dans l'appli (⚙️ à côté du bouton)
const DOSSIER_DALUX = 'ERBM_Dalux_VT';
const SOUS_DOSSIER = 'Importés';
const TAILLE_MAX = 45 * 1024 * 1024;              // limite de réponse Google : au-delà, PDF à importer à la main

function doGet() { return sortie({ ok: true, app: 'ERBM_Dalux — Saïd OUFQIR', dossier: DOSSIER_DALUX }); }

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (x) { return sortie({ ok: false, error: 'requête illisible' }); }
  if (CLE_DALUX === 'A_REMPLACER_PAR_VOTRE_CLE') return sortie({ ok: false, error: 'clé du robot non réglée dans le script' });
  if (String(b.cle || '') !== CLE_DALUX) return sortie({ ok: false, error: 'clé du robot incorrecte' });
  try {
    const dos = dossier(DOSSIER_DALUX, DriveApp.getRootFolder());
    if (b.action === 'liste') return sortie({ ok: true, dossier: DOSSIER_DALUX, fichiers: liste(dos) });
    if (b.action === 'pdf') return sortie(pdf(dos, b.id));
    if (b.action === 'ranger') return sortie(ranger(dos, b.id));
    return sortie({ ok: false, error: 'action inconnue' });
  } catch (x) { return sortie({ ok: false, error: String((x && x.message) || x) }); }
}

function sortie(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function dossier(nom, parent) {
  const it = parent.getFoldersByName(nom);
  return it.hasNext() ? it.next() : parent.createFolder(nom);
}

function liste(dos) {
  const out = [], it = dos.getFiles();
  while (it.hasNext()) {
    const f = it.next(), t = f.getMimeType(), n = f.getName();
    if (t !== MimeType.PDF && !/\.pdf$/i.test(n)) continue;
    out.push({ id: f.getId(), nom: n, type: 'application/pdf', taille: f.getSize(), modif: f.getLastUpdated().toISOString() });
  }
  out.sort((a, b) => a.modif.localeCompare(b.modif));
  return out;
}

// sécurité : on ne sert que les fichiers qui sont dans le dossier Dalux
function dansDossier(f, dos) {
  const p = f.getParents();
  while (p.hasNext()) if (p.next().getId() === dos.getId()) return true;
  return false;
}

function pdf(dos, id) {
  const f = DriveApp.getFileById(String(id || ''));
  if (!dansDossier(f, dos)) return { ok: false, error: 'fichier hors du dossier ' + DOSSIER_DALUX };
  if (f.getSize() > TAILLE_MAX) return { ok: false, error: 'PDF trop lourd pour le robot (' + Math.round(f.getSize() / 1048576) + ' Mo) : importez-le à la main' };
  return { ok: true, nom: f.getName(), b64: Utilities.base64Encode(f.getBlob().getBytes()) };
}

function ranger(dos, id) {
  const f = DriveApp.getFileById(String(id || ''));
  if (!dansDossier(f, dos)) return { ok: true, deja: true };
  f.moveTo(dossier(SOUS_DOSSIER, dos));
  return { ok: true };
}

/** À lancer une fois à la main (▶ Exécuter) : crée le dossier et donne les autorisations Drive. */
function installer() {
  const dos = dossier(DOSSIER_DALUX, DriveApp.getRootFolder());
  dossier(SOUS_DOSSIER, dos);
  Logger.log('Dossier prêt : ' + dos.getUrl());
}
