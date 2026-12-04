# AGORA — Parcelles (produit phare)

Une ville isométrique en argile noir et blanc où chaque parcelle est un projet confié à un atelier IA, et où les projets travaillent ensemble.

## Fonctionnement
- La ville démarre sur une île de 4 cases : la boutique (parcelle 1) et ses habitants.
- Au survol d'une case libre, une parcelle fantôme flotte avec un bouton « + » : on crée un nouveau projet dessus.
- Les 3 premières parcelles sont offertes, puis chacune coûte 1 $ de plus que la précédente (4e = 1 $, 5e = 2 $…).
- L'île s'agrandit autour de chaque parcelle achetée ; les habitants tracent eux-mêmes les routes.
- Chaque bâtiment est différent (boutique, dôme, studio, atelier, tour, kiosque) ; un chantier précède chaque ouverture.
- Les habitants vivent chacun à leur rythme : ils se promènent, se rejoignent et discutent.
- Barre latérale refermable : nom, brief (le prompt), lien avec une autre parcelle, installer un habitant, déplacer.

## Paiement (Stripe, compte Okeysho, mode live)
- Produit `prod_VkP14795jliBZS` « Parcelle AGORA », prix unitaire 1 USD (`price_1UiuDY03iC0hCImDijWDTicF`).
- Pour la parcelle de rang k (k ≥ 4) : quantité = k − 3, via une session Checkout créée côté serveur.
- Lien de test manuel (quantité modifiable) : https://buy.stripe.com/bJe00b1LveuN5dsd5x9fW01

## Contenu du dossier
- `maquettes/` : sources des maquettes (format Claude Design `.dc.html`) — page d'accueil desktop, mobile, ville.
- `rendus/` : rendus clay (posters du hero, tuiles, bâtiments, habitants) et scripts Python de rendu (`clay.py`, `sprites.py`, `hero.py`).

## Reste à faire (version 1)
1. Port de la ville en page web autonome (`/parcelles/`), branchée sur Stripe Checkout.
2. Comptes et sauvegarde des villes (Supabase).
3. Vidéo clay du hero (à partir des posters) pour remplacer l'image fixe.
4. Logo définitif AGORA (fichiers de ChatGPT) à la place de l'emblème provisoire.
