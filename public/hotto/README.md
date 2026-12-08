# HOTTO by OKEYSHO

Cadeaux emballés et livrés à domicile, avec la carte de l'acheteur. Deux façons d'acheter : un produit précis, ou un cadeau surprise (Noël ou anniversaire) à 20, 50 ou 100 €. Les produits viennent du stock restant de boutiques, de créateurs et de grandes surfaces.

- `index.html` : la boutique. Elle contient le cadeau surprise (paliers dans `catalogue.js`), l'aperçu du catalogue, le film et la précommande. La précommande ouvre un e-mail prérempli vers contact@okeysho.com : il n'y a encore aucun paiement en ligne.
- `commercants/` : la page pour les commerçants et les grandes surfaces (qui fait quoi, photos, volumes).
- `hotto-logo.svg`, `hotto-logo-clair.svg`, `favicon.svg` : le logo, tracé d'après Archivo Black, avec le nœud sur le dernier O.
- `fonts/` : polices auto-hébergées (Archivo Black, DM Sans, Gelasio italique), sous licence SIL OFL, découpées au latin.
- `img/` : les photos, générées dans le fichier Figma « HOTTO — images du site », où les calques portent les mêmes noms.
  - **Les fichiers actuels sont des aperçus de 256 px.** Remplace-les par les exports JPG pleine résolution de ces calques.
  - Lance ensuite `bash scripts/hotto-video.sh` pour refaire le film `hotto-boucle-*.mp4`.

À valider avant l'ouverture des paiements :
- le statut de vendeur (achat-revente proposé) ;
- les CGV et la rétractation ;
- l'encadrement juridique des paliers surprise (risque de loterie, voir Notion).
