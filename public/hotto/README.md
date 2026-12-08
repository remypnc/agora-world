# HOTTO

Le guide-cadeaux de Noël clé en main pour les boutiques indépendantes. Idée du jour du 7 décembre 2026 (Notion, page PARCELLES, section « Idées du jour »).

- `index.html` : page de vente (49 € le kit Noël, option Soldes 19 €). La commande part par e-mail à contact@okeysho.com : aucun lien de paiement n'est créé.
- `exemple/` : exemple complet pour une boutique **fictive**, Comptoir Plume.
  - `index.html` : le guide-cadeaux en ligne (filtres par budget et par profil, réservation par SMS ; en démo, aucun SMS ne part).
  - `affiche.html` : l'affiche A4 de vitrine, avec le QR code (`qr.svg`) qui pointe vers `https://agora-world-live.vercel.app/hotto/exemple/`.
  - `kit/` : ce que reçoit le commerçant, soit 6 visuels Instagram 1080 × 1350 avec légendes, 3 scripts de Reels et l'affiche en PDF.
  - `produits.js` et `kit/contenu.js` : les données. Pour une vraie boutique, on remplace ces deux fichiers et on renseigne `sms` dans `HOTTO_BOUTIQUE`.
  - `kit/gabarit.html?v=1…6` : le gabarit qui sert à produire les PNG du kit (capture Playwright).

## Dans la ville AGORA

Cinq parcelles reliées, ajoutées à l'import « Importer notre AGORA » (`public/ville/app.js`, liste `EXTRA`) :

Boutique → Scripteur → Agence web → Atelier affiche, et Scripteur → Studio vidéo.

L'import ne s'applique qu'à une ville reconstruite depuis le bouton d'import. Une ville déjà créée ne change pas.
