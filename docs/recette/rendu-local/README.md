# AG-RENDER-01 : vitrine HTML réellement servie en local, à partir d'un brief de recette

Ce lot ajoute des contrôles à `tests/ville/e2e_redemarrage.py`, sans dupliquer ceux déjà présents (redémarrage du
serveur, écran « introuvable » pour B).

**Ce qui est vérifié**, après le redémarrage du serveur de recette et la reconnexion de A dans un navigateur neuf :
- **Le document est réellement servi.** Le serveur de recette répond 200 en `no-store`, avec un document HTML
  complet (`<!doctype html>` … `</html>`), produit par le modèle AGORA sans IA, qui le dit.
- **Il contient deux valeurs propres au brief** : « réparation de vélos le dimanche matin » et « cour pavée de la rue
  des Tilleuls ». La page affiche exactement ce HTML.
- **Il est absent pour B.** Avec sa propre session, l'API répond 404, sans HTML ni aucune valeur du brief de A, et
  rien n'apparaît à l'écran.
- **Un visiteur qui n'a que l'URL ne peut pas le lire** :
  - il voit l'écran « Connectez-vous », sans vitrine ;
  - l'API répond 401 sans HTML ;
  - la page de l'URL n'est qu'une coquille statique, sans contenu de la vitrine.

Tout reste local : aucune production, aucun Supabase, aucune IA et aucun compte externe.

`npm run test:redemarrage` : 26/26.

Captures (390 px) : `390-A-vitrine-servie.webp` et `390-visiteur-refuse.webp`.
