# Appli ERBM 2026.12.1 – LIS_MOI (point de reprise)
Fait par Saïd OUFQIR · 14/12/2026 · en ligne sur https://erbm.evolud-chantier.fr (Netlify ← GitHub ERBM-, branche main)

## Ce qui a changé
| Fichier | État |
|---|---|
| `index.html` | = ancien `index 4.html` (bouton 📑 Rapport direction PDF) **+ 2 lignes** à la fin : chargement de `dtu.js` et `dalux-auto.js`, et `window.ERBM_HOOK` (donne aux modules ajoutés l'accès à l'import Dalux existant). Rien d'autre modifié. |
| `dtu.js` | **nouveau** : 📘 Réponse DTU (copie de la v6.86 d'Évolud, 2 renvois adaptés à l'ERBM). Bouton 📘 en bas à droite. Hors ligne. |
| `dalux-auto.js` | **nouveau** : bouton « 🔄 Dalux → ERBM (auto) » + ⚙️ dans l'onglet VT. |
| `robot-dalux/ERBM_Dalux.gs` | **nouveau** : petit script Google séparé (le robot). Le serveur de synchro d'Évolud n'est PAS touché. |
| `sw.js` | cache `erbm-v3` + les 2 nouveaux fichiers pour le hors ligne. |

## Robot Dalux : comment ça marche
1. Dans Dalux, exporter la VT (« Visite technique INT ») en PDF et l'enregistrer dans le dossier Google Drive **ERBM_Dalux_VT**
   (téléphone : Exporter en PDF › Partager › Drive › ERBM_Dalux_VT).
2. Dans l'appli, onglet VT : **🔄 Dalux → ERBM (auto)**. Le robot prend uniquement les nouveaux PDF, l'appli les rattache au
   logement (même N° et même rue, moteur d'import existant), remplit la fiche VTE, garde les pages, puis range le PDF dans
   `ERBM_Dalux_VT/Importés`. Les PDF non rattachés restent dans le dossier et sont listés.
3. Un PDF déjà importé n'est pas réimporté, sauf s'il a été modifié dans le Drive après l'import.

### Installer le robot (une fois, 5 minutes) – avec le compte Google du serveur Évolud
1. https://script.google.com › Nouveau projet › nommer « ERBM_Dalux ».
2. Coller le contenu de `robot-dalux/ERBM_Dalux.gs` à la place du code.
3. Ligne `CLE_DALUX` : remplacer `A_REMPLACER_PAR_VOTRE_CLE` par une clé longue de votre choix. 💾
4. Choisir la fonction `installer` › ▶ Exécuter › autoriser (accès Drive). Le dossier ERBM_Dalux_VT est créé.
5. Déployer › Nouveau déploiement › Application Web › Exécuter en tant que : moi › Accès : tout le monde › Déployer. Copier l'URL /exec.
6. Dans l'appli ERBM, onglet VT › ⚙️ › coller l'URL et la clé › Tester › Enregistrer (à faire sur chaque appareil).

## Testé (Chrome automatisé, écran iPhone)
- Appli : 10 onglets sans erreur, Rapport direction, Réponse DTU (ouverture + réponse « garde-corps »).
- Robot (avec un faux robot local qui répond comme le script Google) : réglage, test d'URL, PDF rattaché importé puis rangé,
  PDF déjà importé rangé sans réimport, PDF non rattaché laissé dans le dossier, message de bilan, 0 erreur.

## PAS testé
- Le vrai script Google (déploiement, droits Drive) et un **vrai PDF de VT Dalux** de bout en bout.
- Sur iPhone réel. Mise en ligne Netlify non vérifiée depuis ici (adresse bloquée par le réseau de travail de Claude).
**En cas de problème** : retirer la ligne `<script src="dtu.js"></script><script src="dalux-auto.js"></script>` de index.html
(l'appli revient exactement à la version Rapport direction).

## Déjà dans l'appli (vérifié, rien à refaire)
VTE façon Dalux avec fiche travaux, BPU complet et bons de commande (import .json), provisions relevées sur place avec code BPU
et montant (validées / à valider), import manuel des PDF Dalux, curage Dalux (Excel), diags amiante, planning, tiroirs,
réserves, pénalités, finances, Rapport direction.

## Attention sécurité
`Code.gs` (dans ce dépôt PUBLIC) contient la clé du serveur et la clé QR. Et c'est une ancienne version (5.3) alors que le
serveur est en 5.6 : **ne pas le recoller dans Apps Script**. À retirer du dépôt public (décision de Saïd).

## Prochaines étapes
1. Installer le robot et faire le test avec un vrai PDF de VT.
2. Accès direct à l'API Dalux (vraie automatisation, sans export PDF) : il faut une clé « API identity » créée par
   l'administrateur Dalux de l'entreprise (licence entreprise).
3. Fonctions d'Évolud à porter ensuite : analyse amiante par tâche + extraction des demandes de diag complémentaire,
   indicateur journalier du réalisé.

---
# Mise à jour 2026.12.2 – 14/12/2026 (fait par Saïd)
| Fichier | État |
|---|---|
| `realise.js` | **nouveau** : 📈 Réalisé jour par jour (lecture seule). Bouton rond 📈 + bouton « Réalisé jour par jour » dans l'onglet Tableau, ou #realise. |
| `index.html` | `ERBM_HOOK` donne aussi `TK` et `etapes` (lecture) + chargement de realise.js. Rien d'autre. |
| `dalux-auto.js` | 1.1 : anti-doublon par fichier Drive (les noms Dalux « 00VTINT - copierN.pdf » se répètent). |
| `sw.js` | cache `erbm-v4`. |
| `Code.gs` | **retiré du dépôt public** (clés). Attention : il reste dans l'historique GitHub → changer la clé du serveur si besoin (impacte Évolud). |

Robot Dalux installé le 14/12 (script « ERBM_DALUX », compte jonaidinodias@gmail.com) : test réel 13 VT sur 14 importées
(la 14e = N° 36 Rue de la Somme, sans logement correspondant). URL et clé : dans les réglages ⚙️ de l'appli (pas dans ce dépôt public).

Réalisé : compte les tâches intervenants au statut « Terminé » (date du passage à Terminé) et les étapes cochées (date de
l'étape) ; « Non prévu » exclu. Écran : aujourd'hui / hier / 7 j / total, barres 30 jours, tableau tâche × 14 jours,
détail cliquable (UG, adresse, qui, entreprise, heure), filtres parcours + entreprise, export CSV.
Testé (Chrome automatisé, iPhone et PC, 40 logements d'essai) : 0 erreur. PAS testé sur les vraies données du chantier.

---
# Mise à jour 2026.12.3 – 14/12/2026 (fait par Saïd)
| Fichier | État |
|---|---|
| `suivi-planning.js` | **nouveau** : 🎯 Suivi du planning Ubikey (lecture seule). Bouton rond 🎯 avec le nombre de retards, bouton dans l'onglet Planning, ou #suivi. |
| `ubikey-auto.js` | **nouveau** : 🔄 Ubikey → ERBM (onglet Planning) + bandeau « nouveau planning » à l'ouverture. Prend le .xlsx le plus récent du dossier Drive **ERBM_Ubikey**, l'importe avec l'import Ubikey existant, range les fichiers dans Importés. |
| `robot-dalux/ERBM_Dalux.gs` | **v1.1** : sert aussi le dossier ERBM_Ubikey (.xlsx). À recoller dans le script Google puis « Gérer les déploiements › Nouvelle version » (l'URL ne change pas). |
| `index.html` | ERBM_HOOK + openPanel, importPlan ; chargement des 2 modules. |
| `sw.js` | cache `erbm-v5`. |

Suivi du planning : chaque post-it Ubikey rattaché à une tâche est jugé sur sa date de FIN (ou de début) :
en retard (fin dépassée, pas terminé, jours de retard, ce qui bloque = tâche d'avant pas finie), aujourd'hui, demain,
cette semaine, fait en retard (terminé après la fin prévue), respect par entreprise (% à temps, retard moyen),
message de relance / programme par entreprise (copier ou partager), export CSV, un appui = ouvre le logement.
Post-it barré dans Ubikey = fait. Post-its libres et jalons : non comptés.

Testé (Chrome automatisé, iPhone) : suivi avec 4 logements d'essai (retard, fait en retard, aujourd'hui, demain, blocage,
relance, ouverture du logement), import auto avec un VRAI export Ubikey (S47) via un faux robot : bandeau, import,
rangement des 2 fichiers, 0 erreur. PAS testé : robot Google v1.1 réel, vraies données du chantier.

---
# Mise à jour 2026.12.4 – 14/12/2026 (fait par Saïd)
| Fichier | État |
|---|---|
| `vue3d.js` | **nouveau** : 🏙️ Cité en 3D (lecture seule, moteur 3D maison sur canvas, SANS bibliothèque, hors ligne). Bouton « 🏙️ Cité en 3D » dans l'onglet Tableau, ou #cite3d. |
| `ubikey-auto.js`, `suivi-planning.js`, `realise.js` | boutons regroupés dans une barre en haut de l'écran (#erbmBar) ; Ubikey → ERBM aussi dans Réglages. |
| `index.html` / `sw.js` | chargement de vue3d.js · cache `erbm-v6`. |

Cité en 3D : une rangée par rue, une maison par logement (ordre des numéros), toit = état (rouge urgent : tâche du planning
en retard, RDV de VT passé sans VT, livraison dépassée · orange à surveiller : tâche aujourd'hui/demain, VT à valider,
réserves ouvertes · vert OK · gris pas démarré), façade remplie = avancement des étapes, ATH un peu plus hautes.
Bulles flottantes cliquables (planning, urgents, aujourd'hui, VT à valider, réserves, réceptionnés). Glisser = tourner,
molette/pincer = zoom, clic droit/2 doigts = déplacer, appui sur une maison = carte + « Ouvrir la fiche ». Filtres GR/ATH, urgents.
Testé (Chrome automatisé, iPhone et PC, 154 logements d'essai sur 12 rues) : rendu, rotation, zoom, sélection, ouverture fiche, 0 erreur.
PAS testé : vraies données, iPhone réel (performance du canvas à vérifier).
