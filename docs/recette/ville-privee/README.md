# Ville privée · projet pilote Studio Roblox — recette du 6 décembre 2026

Branche : `claude/ville-privee-studio-roblox`, partie du `main` 92fbe37. Rien n'est fusionné, publié, migré ni payé.
Le lot Amis n'est pas touché.

## Ce que fait la branche

| Étape | État | Détail |
|---|---|---|
| Environnement de test (`?env=test`) | **vérifiée** | Backend simulé dans le navigateur, bandeau visible. Aucune requête vers Supabase ni Stripe (la recette échoue sinon). |
| Connexion par code e-mail | **simulée** | Le code s'affiche dans une « boîte de réception de test ». En production, l'écran de connexion n'a pas changé (mot de passe). |
| Connexion Google | **non connectée** | Bouton présent en test, il répond « non connecté ». Le fournisseur Google n'est pas configuré côté Supabase, je ne l'ai pas activé. |
| Ville attachée à l'identité | **vérifiée (test)** | Le brouillon local est maintenant rangé par compte (`agora-city:<id>`). Avant, deux comptes sur le même navigateur partageaient le même brouillon. |
| Titre et brief persistants | **vérifiée (test)** | Après rechargement. La copie locale la plus récente gagne si l'envoi au serveur a été coupé, et l'envoi en attente part à la fermeture de la page. |
| Ville du propriétaire : aucun achat | **vérifiée (test)** | Le propriétaire construit au-delà des 3 parcelles gratuites sans prix ni redirection. En test, aucun compte n'est redirigé vers un paiement. |
| Brief structuré → vitrine → contrôle | **vérifiée (test)** | Objectif, public, action principale, catalogue relié. Contrôle : brief, catalogue, format des liens, miniatures. |
| Projet Studio Roblox, liens vérifiés | **vérifiée (format)** | Les 9 jeux publiés et leurs liens viennent de la base Notion « Catalogue des jeux — Roblox Studio » (relevé du 5 déc.), copiés dans `public/ville/data/studio-roblox.json`. Format des liens vérifié ; ouverture réelle des pages Roblox **non vérifiée** (le réseau de travail bloque roblox.com). Les 3 jeux testés dans Studio mais pas publiés n'ont pas de lien. |
| Banque (lecture seule) | **vérifiée** | Roblox : « Non relevé » (les Robux sont vides dans Notion). Stripe, Gumroad, App Store, Google Play : « Non connecté ». Aucun montant affiché. |
| Dépôt de test privé GitHub | **simulée** | `src/preview/` : adaptateur simulé, sans réseau. Aucune autorisation de test n'existe pour AGORA. |
| Vercel de test protégé | **simulée** | Idem. Un aperçu simulé n'a jamais d'URL et n'est jamais présenté comme déployé. |
| Reprise sans doublons | **vérifiée (simulée)** | Registre écrit après chaque étape : une relance ne refait rien, une coupure reprend à l'étape suivante, un brief modifié ne recrée ni dépôt ni projet. |

Connexions qui manquent pour un vrai aperçu (à donner par Rémy, pas par moi) :
- GitHub : une application installée sur **un seul dépôt de test privé**.
- Vercel : un **projet de test protégé**, séparé de `agora-world-live`.

## Tests rejouables

```
npm test                 # 13 tests Node : aperçu simulé, reprise, contenu publié, brief, contrôle, Banque
npm run test:e2e         # 23 vérifications navigateur, comptes fictifs, hors ligne
npm run captures -- apres
```
Prérequis du test navigateur : Python 3, Playwright, un Chrome (variable `CHROME`).

Les tests Node (`npm test`) lisent un catalogue synthétique, `tests/fixtures/studio-roblox.json`, partagé par `tests/preview/preview.test.js` et `tests/ville/projet.test.js`, et ne dépendent plus de `public/ville/data/studio-roblox.json`, qui est ignoré par Git.

## Boucle de critique visuelle

Un seul brief. Captures au même cadrage avant/après à 1440, 390 et 320 px, sur l'image réelle et l'interaction
(entrée des cartes figée à 220 ms, filtre figé à 120 ms, fiche figée à 110 ms, puis états finaux).
Planche : `avant-apres.jpg`. Captures complètes : `avant/` et `apres/`.

Les trois critiques ont été faites séparément, chacune sur les captures seules et avec un seul angle.
Elles viennent toutes de Claude, pas de trois agents distincts.

**1. Direction artistique et hiérarchie**
- Les trois cartes décoratives du haut se recouvrent : « Big Ham… » et « …or » sont coupés. On croit à un bug. *(le plus visible)*
- Les couvertures montrent deux initiales (« BH », « BL », « E2 ») : on dirait des avatars provisoires, et 5 cartes sur 9 ont la même couleur.
- Le surlignage jaune du titre se coupe en deux morceaux à 1440 px (« à » seul, puis « lancer »).
- L'ombre décalée du bouton principal se lit comme un second bouton sur mobile.

**2. Compréhension et action**
- Le public visé (« Joueurs de 9 à 16 ans et parents… ») et l'objectif interne sont affichés aux joueurs : c'est du brief, pas un message.
- Le surtitre répète « Studio Roblox » après « PNC Game Studio ».
- Deux cibles par carte (ouvrir la fiche, « Jouer ») : c'est compréhensible, mais « Jouer » doit rester l'action la plus visible.

**3. Mobile, mouvement, accessibilité**
- À 390 px, la pile décorative prend 40 % du premier écran avant le titre.
- Pendant l'ouverture de la fiche (110 ms), la fiche est translucide : le texte de la carte du dessous transparaît.
- À 320 px, une carte occupe presque tout l'écran : 9 écrans pour parcourir les jeux.
- Dans la ville sur mobile, le panneau ouvert cache la barre d'outils, et « Ouvrir la vitrine » demande de faire défiler le panneau.

**Les trois corrections retenues**
1. Pile du haut : cartes décalées en escalier, chaque nom reste lisible. Elle est retirée sous 820 px, et le titre arrive en haut de l'écran.
2. Couvertures : le nom du jeu devient l'image. Les couleurs tournent pour que deux voisins ne se ressemblent jamais, et chaque genre a son motif (picots, rayures, grille, confettis, anneaux). Le bouton « Jouer » prend la couleur du jeu, en texte blanc sur le bleu pour garder le contraste (3,4:1 → 5,2:1). Le surlignage du titre reste d'un seul tenant.
3. Texte public : le brief reste interne. La page dit maintenant « Choisissez un jeu : il s'ouvre directement dans Roblox. », et le surtitre ne garde que le studio.

**Restent à faire (vus, non corrigés dans ce lot)** : la fiche translucide pendant l'animation, les cartes horizontales compactes à 320 px, l'ombre du bouton sur mobile, et le panneau de la ville qui couvre la barre d'outils sur mobile (ce dernier existait déjà sur `main`).

## Ce qui n'est pas vérifié

- Le comportement en production (Supabase réel) des nouveaux champs : ils vivent dans `agora_cities.data`, sans migration, mais je ne les ai pas testés sur la vraie base.
- L'ouverture réelle des pages Roblox et l'affichage des miniatures `rbxcdn.com` : bloqués depuis l'environnement de travail. Les couvertures dessinées servent de repli.
- Les polices du reste de la ville (Google Fonts) : bloquées ici, donc les captures de la ville utilisent une police de repli. La vitrine, elle, a ses polices dans le dépôt (Archivo Black et DM Sans, OFL).
- React Three Fiber et gltfjsx : évalués, non installés. La ville reste en JS sans compilation ; les ajouter imposerait une étape de build. Ils ne valent le coup que pour un vrai rendu 3D des bâtiments.

## Aucun déploiement depuis cette branche

Le dépôt est relié à Vercel : chaque branche poussée crée normalement un aperçu, et celui du projet `souche` n'est pas protégé.
Deux fichiers `vercel.json` (à la racine et dans `souche/`) désactivent les déploiements **pour cette seule branche**.
Ils ne changent rien au build de `main`. On pourra les retirer avant une éventuelle fusion.
