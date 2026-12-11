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
