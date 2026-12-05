# AGORA · lot Amis (prototype, données fictives)

Statut : branche `claude/amis-prototype`, non fusionnée, sans déploiement (le `vercel.json` de la branche coupe les déploiements automatiques des branches `claude/amis-*`). Aucun compte réel, aucun droit modifié, aucun paiement, aucune migration.

## Le parcours

| # | Étape | Règle vérifiée |
|---|---|---|
| 1 | Invitation | Nominative : compte Agora + login GitHub attendu + dépôt de test. Code à usage unique, seule son empreinte SHA-256 est gardée. Expire au bout de 7 jours. |
| 2 | Acceptation | Seul le compte invité, avec le bon code, une seule fois. Accepter ne donne aucun accès GitHub. |
| 3 | Statut GitHub | Vérifié à part, en lecture seule (`GET /repos/{repo}/collaborators/{login}/permission`). `write` → `verified` ; `none`/`read` → `no_access` ; `maintain`/`admin` → `excessive` (refusé : trop large) ; mauvais login ou dépôt → refusé. Agora n’ajoute ni ne retire jamais un collaborateur. |
| 4 | Tâche | Seul le propriétaire assigne, et seulement si le statut GitHub est `verified`. Branche imposée : `amis/<login>/<tache>`. |
| 5 | Brief filtré | Liste blanche (`name`, `summary`, `stack`, `paths`) + nettoyage des secrets (clés Anthropic/OpenAI/Stripe/Supabase/AWS/Google/HF, jetons GitHub, JWT, clés privées, variables `*SECRET*`/`*TOKEN*`, e-mails). Exclus : notes, consigne serveur des Wonqs, env, paiements, e-mail du propriétaire, clients, revenus. |
| 6 | Travail | Dans le **Claude Code natif de l’ami**, avec son compte. Agora ne lance aucune inférence pour lui. |
| 7 | Rendu | Branche attendue + PR sur le bon dépôt + aperçu Vercel **protégé**, jamais la production. |
| 8 | Révocation | Immédiate dans Agora (tâche et brief coupés) ; le retrait GitHub est fait par le propriétaire du dépôt, puis vérifié par une nouvelle lecture. |

### Inférence dans Agora
Un agent lancé **dans** Agora n’est accepté qu’avec une clé API autorisée (Anthropic, OpenAI, Google, Mistral, OpenRouter) appartenant à celui qui le lance et facturée à son nom. Refusés : session Claude.ai, jetons d’abonnement Pro/Max, session ChatGPT, compte partagé, clé d’une autre personne.

## Fichiers
- `public/ville/amis/amis-core.js` : logique pure, sans réseau (adaptateur GitHub injecté).
- `public/ville/amis/index.html` + `amis.js` : démo cliquable, `noindex`, bandeau « données fictives ».
- `scripts/amis-offline-test.mjs` : 14 tests hors ligne.

## Tests hors ligne
```
node --test scripts/amis-offline-test.mjs
```
Démo locale : `npx serve public` (ou `python3 -m http.server -d public`) puis `/ville/amis/`.

## Test restant : deux vrais comptes (à faire par Rémy, rien n’est automatisé)
Pré-requis : un dépôt de test **privé et vide de secrets** (ex. `remypnc/agora-amis-sandbox`), relié à un projet Vercel de test avec Deployment Protection active ; compte A = Rémy, compte B = un ami avec son propre GitHub et son propre Claude Code.

1. A invite B dans Agora (quand la version serveur existera) ; B essaie d’accepter depuis un 3e compte → refus ; B accepte depuis son compte → OK.
2. Sans ajout GitHub : la vérification renvoie `no_access`, l’assignation est refusée.
3. A ajoute B comme collaborateur **write** sur le dépôt de test (seul changement de droits, fait par Rémy lui-même) ; la vérification renvoie `verified`.
4. A assigne une petite tâche ; B copie le brief : vérifier qu’aucun secret, e-mail ni consigne de Wonq n’y figure.
5. B travaille dans son Claude Code, pousse `amis/<login>/<tache>`, ouvre une PR en brouillon.
6. Ouvrir l’aperçu Vercel en navigation privée : il doit demander une connexion Vercel (protégé). B n’a aucun accès au projet Vercel de production.
7. A révoque dans Agora : brief et rendu refusés. Puis A retire B du dépôt GitHub ; la vérification doit confirmer le retrait. Contrôler aussi que B ne peut plus pousser.

## Avant une version serveur
- Tables `agora_friend_invites` / `agora_friend_tasks` avec RLS (propriétaire et invité seulement), code stocké haché, acceptation via fonction serveur.
- Vérification GitHub par une GitHub App en lecture seule (permission `metadata:read` + collaborateurs), jamais un jeton personnel de Rémy.
- Le brief est construit côté serveur ; le client ne reçoit jamais les champs exclus.

## Logo « La place ouverte » (branche `dotty/agora-identite-place-ouverte`)
Intégration en aperçu, sans déployer :
1. `git fetch origin dotty/agora-identite-place-ouverte && git switch -c claude/logo-place-ouverte origin/dotty/agora-identite-place-ouverte`
2. Favicon : remplacer, dans `public/ville/index.html`, `app.html` et `mentions.html`, la ligne `<link rel="icon" … href="favicon.svg">` par :
   ```html
   <link rel="icon" href="assets/dotty/favicon.ico" sizes="any">
   <link rel="icon" type="image/svg+xml" href="assets/dotty/favicon.svg">
   <link rel="apple-touch-icon" href="assets/dotty/agora-icon-light.png">
   ```
3. Accueil (`index.html`, `.brand`, fond sombre) : remplacer le `<svg>` inline (coupole) par
   `<img src="assets/dotty/agora-lockup-light.svg" alt="AGORA" height="30">` et retirer le texte « AGORA » à côté s’il fait doublon.
4. Ville (`app.html`, `.brand`, fond clair) : remplacer le `<svg>` 30 px par `<img src="assets/dotty/agora-icon-dark.svg" alt="" width="30" height="30">`.
5. Vérifier en local : `python3 -m http.server -d public 8080` → `http://localhost:8080/ville/` et `/ville/app.html` (desktop + 390 px). Avant tout push, ajouter le même `vercel.json` qu’ici avec `"claude/logo-*": false` si on ne veut aucun aperçu.

---

# Partage de fiche Wonq (6 déc. 2026)

Parcours : une personne partage la **fiche** d’un Wonq → l’ami la **lit** → il l’**importe** comme son propre Wonq → il lance une **vraie tâche** sur une **parcelle de test** avec **son propre fournisseur**, déjà autorisé par lui. Premier métier : **Scripteur** (`public/ville/amis/fiches/scripteur.json`).

## Format `agora.wonq-card` v1
Champs autorisés uniquement : `format`, `version`, `name`, `role`, `baseRole` (un des 12 métiers), `language`, `mission`, `checklist` (1 à 12 points), `output.sections` (format du résultat), `example` (`fictional: true` obligatoire).

Refusés partout dans la fiche, même imbriqués : historique, mémoire, notes, projet, parcelle, brief, compte, e-mail, propriétaire, clés, secrets, jetons, fournisseur, crédits, solde, facturation, droits, permissions, connecteurs, outils, MCP, scripts, hooks, commandes, plugins, skills, env, prêts. Sont aussi refusés : tout secret ou e-mail repéré dans le texte, et toute commande d’installation (`npx`, `npm install`, `pip install`, `claude mcp add`, `curl … | sh`, `<script>`). Une fiche refusée n’est jamais importée, même en partie.

L’import crée un Wonq neuf au nom de l’ami : historique vide, `tools` et `connectors` vides et figés, aucune référence au propriétaire d’origine. Il n’exécute et n’installe rien. Les outils de chaque ami restent les siens.

## Mode prêt existant : non utilisé
Lecture de l’Edge Function `agora-agent` déployée (v2), sans la modifier. Quand `loanId` est fourni :
- la clé IA vient de `keyFor(loan.owner, …)` : **le solde du prêteur paie** ;
- la mémoire lit `agora_works` du prêteur (`memOwner = loan.owner`, 4 derniers travaux) et ses `notes` de style : **son historique part vers le modèle** et peut ressortir dans la réponse de l’emprunteur.

Ce mode ne peut pas être isolé sans modifier la fonction en production, donc ce parcours ne l’utilise pas. Ici, la tâche passe par `runTask`, qui refuse tout fournisseur qui n’appartient pas à celui qui lance (le test vérifie que le fournisseur du prêteur n’est jamais appelé). Seul l’historique du Wonq de l’ami sert de mémoire. Correctif proposé pour plus tard, à valider par Rémy : retirer le prêt ou le réécrire pour qu’il utilise la clé et la mémoire de l’emprunteur.

## Tests rejouables (hors ligne)
```
node --test scripts/amis-wonq-test.mjs scripts/amis-offline-test.mjs   # 23 tests
node scripts/amis-wonq-run.mjs --sans-fournisseur   # refus no_provider, rien envoyé
node scripts/amis-wonq-run.mjs --simule             # import + tâche + résultat conservé
```
Le résultat simulé est écrit dans `.agora-preprod/u-lina/` (`wonq-scripteur.json` avec l’historique, `resultat.md`), dossier ignoré par git.

## Le seul prérequis pour un appel réel
Une **clé API Anthropic dédiée à ce test et plafonnée**, créée par l’ami dans sa propre organisation Claude Console (limite de dépense, ou crédits seuls sans moyen de paiement), puis exportée sous un nom distinct :
```
AGORA_AMI_ANTHROPIC_KEY=... node scripts/amis-wonq-run.mjs --reel --je-paie
```
Le nom distinct de `ANTHROPIC_API_KEY` est voulu : si cette variable est définie, Claude Code facture à l’API au lieu de l’abonnement. L’appel est limité à 1 200 jetons de sortie, avec `claude-haiku-4-5` par défaut (`AGORA_MODEL` pour changer). Les données sont fictives. Sans la clé ou sans `--je-paie`, rien n’est envoyé.

## Crédits API de Claude Max (vérifié sur la documentation, rien relié ni créé)
- Max 5x et Max 20x incluent des crédits API mensuels (100 $ et 200 $), à condition de relier **une** organisation Claude Console au forfait depuis claude.ai → Settings → Billing → « Link organization ». Le lien ne peut pas être changé soi-même : bien choisir l’organisation.
- Pas de moyen de paiement requis côté Console. Si l’organisation n’a pas d’autres crédits, les requêtes s’arrêtent quand le solde est épuisé, sans être facturées. Les crédits expirent à chaque cycle, sans report.
- Ils couvrent l’API, l’Agent SDK, Managed Agents et le Playground, mais **pas Claude Code** ni l’usage supplémentaire des applis Claude.
- Conclusion : c’est une source possible pour la clé dédiée de l’ami (plafond naturel = crédits du mois), à condition que l’ami ait Max et relie lui-même une organisation dédiée. Cela reste une clé API facturée à son organisation, pas un jeton Pro/Max ni une connexion Claude.ai.

## Reels
Aucun Reel ne doit montrer un transfert automatique de Wonq, un MCP actif ou un prêt qui « utilise les jetons du propriétaire » tant que ce n’est pas démontré. Ce qui est démontré à ce stade : partage de fiche, lecture, import, tâche avec la propre IA de l’ami.
