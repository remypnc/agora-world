> **Remplacé (12 déc.)** par `docs/recette/parcours-recette/` : le serveur `server/vitrine-store` et son raccourci
> « adresse seule » (`/sessions`) ont été supprimés au profit de `server/recette` (connexion réelle par code).
> Ce qui suit décrit l'état au commit 71fcb68.

# Vitrine du modèle : conservation sur un second navigateur, contrôle propriétaire

**Ce lot est entièrement local.** Aucune instance de recette authentifiée et isolée n'existe :
le seul Supabase est celui de production (« okeysho »), et `supabase/` ne contient que `functions/agora-build`.
Donc aucun service réel n'est utilisé, conformément à la consigne. Le contrat de persistance est livré et testé
avec un **vrai serveur éphémère local** (`server/vitrine-store/server.mjs`) et deux comptes de test.

## Ce qui est garanti, et par quoi

| Point | Où c'est contrôlé |
|---|---|
| Même propriétaire, autre navigateur : vitrine retrouvée | serveur (jeton → compte, vitrine liée au compte) |
| Autre compte : refusé (404, sans révéler que la vitrine existe) | serveur |
| Après rechargement et après redémarrage du serveur | fichier JSON du serveur (écriture atomique) |
| Annuler n'écrit rien | test : 0 vitrine sur le serveur |
| Pas de script dans une vitrine, empreinte vérifiée | serveur + iframe `sandbox=""` |

**Le localStorage n'est pas une sécurité côté serveur.** Le mode local (par défaut) garde la vitrine dans le
navigateur. Il ne protège rien face à quelqu'un qui a accès à ce navigateur, et il ne transporte rien vers un autre
navigateur (vérifié : le navigateur 2 n'a aucune vitrine dans son stockage local).
**L'authentification du serveur de recette n'est pas celle de production** : n'importe quelle adresse `@agora.test`
obtient un jeton, sans mot de passe. Elle sert seulement à tester le contrôle propriétaire.

## Activation (recette seulement)

Le mode local reste celui par défaut. Le serveur n'est utilisé que si la ville est ouverte en environnement de test avec
`?vitrineStore=http://127.0.0.1:PORT` (adresse locale vérifiée). Le serveur n'écoute que sur 127.0.0.1, accepte une seule
origine locale, et refuse de démarrer avec une origine en ligne.

```
node server/vitrine-store/server.mjs --origin http://127.0.0.1:8765 --port 8799
# puis : http://127.0.0.1:8765/ville/app.html?env=test&vitrineStore=http://127.0.0.1:8799
```

## Tests

- `npm test` : contrat du serveur (4 tests : comptes de test seulement, origine, propriétaire, refus, redémarrage).
- `npm run test:vitrine-serveur` : deux navigateurs Chrome distincts (profils neufs), compte A puis compte B. 9/9.

## Captures (réelles, 1440 px)

1. `1-navigateur1-construite.webp` : navigateur 1, compte A, vitrine construite et copiée sur le serveur local.
2. `2-navigateur2-meme-compte.webp` : navigateur 2, même compte, vitrine servie par le serveur local.
3. `3-autre-compte-refuse.webp` : autre compte, « Vitrine introuvable pour ce compte ».

Lien de preuve dans `preuve.json`. Il ne s'ouvre que pendant que le serveur local tourne.

## Pour passer à un vrai service plus tard (non fait ici)

Il faudrait une instance de recette authentifiée et isolée autorisée par Rémy (par exemple une branche Supabase).
On y mettrait la même règle : lecture et écriture seulement si `owner = auth.uid()`, via RLS. Rien n'a été créé.
