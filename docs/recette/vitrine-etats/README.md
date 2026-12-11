# Vitrine privée qui ne s'ouvre pas : trois états distincts

Lot UI, environnement de test uniquement : aucun déploiement, aucun service en ligne, aucune IA.

## Écarts corrigés

1. Aucun retour à la parcelle : la page ne proposait qu'un lien vers l'accueil de la ville, et la ville ne savait pas
   rouvrir une parcelle. Les liens de vitrine portent maintenant `parcelle=<id>`, et `app.html?parcelle=<id>` rouvre
   cette parcelle, seulement dans la ville du compte connecté. Sans session, la parcelle s'ouvre juste après la connexion.
2. Si la session ne pouvait pas être lue, la page restait bloquée sur « Chargement du projet… ». Ce cas affiche
   désormais « Connexion impossible », avec un délai maximal de 8 s.
3. L'écran d'échec n'était qu'une ligne de texte système. Il suit maintenant la direction artistique de la ville :
   carte blanche sur la trame à points, boutons noir et blanc de 50 px, typographies Anybody et Onest.

## Les trois états (`#msg .etat[data-etat]`)

| État | Quand | Actions |
|---|---|---|
| `connexion` | aucune session | Se connecter (la parcelle se rouvre après la connexion) |
| `introuvable` | rien pour **ce** compte | Retour à la parcelle |
| `reseau` | session illisible, serveur de recette local arrêté ou hors délai | Réessayer · Retour à la parcelle |

Rien n'est révélé à un autre compte. L'écran « introuvable » ne dépend que du lien. Le test compare son HTML et le
titre de l'onglet avec un lien inexistant : ils sont identiques au caractère près. C'est vrai en mode local et avec le
vrai 404 du serveur de recette local. Le retour à la parcelle n'ouvre que la ville du compte connecté.

Le mode local reste celui par défaut, et le propriétaire ouvre toujours sa vitrine.

## Vérification

`npm run test:vitrine-etats` lance un Chrome local en 1440 × 900 et en 390 × 844 (mobile tactile). Résultat : 32/32.

Captures : `{1440,390}-{connexion,introuvable,reseau,retour-parcelle}.webp`.
Les polices Google sont bloquées dans l'environnement de capture, donc les captures utilisent la police de secours.
