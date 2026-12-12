# Recette AGORA : vue d'ensemble

Toute la recette tourne en local : un Chrome local, le serveur statique de test et, pour les parcours à deux comptes,
le serveur de recette `server/recette` (127.0.0.1, données dans un dossier temporaire hors du dépôt).

La connexion se fait par un code à 6 chiffres vérifié côté serveur. Les comptes A (« propriétaire ») et B (« second »)
sont générés au démarrage.

Il n'y a aucune production, aucun Supabase, aucun Stripe, aucune IA et aucun service externe. Aucun code, adresse ou
jeton n'apparaît dans le dépôt ni sur les captures.

Prérequis : Node, Python 3 avec Playwright, et un Chrome (variable `CHROME`, par défaut `/usr/bin/google-chrome`).

## Commandes

| Commande | Ce qui est vérifié |
|---|---|
| `npm test` | Tests Node : serveur de recette (codes, sessions, droits, redémarrage), modèle de vitrine, aperçu, fixtures synthétiques |
| `npm run test:parcours-recette` | Parcours complet à deux comptes : boutique, Wonq, vitrine, reprise du brief, commandes Scripteur, navigateur neuf ; B isolé |
| `npm run test:redemarrage` | La vitrine survit au redémarrage du serveur de recette : même lien, brief rendu ; ancienne session refusée ; B sans accès |
| `npm run test:vitrine-echec` | Sauvegarde de la vitrine en échec (503, coupure, 502), reconstruction ou première sauvegarde : pas de faux lien, réessai sans doublon |
| `npm run test:vitrine-ailleurs` | Vitrine jamais enregistrée, puis autre navigateur du même compte : message clair, construire, même lien partout |
| `npm run test:vitrine` · `test:vitrine-etats` · `test:reconstruire` | Vitrine locale du modèle, ses états d'échec (connexion, introuvable, réseau), libellé Construire / Reconstruire |
| `npm run test:equipe` · `test:brouillon` · `test:scripteur` | Équipe d'une boutique, brouillon de demande au Scripteur, boucle Scripteur |
| `npm run test:e2e` · `test:construire` · `test:boutons` · `test:fournisseur` | Ville privée, séparation parcelle / site, boutons de confirmation, fournisseur affiché = fournisseur envoyé |

Chaque dossier de `docs/recette/` détaille son lot : écart constaté, résultats avant et après, captures.
`vitrine-serveur/` décrit l'ancien serveur, remplacé par `server/recette`.

## Non couvert

- Supabase Auth réel et ses règles d'accès (RLS) ; l'envoi d'un vrai e-mail.
- La production et les aperçus Vercel.
- Les villes partagées (Amis, Publique) et les prêts de Wonqs en mode recette.
