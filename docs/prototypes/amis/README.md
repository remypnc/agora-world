# AGORA · prototype hors ligne d’un projet partagé

`node --test contract.test.mjs` (Node ≥ 20), puis `node demo.mjs`. Aucune dépendance, aucun service, aucun accès externe, aucun coût. Données et comptes fictifs. Ce prototype montre le cycle d’autorisation ; il ne crée pas un compte, une invitation GitHub, un déploiement ou une session Claude.

## Parcours

1. Le propriétaire du projet invite le collaborateur sur AGORA. Seul le destinataire identifié peut accepter ou refuser. Un refus et une invitation en attente n’accordent aucun accès.
2. Le propriétaire assigne une tâche de ce projet à partir d’un modèle et de références explicitement partageables. Le paquet de travail ne contient que le titre, l’objectif, une checklist et les références sélectionnées. Ne jamais y copier un brief privé, des données client, des clés, un jeton, une pièce jointe brute ni l’historique d’un autre projet.
3. Le collaborateur s’authentifie dans son outil natif avec **son compte**, puis choisit son propre agent. Le prototype ne renvoie que des écritures d’usage fictives et isolées, sans redistribution ni transfert d’abonnement, clé, jeton ou quota.
4. L’accord AGORA n’invite personne automatiquement sur GitHub. Une personne habilitée invite le collaborateur séparément, celui-ci accepte, puis AGORA peut vérifier son identité GitHub et ses droits effectifs sur **ce** dépôt au moyen d’un adaptateur serveur. Une tâche sans droit confirmé peut rester documentaire, mais le chemin de contribution Git reste fermé.
5. Le collaborateur propose une branche et une pull request. Le propriétaire relit et merge. Bloquer la branche de production et réserver son déploiement aux personnes autorisées. Ne pas présumer que le plan actuel permet les protections voulues ; commencer avec un dépôt de pilote isolé et sans secrets si elles ne sont pas disponibles.
6. Retirer l’accès AGORA bloque immédiatement toute nouvelle mission et tout transfert par AGORA. La révocation ne ferme pas automatiquement une session native, ne retire pas les fichiers déjà copiés et ne modifie pas GitHub : retirer également les accès GitHub/outil natif par leurs mécanismes propres si nécessaire.

## Intégration minimum avant pilote réel

- Remplacer l’identité fictive passée à l’API par l’ID d’une session authentifiée côté serveur, jamais par un champ du client. Stocker invites, permissions et tâches sur le serveur ; vérifier les droits projet + tâche à chaque lecture/écriture ; garantir acceptation/révocation atomiques.
- Enregistrer le mapping vérifié identité AGORA ↔ identité GitHub. L’adaptateur GitHub serveur renvoie l’état effectivement observé pour le dépôt attendu ; en cas de panne ou d’incertitude, l’accès Git reste non vérifié, aucune création de branche ou de PR par AGORA.
- Catalogue de fichiers partageables : ne pointer que vers des versions relues et explicitement destinées à ce collaborateur. Une permission GitHub sur un dépôt n’isole pas ses dossiers ; préférer un dépôt de pilote séparé si le reste est privé.
- Le moniteur ne pilote pas Claude : le collaborateur ouvre le paquet dans son interface lors d’un geste explicite. Comptabiliser les usages sur chaque compte et fournisseur séparément ; le compteur local est indicatif, et non une mesure du fournisseur.
- Protections à confirmer chez GitHub et chez l’hébergeur : branche principale protégée, revue du propriétaire, production inaccessible au collaborateur et secrets non exposés aux tâches de preview. Vérifier en environnement isolé, pas sur le dépôt ni la production actuels.
- Journal serveur minimal, sans contenu confidentiel, et possibilité de reprise/retrait. Tester au moins les chemins refus, mauvais dépôt, mauvais agent, contrôle de production et révocation pendant une vérification.

## Résultat présent

`contract.mjs` : service en mémoire ; `fixture.mjs` : identité et vérification de dépôt simulées ; `contract.test.mjs` : 6 groupes d’assertions ; `demo.mjs` : parcours complet. Pas de connexion à un dépôt ou à un fournisseur, pas de publication et aucun secret utilisé.
