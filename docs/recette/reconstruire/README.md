# Fiche boutique : « Construire le site » / « Reconstruire le site »

**Écart corrigé.** Le libellé « Reconstruire le site » n'apparaissait que pour un site IA (`sel.url`), jamais pour
une vitrine du modèle sans IA (`sel.vitrine`, enregistrée avec la ville).

Le bouton et la phrase de confirmation s'appuient maintenant sur `hasSite(sel)` : « Construire le site » avant la
première vitrine, « Reconstruire le site » dès qu'une vitrine existe pour cette boutique, aussi après rechargement.

Ni l'action (`buildSite`) ni le mécanisme ne changent, et le bouton de création de parcelle est inchangé.

`npm run test:reconstruire` lance un Chrome local à 390 px, puis vérifie l'affichage à 320 px. Il couvre les deux
libellés, le rechargement, Annuler sans écriture dans les deux états, le lien de vitrine inchangé après
reconstruction, et le texte sur une ligne sans élargir la fiche à 320 px. Résultat : 12/12.

Sur le code d'avant, le même test donne 7/12.

Captures : `390-1-construire.webp` et `390-2-reconstruire.webp` (bouton de compte masqué).
