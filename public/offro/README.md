# OFFRO by OKEYSHO

Le bon cadeau numérique des petits restaurants, salons et ateliers : une page « Offrir », un bon PDF numéroté, un registre des bons et une affiche QR. Idée du 11 décembre 2026 (page Notion PARCELLES, « Idées du jour »).

- `index.html` : la page de vente (39 € le kit Noël, 149 € pour 5 commerces, 19 € pour la Saint-Valentin). La commande part par e-mail à contact@okeysho.com : aucun paiement en ligne, aucun lien Stripe.
- `exemple/` : un restaurant fictif, Le Petit Comptoir, marqué comme tel sur chaque page.
  - `index.html` : la page « Offrir ». On choisit un bon, on le personnalise, le bon s'affiche avec un numéro unique et s'imprime en A5 paysage (ou PDF via le navigateur). Option Bonus janvier affichée à partir de 50 €.
  - `registre.html` : ce que voit le commerçant. Vérifier un numéro, cocher « payé » / « utilisé », bons qui expirent sous 30 jours.
  - `affiche.html` : l'affiche A4 du comptoir, avec le QR code vers la page « Offrir » (qrcodejs depuis cdnjs ; sans réseau, l'adresse s'affiche à la place).
- **Démo seulement** : les bons créés dans l'exemple sont gardés dans le `localStorage` du navigateur (clé `offro-demo-registre`). Aucun paiement, aucune donnée envoyée.

Pour une vraie boutique, il faudra (comme GIVRO) une table Supabase privée au commerce pour le registre, la page « Offrir » branchée sur le lien de paiement du commerçant, et le rappel du Greffier 30 jours avant expiration. Rien de tout ça n'est encore fait.

Les 5 parcelles OFFRO (Accueil commerçant → Scripteur → Page « Offrir » → Greffier, + Atelier affiche) sont ajoutées à l'import « Importer notre AGORA » dans `public/ville/app.js`.
