# Vitrine privée d'une parcelle par le modèle sans IA — 11 décembre 2026

« Construire le site », puis « Confirmer et construire » : par défaut, la vitrine est assemblée par le **modèle AGORA, sans IA**.
Ce modèle est déterministe : il reprend seulement ce que le propriétaire a écrit (nom, brief, objectif, public, action,
projets reliés, script Scripteur accepté), sans aucun prix, avis, chiffre ni lien inventé. La page porte la mention
« modèle AGORA, sans IA ». Le mode « Avec mon IA » reste un choix séparé, jamais coché par défaut.

## Stockage

- Navigateur du propriétaire : `localStorage`, clé `agora-test:agora-sites:<compte>`, une vitrine par parcelle (identifiant stable `loc-…`).
- La parcelle garde seulement le lien et l'empreinte de la vitrine (`vitrine`), dans les données de la ville du compte.
- Disponible uniquement en environnement de test (aperçu Vercel ou `?env=test` en local). La production n'est pas touchée,
  et `site.html` en mode test ne lit jamais un site de production.
- Limite : la vitrine ne vit que dans le navigateur qui l'a construite. Elle n'est ni publiée, ni partagée, ni synchronisée.
  Un autre compte ou un autre appareil ne la voit pas.

## Recette (navigateur réel, `python3 tests/ville/e2e_vitrine_modele.py`) — 32/32 à 1440 et 390 px

Projet fictif « Atelier Minute ». La recette vérifie :
- Annuler : stockage identique, aucun appel ;
- Confirmer : une vitrine écrite, aucun appel d'IA ;
- la vitrine s'ouvre dans un nouvel onglet, sans script ;
- après rechargement, le lien est toujours là et la vitrine est identique (même empreinte) ;
- reconstruire donne la même page ;
- le mode IA reste à part ;
- un autre compte ne voit pas la vitrine ;
- aucune requête vers Supabase, Stripe ou une IA.

Liens relevés : `liens.json` (forme `<origine>/ville/site.html?env=test&local=loc-…`). Captures `1440-*` et `390-*`.
