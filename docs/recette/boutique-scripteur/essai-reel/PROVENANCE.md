# Provenance de l'essai réel du 8 décembre 2026

- `commande.json` et `commande-pour-claude.txt` : exportés de la boutique « Okeysho · Atelier Reels » (brief fictif),
  dans l'environnement de test d'AGORA, compte fictif `okeysho-essai@agora.test`. Ce n'est pas une session réelle.
- `reponse-claude.md` : rédigé par Claude (Claude Opus 5.5) dans la conversation claude.ai de Rémy, à partir du texte exact
  de `commande-pour-claude.txt`. L'abonnement Claude existant a été utilisé, sans API payante ni clé.
  Le texte est enregistré tel quel, sans retouche après rédaction.
- La passation est **manuelle** : le texte a été collé dans le champ « Réponse de Claude » de la boutique, par un navigateur
  automatisé qui pilotait l'environnement de test. Aucune connexion automatique entre AGORA et Claude n'existe.
  Dans la ville, ce rendu porte la source `claude-ai-manuel` et la mention « Passation manuelle ».
- Limite : AGORA ne peut pas prouver d'où vient un texte collé. La provenance est une déclaration du propriétaire,
  et elle est affichée comme telle.
- Ce n'est pas une fixture : aucun texte prérédigé de test n'a été utilisé.

## Rejeu après correction

Le premier import a montré un vrai défaut : le contrôle ne reconnaissait pas la section « Texte à l'écran » écrite avec une apostrophe
droite. Le contrôle accepte maintenant les deux apostrophes. La réponse n'a pas été modifiée.
Le parcours a ensuite été rejoué avec une nouvelle commande (`commande.json`, `cmd-9ced9efc`), dont le texte est identique
à la commande initiale (`commande-initiale-*`, `cmd-84e676d2`) à l'exception de la dernière ligne, qui porte l'identifiant.
L'empreinte du brief est la même (`f670507a`). C'est la même réponse qui a été collée.
