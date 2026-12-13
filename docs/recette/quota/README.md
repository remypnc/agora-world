# AG-QUOTA-01 : une parcelle offerte par compte (recette locale isolée)

Ce lot ne touche à rien d'autre que la recette locale : ni production, ni Supabase partagé, ni migration, ni
paiement, ni tarif. En production, `FREE = 3` et le trigger `agora_cities_guard` sont inchangés. Côté ville, la
nouvelle règle ne s'applique qu'en mode recette.

## Règle (serveur de recette, `server/recette/server.mjs`)

- **Ma boutique ne compte pas.** C'est l'emplacement de départ (id 1).
- **Une parcelle offerte par compte**, consommée durablement à la première parcelle réelle acceptée. La supprimer ne
  rend pas le droit, et c'est conservé au redémarrage (`données.json`).
- **Au-delà : un droit payé par parcelle**, lu sur le serveur seulement. Les crédits envoyés par le navigateur sont
  ignorés. En recette il n'y a pas de paiement, donc 0 droit payé.
- **Parcelles existantes préservées :** une parcelle déjà connue (même id, même empreinte `cid`) n'est jamais
  recomptée, et la renommer ou la déplacer reste possible.
- **Concurrence :** le contrôle et la consommation se font dans la même étape synchrone. Une seule confirmation peut
  utiliser le droit ; les autres reçoivent 402 `code: quota`.
- **`GET /quota`** renvoie `{ offertes, offerteUtilisee, droitsPayes, restantes }`.

## Ville (`public/ville/app.js`, mode recette seulement)

- Le quota vient du serveur. Tant qu'il n'est pas connu, la ville affiche « Vérification… » (jamais « déjà
  utilisée »), et ce qui est saisi dans le formulaire est conservé.
- Le formulaire affiche « Parcelle offerte » avec « Construire (offerte) », ou « Droit payé requis » avec
  « Parcelle offerte déjà utilisée » (bouton désactivé, message). Aucun lien de paiement.
- Si le serveur refuse, la ville reprend la version enregistrée, sans garder la parcelle refusée ni écraser une
  autre, et le dit.
- Une parcelle refusée n'est plus annoncée comme « ouverte ».

## Scénarios rejouables

| Commande | Scénario | Résultat |
|---|---|---|
| `npm test` (`tests/server/recette.test.js`) | Ma boutique non comptée, 1re acceptée, 2e en 402 ; comptes isolés ; suppression qui ne rend pas le droit ; crédits du navigateur ignorés ; redémarrage ; 3 confirmations simultanées → une seule acceptée | 50/50 |
| `npm run test:quota` (Chrome 390 px) | A : compte neuf, quota retenu sur le réseau puis reçu, 1re création offerte, 2e refusée (interface et écriture forcée en 402), rechargement. B : droit propre, deux onglets confirment en même temps → une seule parcelle, l'onglet refusé l'annonce et reprend la ville enregistrée, rechargement | 22/22 |

Sur le code d'avant (8771194), `test:quota` échoue dès le contrôle du quota : la route n'existe pas, et la règle
« 3 gratuites » compte Ma boutique.

Captures : `390-1-parcelle-offerte.webp` et `390-2-seconde-refusee.webp` (bouton de compte masqué).

## Étape suivante, non lancée : elle demande migration et décision de facturation

- Remplacer en production `FREE = 3` par la règle d'un compte offert, et modifier le trigger `agora_cities_guard`
  (3 + crédits aujourd'hui). Il faudra :
  - un droit offert durable par compte (colonne ou table dédiée, jamais remise à zéro à la suppression) ;
  - une empreinte de création par parcelle ;
  - un contrôle atomique dans la transaction du trigger.
- Décider ce qui arrive aux comptes de production qui ont déjà 2 ou 3 parcelles gratuites (les garder, comme le fait
  la recette).
- Brancher le « droit payé » sur la facturation existante, sans changer de tarif tant que Rémy ne l'a pas décidé.
