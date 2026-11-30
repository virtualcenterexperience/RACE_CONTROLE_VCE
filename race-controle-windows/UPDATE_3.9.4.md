# Race Control VCE 3.9.4 — quatre jeux, coaching et mises à jour distantes

## Version préparée (pas encore distribuée)

Les sources et le workflow Windows ont été mis à jour. Cette note ne constitue
ni un résultat de compilation réussi, ni une validation Windows/EAC, ni une
publication GitHub Release.

### Télémétrie
- Assetto Corsa (AC) : conservation de la capture existante.
- Assetto Corsa Competizione (ACC) : conservation de la capture existante.
- Le Mans Ultimate (LMU) : lecture native de `LMU_Data` uniquement en
  lecture seule, sans injection, sans altération de fichiers du jeu ou EAC.
- RaceRoom (R3E) : nouvel adaptateur lecture seule de la mémoire partagée
  officielle R3E, schéma *version 3.6 seulement*. Si le jeu expose une autre
  version de l'API, **refus de décoder** au lieu de deviner les champs.
- Transfert des tours via le flux privé VCE existant, seulement si le pilote
  a autorisé l'envoi et que l'association PC/pilote a été approuvée par le staff.
- Cible d'échantillonnage : 50 Hz au maximum, jamais de trames fictives quand
  une source est plus lente ou suspendue.

### Coaching
- Accès direct à « Avec coach » depuis l'application.
- Bilan local des séances achevées, calculé sur les tours réels : meilleur
  temps, médiane, dispersion et disponibilité des canaux.
- Le site peut réaliser une orientation de rythme sans JSON, puis compléter
  l'analyse avec les tours VCE stockés dans Supabase via le compte du pilote.
- Aucun gain de rythme n'est inventé sans référence comparable.

### Résultats Daily / Low Fuel Motorsport (LFM)
- Les sessions de course terminées des quatre jeux sont détectées à partir
  des bilans locaux VCE disponibles, lorsqu'un relais valide a été enregistré.
- Pour RaceRoom, les fichiers de résultat locaux
  `Documents/My Games/SimBin/RaceRoom Racing Experience/UserData/Log/Results/*_Race*.txt`
  sont aussi détectés sans toucher au jeu.
- Les courses détectées sont enregistrées dans
  `daily_results_pending/` avec un statut **non vérifié**.
- Le SteamID64 **déjà associé au compte VCE** est conservé comme indice pour
  préparer la liaison LFM, mais ne prouve pas à lui seul l'accès au compte LFM.
- **Non réalisé à ce stade :** authentification officielle du compte LFM,
  récupération automatique de son classement définitif après incidents ou
  pénalités, et publication automatique des points de course VCE.
- Le résultat final LFM requiert une source officielle identifiée et une
  correspondance non ambiguë (profil, session, split, voiture, date). Aucune
  donnée approximative ne doit être publiée ou validée automatiquement.
- Ne jamais demander le mot de passe Steam ou LFM dans l'application VCE.

### Mise à jour à distance
- L'application vérifie les versions officielles via **GitHub Releases** au
  démarrage et toutes les 6 heures quand la surveillance est activée.
- Une nouvelle version apparaît dans l'interface et passe par le bouton
  **MÀJ** avec confirmation ; aucune installation silencieuse non signée.
- Les publications contiennent un `Race-Controle-VCE-Setup.exe` et
  `SHA256SUMS.txt` avec l'empreinte SHA-256 exacte.
- La compilation et les tests utilisent GitHub Actions sur Windows.
- Avant publication : vérifier les tests, le comportement sur les quatre
  jeux, l'intégrité de l'EXE et Microsoft Defender. Tester également une
  installation par-dessus la version précédente et la conservation des
  paramètres AppData.
- La publication nécessite de lancer manuellement **Build RACE CONTROLE VCE
  Setup EXE** avec `publish_release=true` dans GitHub Actions, puis de
  vérifier le résultat. Cette action publie la release après le contrôle
  antivirus configuré dans le workflow.
- Jusqu'à ce que le tag `v3.9.4` soit publié avec ses fichiers, les pilotes
  ne verront PAS la mise à jour distante.

### Vérification avant diffusion
1. Le workflow Windows doit terminer tous les tests `test_v393.py`,
   `test_v394.py` et `test_daily_results.py`.
2. Vérifier de vrais tours avec AC/ACC/LMU/R3E, y compris Alt-Tab.
3. Vérifier une session complète en lecture seule avec LMU/EAC.
4. Vérifier que le compte VCE reçoit uniquement ses propres tours.
5. Contrôler que les Daily détectés restent `pending` sans points attribués.
6. Valider l'update depuis une version plus ancienne via le bouton MÀJ.
7. Publier uniquement après validation Windows et contrôle antivirus.

Fichiers HTML changés par ce lot : `avec-coach.html` uniquement.
Les pages HTML « Race Control » restantes sont inchangées.
