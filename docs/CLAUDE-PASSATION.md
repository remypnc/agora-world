# Agora : passation Claude Code

Le dépôt existant reste la référence : https://github.com/remypnc/agora-world. Cette branche ne remplace ni main ni le déploiement existant.

- Ville : lire README.md, world.json, world/ et src/. Vérifier d'abord le comportement actuel en simulation.
- Parcelles : lire parcelles/, public/ et le schéma existant dans le projet avant de proposer une migration. Distinguer espace personnel privé, monde personnel partageable et place publique World Wide. La vitrine seule ne remplace pas la ville.
- Produits : IDEAS.md, products/, catalogue/, agents/, presets/ et souche/. Chaque produit conserve sa propre direction artistique.
- Design : invoquer /design-taste-frontend (adaptation locale, sans commandes automatiques) et tester mobile, clavier et mouvement réduit.
- Premier lot : aller d'un projet à sa première maison visible avec un seul appel à l'action ; viser des captures 390 et 1440. Décrire les manques au lieu d'inventer des fonctions.
- Pas de paiement en production, de données client, de secrets, de rushes du film ou de dossiers privés dans ce dépôt public. Pas de déploiement ni d'achats sans consigne distincte.

Lancer npm run demo d'après le README ; ne pas demander de jeton ni réutiliser des données privées pour vérifier la démo.
