# Parcours privé de bout en bout, deux comptes de recette séparés

## Choix du mode d'authentification

**Supabase Auth local n'est pas disponible immédiatement ici.** La documentation officielle
(supabase.com/docs/guides/local-development) demande la CLI Supabase et un gestionnaire de conteneurs compatible
Docker. Même son mode sans Docker (expérimental) passe par la CLI. Or, dans cet environnement :
- pas de démon Docker (`/var/run/docker.sock` absent) ;
- pas de CLI Supabase ;
- installations de paquets bloquées (npm ENOTFOUND).

**Aucun projet Supabase n'est utilisé** : ni okeysho (production), ni la recette AdsCube, ni un projet d'une autre
marque.

**Retenu : connexion réelle par code au serveur de recette local** (`server/recette/server.mjs`). Il écoute sur
127.0.0.1 seulement. Il refuse un dossier de données situé dans le dépôt, et refuse une origine qui n'est pas locale.

| Élément | Détail | Dépendance (doc officielle Node.js, `node:crypto`, stable) |
|---|---|---|
| Comptes | Deux comptes (`proprietaire` = A, `second` = B), adresses aléatoires `@agora.test`, créés au premier démarrage dans `<dossier>/comptes.json`, hors du dépôt | `crypto.randomBytes` |
| Code | 6 chiffres, déposé dans `<dossier>/boite/<compte>.code` (fichier 0600), jamais renvoyé par l'API, jamais affiché ni journalisé | `crypto.randomInt` : entier dans [min, max), sans biais de modulo |
| Vérification | Côté serveur. Seule l'empreinte SHA-256 du code est gardée. Comparaison à temps constant. Usage unique, 10 min, 5 essais au plus. Une adresse inconnue reçoit la même réponse (202), sans code | `crypto.timingSafeEqual` : tailles égales exigées |
| Session | Jeton aléatoire de 32 octets ; le serveur ne garde que son empreinte ; expire après 12 h ; révoqué à la déconnexion | `crypto.randomBytes` |
| Droits | Ville et vitrines lues et écrites seulement par leur propriétaire. Pour un autre compte, une vitrine répond 404 : même réponse qu'une vitrine inexistante | — |

L'ancien raccourci « adresse seule » (`/sessions`, dans `server/vitrine-store`) est **supprimé**.

En mode recette (`?recette=http://127.0.0.1:PORT`, environnement de test seulement), la ville :
- n'affiche plus le code à l'écran ;
- masque le bouton Google ;
- envoie la ville et la vitrine au serveur avec le jeton de la session.

Sans ce paramètre, le mode local habituel est inchangé.

## Ce qui est réellement testé

`npm run test:parcours-recette` : Chrome local, trois profils de navigateur neufs. Résultat : 44/44.

Chaque connexion passe par le vrai formulaire de la ville :
1. saisie de l'adresse ;
2. le serveur dépose un code dans sa boîte ;
3. le test lit ce code dans la boîte, comme on lirait un e-mail ;
4. le serveur vérifie le code.

Le code n'apparaît jamais à l'écran (c'est vérifié). Le bouton de compte et les champs de connexion sont masqués
sur les captures.

1. **A, profil 1 (1440)** :
   - crée la boutique « Atelier A (recette) » ;
   - lui affecte le Wonq Plume via « Ajouter un Wonq » ;
   - construit la vitrine du modèle sans IA (mode par défaut).

   La ville, l'affectation et la vitrine sont bien enregistrées sur le serveur, au nom de A.
   **Reprise :** A modifie ensuite une phrase du brief, puis reconstruit (le modèle sans IA reste le mode par défaut).
   - La même vitrine est réécrite : même lien serveur, même lien local, et aucun doublon sur le serveur.
   - Le nouveau contenu s'affiche, aussi après rechargement, et l'ancienne phrase a disparu.
   - Le serveur sert la vitrine en `no-store`, donc sans cache.
   - L'interface n'a pas changé : le parcours fonctionnait déjà, seul ce scénario manquait.
   **Scripteur :** A passe deux commandes, puis la ville est fermée.
   - Dans sa boutique : le rendu de test local `tests/fixtures/scripteur-recette.json`, étiqueté « Résultat importé pour
     la recette ». Il passe par le canal test existant et s'affiche « Fixture de test — pas une réponse d'IA ».
     L'import de fichier ou de texte collé n'accepte que des sources d'IA : il n'a pas été utilisé, pour ne pas
     présenter un texte de test comme une réponse d'IA.
   - Dans « Ma boutique » : une commande laissée en attente.
2. **A, profil 2 (390, navigateur neuf)** :
   - non connecté, il ne voit rien de A ;
   - une fois connecté, il retrouve la boutique, Plume et le lien de la vitrine, aussi après rechargement ;
   - il retrouve à l'identique le brief, le Wonq assigné et le rendu de test (état, demande, texte, étiquette) ;
   - rien n'est rejoué : pas de fixture dans ce navigateur, rien d'envoyé ;
   - il accepte le rendu sauvegardé : même commande, même rendu, aucun doublon, et c'est conservé après rechargement ;
   - la commande en attente est retrouvée telle quelle ;
   - la vitrine s'ouvre dans sa version reprise (nouvelle phrase, ancienne absente), aussi après rechargement.
3. **B, profil 3 (1440)** :
   - sa ville ne contient ni la boutique ni les commandes Scripteur de A ;
   - il affecte Encre à sa propre boutique et construit sa vitrine, enregistrée à son nom ;
   - le lien de la vitrine de A affiche « Vitrine introuvable », au caractère près le même écran qu'un lien inexistant.
4. **Rien de sensible ne sort** :
   - aucune requête vers Supabase, Stripe, OAuth ou une IA (0 appel IA noté) ;
   - la sortie du serveur ne contient ni adresse ni identifiant ;
   - aucune adresse de recette dans le dépôt ni dans les preuves.

**Tests unitaires** (`npm test`, `tests/server/recette.test.js`) :
- comptes hors du dépôt ;
- plus d'adresse seule ;
- code à usage unique, boîte en 0600, adresse inconnue ;
- blocage après 5 essais ;
- expiration du code (10 min) et de la session (12 h), révocation à la déconnexion ;
- 403 si l'on écrit la ville d'un autre compte, 404 pour une vitrine d'autrui ;
- persistance au redémarrage du serveur.

## Ce qui n'est pas couvert

- **Supabase Auth réel**, et donc les règles RLS de production : rien n'a été testé contre Supabase.
- **L'envoi d'un vrai e-mail** : le code est déposé dans un fichier local.
- **La production et les aperçus Vercel** : le mode recette n'existe qu'avec un serveur sur 127.0.0.1.
- **Les villes partagées** (« Amis », « Publique ») et les prêts de Wonqs en mode recette : le serveur ne sert que des
  villes privées.
- **Le jeton de session** est gardé dans le stockage local du navigateur de recette, et les sessions sont perdues au
  redémarrage du serveur (une nouvelle connexion est demandée).
- **Pas de limite de fréquence** des demandes de code au-delà de « un nouveau code remplace le précédent ».
- **Chrome lui-même** tente de joindre `accounts.google.com` en arrière-plan. Ce n'est pas une requête de la page,
  et le proxy de l'environnement la refuse.

## Lancer à la main

```
node server/recette/server.mjs --origin http://127.0.0.1:8765 --port 8790 --dir /tmp/agora-recette
# ville : http://127.0.0.1:8765/ville/app.html?env=test&recette=http://127.0.0.1:8790
# adresses : /tmp/agora-recette/comptes.json · codes : /tmp/agora-recette/boite/<proprietaire|second>.code
```
