# AG-VITRINE-MOBILE-01 : bandeau du bas de la vitrine privée, en largeur étroite et texte agrandi

**Défaut reproduit** (code d5e9a1b, 44/68). Le bandeau était un conteneur flex de 34 px de haut : chaque morceau de
texte autour du lien « AGORA » devenait une colonne. Conséquences :
- la phrase était coupée en colonnes, et « , sans IA » était détaché de « AGORA » ;
- le texte ne grandissait pas quand on agrandit la police (12,5 px fixes) ;
- au zoom de 200 % (390 → 195 px CSS, 320 → 160 px CSS), le texte débordait du bandeau (47 et 55 px de contenu
  pour 34 px).

**Correction** (`public/ville/site.html` seulement) :
- le bandeau est en flux normal : une seule phrase centrée, dont le lien fait partie ;
- sa hauteur suit le contenu, et sa police est en `rem` (12,5 px par défaut) ;
- la page et les écrans d'état s'arrêtent au-dessus du bandeau, grâce à `--bar-h` (hauteur réelle mesurée) ;
- le lien « AGORA » a un focus clavier blanc de 2 px, visible sur le fond noir.

Aucune fonctionnalité ajoutée. Le texte du statut est inchangé.

**Vérification :** `npm run test:vitrine-pied` (Chrome local). Le test passe sur la vitrine servie à A et sur la même
URL pour un visiteur, à 320 px, à 390 px, à 390 px avec la police à 200 %, et en zoom de 200 % (195 et 160 px). Il
vérifie :
- texte entièrement dans le bandeau, phrase continue ;
- pas de défilement horizontal, pas de chevauchement avec la page ou la carte ;
- statut lisible, liens distincts atteints au clavier avec un focus visible.

Résultat : 68/68.

Captures : `390-vitrine.webp` et `390-vitrine-texte-200.webp`. Le contour blanc autour de « AGORA » est le focus
clavier laissé par le test.
