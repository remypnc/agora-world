# Relais entre deux Wonqs — notes techniques

Documentation du code uniquement. Les briefs, les points de reprise réels et les échanges restent dans le dépôt **privé** de test et chez le propriétaire, jamais dans ce dépôt public.

## Objets versionnés
- **Point de reprise** `agora.relay-checkpoint` v1 (`public/ville/relais/relais-core.js`) : dépôt privé, branche et SHA exact, version et empreinte du brief (le texte n'est inclus que si le propriétaire l'approuve), contraintes, DA à garder, dernière étape vérifiée avec sa preuve, prochaine action, fichiers autorisés ou déjà touchés, tests `passed` / `failed` / `not_run`, profil (id, version, empreinte) et mode. L'approbation signe les champs partagés ; toute modification ultérieure est détectée. Sont refusés : historique brut, secrets, e-mails, commandes d'installation, chemins `..` ou `.env`.
- **Profils** `agora.wonq-profile` : `developpeur-web.v1.json` et `designer-ui.v1.json`. Ils contiennent le savoir-faire, des exemples fictifs autorisés, les règles, les outils ouverts explicitement (tout le reste est fermé) et les commandes de test autorisées. Une nouvelle version = un nouveau fichier `vN+1`.

## Mode Claude Code (premier mode)
1. Le propriétaire lance `scripts/relais-init.sh <login-ami>` sur sa machine, après `gh auth login --web`. Le script crée un dépôt **privé** de test, publie le point de reprise approuvé sur la branche `agora/relais` et invite l'ami nominativement (push, pas admin), après confirmation « OUI ».
2. L'ami accepte l'invitation, travaille dans **son** Claude Code depuis le SHA exact, ouvre une PR vers `main`, puis commente `/agora autorise tentative N` depuis son propre compte.
3. Le propriétaire vérifie avec `node scripts/relais.mjs verifier --pr <n> --tentative <N> --point <checkpoint.json>`, puis :
   - `accepter` : merge explicite, verrouillé sur la tête remise ;
   - `refuser` : PR fermée, principal inchangé (vérifié) ;
   - `nouvelle-version` : PR fermée, principal inchangé ; une nouvelle PR et une nouvelle autorisation `tentative N+1` sont exigées.

Aucun jeton n'est écrit sur disque. Aucun jeton ni aucune session Claude Pro/Max n'est importé.

## Base (`supabase/migrations/20261206200000_agora_relay.sql`, non appliquée)
Trois autorisations séparées : l'identité AGORA (`auth.users`), la liaison GitHub (`auth.identities`, écran officiel GitHub via `linkIdentity`) et l'accès à un dépôt (`agora_relay.grants` : proposé par le propriétaire, consenti par l'ami, invitation sur clic du propriétaire). Chaque tentative exige une nouvelle autorisation de l'ami. La remise est enregistrée par le serveur seulement si la PR vient du compte GitHub relié et part du SHA exact. Les décisions sont idempotentes. Le mode `agora-api` passe par un job `agora_gift` plafonné et ne crée **aucun** accès dépôt pour le donateur.

## Tests
```
node --test scripts/relais-test.mjs        # profils, point de reprise, tentatives, adaptateur, bout en bout git (2 identités)
runuser -u <non-root> -- bash supabase/tests/run-local.sh   # agora_gift + worker + agora_relay sur Postgres local
```
Le bout en bout s'exécute sur de vrais dépôts git locaux, avec deux identités et un faux GitHub local qui fusionne réellement. Le premier test sur GitHub.com reste à lancer avec `relais-init.sh`.

## Pas encore fait
- Boutons web Accepter / Refuser / Nouvelle version : la base est prête (`agora_relay_decide`). L'exécution côté serveur du merge et de l'invitation demande une GitHub App installée sur le dépôt de test. En attendant, ce sont les trois commandes ci-dessus.
- Mode Agora appliqué à une PR (worker qui produit un patch) : après le premier test réel en mode Claude Code.
