# Aperçu privé du parcours Boutique → Scripteur — 9 décembre 2026

Branche : `claude/apercu-prive-boutique`, partie de `ced9642`. **Pas déployée.** Aucun projet Vercel n'a été modifié, rien n'a été
publié, aucune dépense n'a été engagée.

## Vérification des accès et des coûts

| Point | Constat |
|---|---|
| Dépôt `remypnc/agora-world` | **Public.** Toute branche poussée est lisible par tous. |
| Projet de production `agora-world-live` | Aperçus protégés (Vercel Authentication, sauf domaines personnalisés). C'est le projet de production : interdit pour cette recette. |
| Autres projets AGORA (`agora-world`, `agora-boutiques`, `agora-vitrines`, `souche`…) | **Aucune protection** d'aperçu (`ssoProtection: null`) : un aperçu y serait public. `souche` déploie déjà chaque branche poussée sans protection. |
| `adscube-sandbox-preview` | Non protégé, et c'est un autre produit. |
| Coût | Le plan de l'équipe Vercel n'est pas lisible avec mes outils : je ne peux pas garantir qu'un nouveau projet ou une nouvelle protection reste à 0 €. |
| Réseau de mon environnement | `*.vercel.app` est refusé par le proxy (HTTP 403) : je ne peux pas faire moi-même le contrôle « déconnecté ». |

**Seul blocage : il n'existe aucun bac à sable privé déjà protégé hors du projet de production.**
Pour en avoir un, il faut soit activer la protection d'aperçu sur un projet existant, soit en créer un nouveau. Les deux sont des changements
de configuration que personne n'a autorisés. Je n'ai donc pas déployé.

Pour débloquer, une seule décision de Rémy suffit : activer « Vercel Authentication » sur un projet non productif
(par exemple `agora-world`, inutilisé depuis le 24 nov.) et confirmer que c'est gratuit sur son plan.
Ensuite, l'aperçu de cette branche peut être créé et la recette ci-dessous rejouée telle quelle.

## Ce que prépare la branche

- **Un aperçu ne peut pas parler à la production.** Sur tout hôte `*.vercel.app` autre que la production, `env.js` impose
  l'environnement de test : comptes fictifs, stockage du navigateur, aucune requête Supabase ni Stripe. `?env=prod` n'y peut rien.
  Le bandeau affiche « Aperçu privé · comptes fictifs · aucun paiement ». La production est inchangée (tests `tests/ville/env.test.js`).
- **Recette rejouable** `tests/ville/recette_apercu.py` :
  1. Déconnecté : un appel sans cookie doit être refusé par Vercel (401/403, ou une redirection vers la connexion).
  2. Connecté : un lien de partage Vercel temporaire (passé par variable d'environnement, jamais affiché) ouvre la ville.
  3. Création de la boutique Okeysho (brief fictif), commande au Scripteur, import du **vrai script rédigé dans Claude**
     (`../boutique-scripteur/essai-reel/reponse-claude.md`, abonnement, sans API), acceptation, rechargement.
- Correction visuelle : le bouton « Accepter ce script » était coupé sur deux lignes.

## Preuves (simulation locale)

`python3 tests/ville/recette_apercu.py --local`. Le navigateur résout `apercu-local.vercel.app` vers un serveur HTTPS local :
c'est le même nom d'hôte qu'un aperçu, mais sans protection Vercel.

| Étape | État |
|---|---|
| Authentification — déconnecté | **non exécutée** (pas d'aperçu protégé) |
| Authentification — connecté | **non exécutée** |
| Aperçu isolé de la production (test imposé malgré `?env=prod`) | vérifiée |
| Création de la boutique | vérifiée |
| Import du script rédigé dans Claude, provenance « passation manuelle », 5 sections | vérifiée |
| Acceptation après rechargement | vérifiée |

Le détail est dans `etat-recette.json`, et les captures sont `1-commande`, `2-script-importe` et `3-accepte-apres-rechargement`.
Tous les tests passent : `npm test` (28), `npm run test:e2e` (23), `npm run test:scripteur` (34).

## Sur un vrai aperçu, une fois débloqué

```
APERCU_URL=https://<aperçu>.vercel.app VERCEL_SHARE_URL=<lien de partage> python3 tests/ville/recette_apercu.py
```
Le lien de partage se génère depuis Vercel. Il expire en 23 h. Il ne doit pas être écrit dans le dépôt ni dans le chat.

## À signaler

Ces branches publiques contiennent un instantané du catalogue Roblox issu de Notion (`public/ville/data/studio-roblox.json`, branche
`claude/ville-privee-studio-roblox` et ses suites) : noms, liens publics et versions des jeux. Ces informations sont déjà visibles
sur Roblox, mais elles viennent d'une base interne. Les retirer de l'historique demanderait de réécrire les branches : je ne l'ai pas fait
sans accord.
