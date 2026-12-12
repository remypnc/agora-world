# Vitrine construite dans un autre navigateur, jamais enregistrée

**Cas.** La toute première sauvegarde d'une vitrine sur le serveur de recette échoue. La ville du compte note bien
qu'une vitrine existe, mais elle n'est que dans le navigateur où elle a été construite.

**Avant** (13/17) :
- Dans un autre navigateur du même compte, la fiche affichait « Reconstruire le site » sans aucun lien ni explication.
- Dans le navigateur initial, l'aperçu local ouvert dans un nouvel onglet demandait de se connecter : le lien ne
  portait pas l'adresse du serveur de recette.

**Après** (17/17) :
- `hasSite` ne compte qu'une vitrine ouvrable depuis ce navigateur : site IA, lien serveur, ou aperçu local présent ici.
  Une vraie vitrine distante n'est donc jamais masquée.
- Dans un autre navigateur, la fiche dit : « Une vitrine a été construite dans un autre navigateur, mais elle n'a pas
  été enregistrée : elle n'est pas disponible ici. Construisez-la ici pour l'enregistrer. » Le bouton affiche
  « Construire le site ».
- Le lien d'aperçu local porte `recette=` en mode recette.
- Après une réussite depuis l'un ou l'autre navigateur, les deux ouvrent le même lien. B ne le voit pas.

**Vérification :** `npm run test:vitrine-ailleurs` (Chrome local, 390 px, serveur de recette local).

Capture : `390-autre-navigateur.webp` (bouton de compte masqué).
