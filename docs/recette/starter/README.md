# AG-STARTER-01 : « Ma boutique » devient un décor de départ, non compté

Ce lot ne concerne que la recette locale : aucune donnée réelle, aucun serveur de production, aucun Stripe et aucune
IA. Hors mode recette, la ville n'a pas changé.

## Avant (ba44c32)

Pour un nouveau compte, la parcelle préremplie « Ma boutique » se comportait comme une vraie boutique :
« Construire le site » actif, Scripteur, équipe, champs modifiables. On obtenait donc, de fait, une boutique gratuite
en plus de la parcelle offerte. Le serveur de recette acceptait aussi une vitrine sur cette parcelle (id 1).

## Maintenant

- **Le décor est illustratif.** En mode recette, la fiche de « Ma boutique » affiche « Décor de départ » et explique
  qu'il ne compte pas et ne reçoit ni site ni commande. Elle n'a ni « Construire le site », ni Scripteur, ni équipe,
  ni champ à enregistrer. Dans la liste, la parcelle est marquée « décor », et le compteur affiche
  « 0 parcelle + décor ».
- **Le CTA est explicite.** « Créer ma parcelle offerte » ouvre le brief de la vraie première parcelle, par le même
  chemin que le bouton « + ». Une fois le droit offert utilisé, le décor le dit et ne propose plus de créer.
- **Avant confirmation, rien n'est enregistré** via le décor : ni vitrine ni projet.
- **Seule la parcelle réelle donne accès à une vitrine privée.** La ville est enregistrée juste avant l'envoi de la
  vitrine, pour que le serveur connaisse la parcelle.
- **Serveur de recette :** `PUT /vitrines/by-parcel/:id` est réservé aux parcelles réelles présentes dans la ville
  du compte. Le décor (id 1), une parcelle inconnue ou celle d'un autre compte reçoivent 403 `code: parcelle`.
- **Les vitrines historiques** (y compris une ancienne vitrine du décor) ne sont jamais supprimées. Elles restent
  lisibles, et la fiche du décor propose « Ouvrir l'ancienne vitrine » si elle existe.
- **La seconde parcelle demande toujours un droit payé** (AG-QUOTA-01).

## Vérification

| Commande | Résultat |
|---|---|
| `npm test` | 52/52, dont : vitrine refusée sur le décor, sur une parcelle inconnue ou sur celle d'un autre compte ; vitrine historique lisible |
| `npm run test:starter` (Chrome 390 px) | 16/16. Sur le code d'avant, échecs dès la liste et la fiche du décor |

Tests adaptés, et seulement là où ils utilisaient l'ancien départ comme raccourci : chaque compte crée maintenant sa
parcelle réelle par le formulaire normal. Les contrôles sont inchangés.
- `parcours-recette` : la commande en attente est passée sur la parcelle réelle et retrouvée dans un troisième
  navigateur. B crée sa boutique.
- `retour-vitrine`, `vitrine-ailleurs`, `vitrine-pied` : une parcelle réelle est créée avant la vitrine.
- `vitrine-echec` : le scénario de la première sauvegarde est porté par B, et A vérifie qu'il ne voit pas la
  vitrine de B.

Captures (390 px, bouton de compte masqué) : `390-1-tuile-decor.webp`, `390-2-parcelle-reelle-vitrine.webp` et
`390-3-seconde-bloquee.webp`.
