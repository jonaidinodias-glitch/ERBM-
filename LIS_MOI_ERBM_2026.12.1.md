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
