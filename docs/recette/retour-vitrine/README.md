# AG-RETURN-01 : retour automatique à la vitrine privée après connexion (serveur de recette)

**Avant :** une vitrine privée ouverte sans session affichait « Connectez-vous dans la ville avec ce compte, puis
rouvrez le lien ». Après la connexion, il fallait recopier le lien.

**Maintenant**, en mode recette seulement :
- « Se connecter » mène à la ville avec `retour=<identifiant de vitrine>`.
- Après une connexion réussie, la ville renvoie vers cette vitrine. Elle accepte un seul format, `srv-` suivi de 8
  chiffres hexadécimaux, et reconstruit la destination comme un chemin interne : `/ville/site.html?…&remote=<id>`.
  Elle n'utilise jamais une adresse lue dans l'URL.
- Le paramètre est retiré à la lecture, et le renvoi utilise `location.replace` : le bouton « retour » ne crée pas de
  boucle.
- Toute autre valeur (adresse externe, `//hôte`, chemin, identifiant invalide, `javascript:`) est ignorée, et la ville
  s'ouvre normalement.
- Le serveur décide toujours de l'accès : B arrive sur le même écran « introuvable » qu'un lien inexistant.

**Vérification :** `npm run test:retour-vitrine` (Chrome local, 390 px, serveur de recette).
- Sur le code d'avant (d83775d), le test échoue dès le premier contrôle : le lien ne porte pas la vitrine, et la
  connexion ne ramène pas à la vitrine.
- Après : 17/17.

Captures : `390-1-lien-sans-session.webp` (écran inchangé) et `390-2-vitrine-apres-connexion.webp`.
