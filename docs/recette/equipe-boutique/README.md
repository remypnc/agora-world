# Fiche Boutique : équipe et ajout d'un Wonq

## Écart constaté (avant)

- La fiche Boutique n'avait pas d'action « Ajouter un Wonq ».
- Les Wonqs assignés n'y apparaissaient pas : seulement le chiffre « Équipe » et une liste déroulante dans
  « Demander à l'équipe ».
- Pour assigner un Wonq, il fallait le glisser sur le bâtiment, ce qui est impossible au clavier et peu pratique sur
  mobile. Sinon, il fallait passer par la fiche du Wonq lui-même.

## Maintenant

- **Section « Équipe » dans la fiche.** Les Wonqs assignés s'affichent en rangée horizontale qui défile. Toucher un
  Wonq ouvre sa fiche (parcours existant).
- **« Ajouter un Wonq »** ouvre un sélecteur séparé : un dialogue modal natif, hors du contenu de la fiche, qui ne le
  modifie pas tant qu'on ne valide pas.
  - Il liste les Wonqs de la ville qui ne sont pas déjà dans cette boutique : libres, ou affectés ailleurs (« il
    changera de parcelle »). Plusieurs choix sont possibles, et le bouton affiche « Ajouter 2 Wonqs ».
  - Le focus va sur le premier choix et reste dans le dialogue. Échap et Annuler ferment sans rien écrire. Le focus
    revient ensuite sur « Ajouter un Wonq ».
  - **« Engager un nouveau Wonq »** rouvre l'embauche existante de la ville, qui assigne déjà à la parcelle ouverte.
    Aucun nouveau parcours ni bouton « Créer », aucune IA.
  - Les Wonqs prêtés par un ami restent placés depuis leur propre fiche, car ils passent par la ville de l'ami.
- **Mobile :** le sélecteur s'ouvre en feuille pleine largeur en bas d'écran.
- **Mouvement réduit :** aucune animation d'ouverture.
- **Code partagé :** l'affectation réutilise la même fonction que le champ « Travaille à » de la fiche Wonq
  (`placeResident`).

## Vérification

`npm run test:equipe` : Chrome local, fiche de recette réelle « Ma boutique » de la ville de départ (1 Wonq assigné,
2 libres), en 1440, en 390 tactile et en 390 avec mouvement réduit. Résultat : 42/42.

Captures : `{1440,390}-{1-fiche,2-selecteur,3-apres-ajout}.webp`.

## Réaffecter un Wonq depuis une autre boutique

**Écart constaté.** L'option disait seulement « Travaille à « X » : il changera de parcelle ». Une fois la case cochée,
rien près du bouton « Ajouter » ne rappelait que le Wonq quitterait l'autre équipe. Avec une liste longue, la ligne
cochée pouvait même sortir de l'écran.

**Maintenant**, sans seconde confirmation :
- L'option indique « Dans l'équipe de « Ma boutique » ».
- Dès qu'un Wonq qui travaille ailleurs est coché, une ligne apparaît au-dessus des boutons : « Cap quittera l'équipe
  de « Ma boutique ». » Elle est lue par les lecteurs d'écran (`role=status`).
- Le bouton devient « Déplacer ici », ou « Ajouter 2 et déplacer » pour un choix mixte.
- Après validation, l'annonce indique les deux côtés : « Cap rejoint « Atelier Minute ». Cap quitte « Ma boutique ». »

**Vérifié** (`e2e_equipe.py`, 1440 et 390) :
- Annuler laisse le stockage et les deux équipes intacts.
- Après validation, les deux équipes sont à jour (compteur « Équipe » compris), et elles le restent après rechargement.
- Aucune fenêtre de confirmation supplémentaire ne s'ouvre.

Résultat : 68/68 sur deux exécutions.

Captures : `390-4-deplacement.webp` (avant confirmation) et `390-5-apres-deplacement.webp`.
