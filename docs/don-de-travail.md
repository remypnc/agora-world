# AGORA · Don de travail (V1 texte)

Branche `claude/amis-don`, isolée et non fusionnée. Le `vercel.json` (`claude/amis-*` désactivé) empêche tout déploiement. Rien n'a été appliqué à la production : ni migration, ni fonction, ni droit, ni coût.

## Le principe
A (donateur) autorise **son** Wonq pour **une** tâche du projet de B, avec un budget strict qu'il choisit. Le projet, le brief versionné et le résultat appartiennent à B. A ne voit que la phrase de demande, l'état et la consommation : ni brief, ni données envoyées, ni résultat, ni historique, ni droit sur le projet. Ce parcours n'a **aucun lien avec le prêt actuel** (`agora_loans`, `loanId` de `agora-agent`), qui reste inchangé et inutilisé. Aucun login ni jeton Claude Pro/Max n'est partagé : l'exécution utilise une clé API au nom de A.

## Parcours
1. **B** écrit ou dicte son brief (texte modifiable avant d'enregistrer) → version immuable `v1`.
2. **B** invite A par l'e-mail de son compte AGORA, avec une phrase de demande. Aucun message n'est envoyé. La réponse est la même que le compte existe ou non.
3. **A** voit l'invitation dans « Mes dons », choisit un budget (0,02 $, 0,05 $ ou 0,20 $, avec appels, jetons et temps associés) et prête Scripteur, ou refuse.
4. **B** approuve explicitement les **données minimales** remises au worker : une copie qu'il réduit, sans clé ni e-mail.
5. **B** lance la tâche. Le worker s'exécute avec la clé Anthropic de A, modèle imposé `claude-haiku-4-5`, sans mémoire, outil, MCP ni script.
6. Le résultat est **privé à B**. B l'accepte ou le refuse ; les deux actions sont idempotentes. Accepter crée une **proposition sur une copie** du brief, que B peut réviser. Seul B intègre, et l'intégration crée une nouvelle version : l'originale reste intacte.
7. A ou B peut révoquer à tout moment. Expiration après 1 à 7 jours.

## Garanties tenues par la base (`supabase/migrations/20261206120000_agora_gift.sql`)
- Tables dans un schéma privé, sans accès direct. Les utilisateurs passent par `public.agora_gift_*` et le worker par des fonctions réservées à `service_role`.
- Brief immuable : un trigger bloque toute modification, même en administrateur.
- **Plafond atomique** : chaque appel réserve d'abord, sous verrou de ligne, son pire cas (appel, jetons, coût). Le solde se fait ensuite avec la consommation réelle. Les vérifications portent sur le temps écoulé, l'expiration et la révocation. Plafonds durs : 2 $, 300 s, 5 appels, 20 000 jetons, 7 jours.
- Arrêt en erreur : statut `failed`, aucun nouvel essai, aucun résultat. Si l'erreur survient pendant un appel, le pire cas est compté. Une révocation pendant l'appel empêche l'écriture du résultat.

## Ce qui fonctionne réellement (testé ici)
| Test | Où | Résultat |
|---|---|---|
| 2 identités + 1 tiers, cloisonnement, secret absent, refus sans mutation, acceptation et intégration idempotentes, brief intact, révocation, expiration, arrêt en erreur | Postgres 16 local, migration réelle | 42 vérifications OK |
| Plafond sous concurrence | 40 réservations simultanées sur un job limité à 3 appels | 3 acceptées, jamais au-delà |
| Worker de bout en bout avec un fournisseur simulé | même Postgres | résultat **persisté** et lisible par B seul ; tests sans fournisseur, erreur, révocation pendant l'appel, temps, jetons et coût OK |
| Page Don (PWA, dictée, budget, approbation, lecture, acceptation, proposition, intégration) | Chromium sans réseau, faux serveur | 14 vérifications OK, sans erreur JavaScript |
| Sans configuration de test | Chromium | page inactive, **aucune** requête vers Supabase |

Rejouer :
```
runuser -u <utilisateur-non-root> -- bash supabase/tests/run-local.sh   # base + concurrence + worker
python3 scripts/don-ui-test.py                                           # interface (Playwright)
node --test scripts/amis-offline-test.mjs scripts/amis-wonq-test.mjs     # lots précédents
```

## Ce qui ne tourne pas encore (blocages précis)
1. **Pas d'environnement de test en ligne.** L'organisation Supabase « remypnc » est en plan **gratuit** avec **2 projets actifs** (`okeysho` = production, `adscube-preview`). Un projet de test exige donc de mettre l'un d'eux en pause, ou de passer à un plan payant. Je n'ai rien changé.
2. **Le projet de test n'aura pas le schéma de la ville.** Les tables et fonctions existantes (`agora_cities`, `agora_works`, `agora_set_ai_key`, `agora_get_ai_key`…) ne sont pas dans le dépôt. Il faut exporter leur structure depuis la production, **sans données**, puis l'appliquer au projet de test.
3. **Pas d'appel réel.** Il faut une clé API Anthropic au nom du donateur, dédiée et plafonnée. Sans achat, la seule voie officielle est la suivante : un donateur abonné à Claude Max relie une organisation Console dédiée à son forfait et utilise les crédits API mensuels inclus. Quand ils sont épuisés, les requêtes s'arrêtent sans facturation, à condition qu'aucun moyen de paiement ne soit enregistré. Sinon, il faut acheter des crédits API, ce qui est exclu ici.

## Qui fait quoi pour le premier test réel
| Qui | Action |
|---|---|
| **Rémy** | Libérer une place Supabase gratuite (mettre `adscube-preview` en pause quand AdsCube n'en a plus besoin, par exemple), puis créer le projet `agora-test` en plan gratuit. Il accepte la migration dans ce seul projet. |
| **Claude** (sur demande de Rémy) | Exporter la structure de la ville depuis la production (lecture seule, sans données), l'appliquer au projet de test avec `agora_gift`, déployer `agora-gift-run` **sur le test uniquement**, puis remplir `don-config.js` avec l'URL et la clé **publiable** du test. |
| **Rémy** | Créer deux comptes de test distincts dans le projet de test (B = lui, A = un ami ou un 2e e-mail). Aucun compte de production. |
| **Donateur A** | Utiliser sa propre clé : relier son forfait Max à une organisation Console dédiée sans moyen de paiement, créer une clé dédiée et l'enregistrer dans « Mes IA » de la ville **de test**. Ne jamais la partager. |
| **B puis A puis B** | Brief dicté et corrigé → invitation → budget Petit (0,02 $) → approbation des données → lancement → lecture → accepter ou refuser → intégrer. Puis faire un essai de révocation en cours de route. |
| **Aperçu** | Seulement si Rémy l'autorise : retirer `claude/amis-*` de `vercel.json` sur une branche de test pour obtenir un aperçu Vercel **protégé** (SSO). Jamais en production. |

## Plus tard (hors V1)
- Blender : worker isolé (conteneur sans réseau sortant sauf API, système de fichiers limité au dossier du job, quotas CPU/temps), seulement des fichiers autorisés en entrée et en sortie ; le résultat devient un fichier ou un patch privé, avec le même circuit d'acceptation.
- Résultat sous forme de `patch` : déjà prévu dans le schéma (`kind = 'patch'`), jamais fusionné automatiquement.
- Reels : ne rien promettre de ce parcours tant que le premier test réel n'est pas passé.
