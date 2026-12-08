# Boutique → Wonq Scripteur → rendu accepté ou refusé (V1) — recette du 7 décembre 2026

Branche : `claude/boutique-scripteur-v1`, partie du `main` 92fbe37, avec la ville privée (`claude/ville-privee-studio-roblox`)
et la fiche Scripteur de `claude/amis-don`. Rien n'est fusionné, déployé, publié ni migré, et aucun achat n'a été fait.
Le relais Amis n'est pas utilisé.

## La boucle

1. Dans sa ville privée, le propriétaire crée une boutique (nom + brief). Brief de recette : `tests/ville/fixtures/okeysho-brief.json`, **fictif**.
2. Dans le panneau de la boutique, section **Scripteur** : il écrit la demande (« Script d'un Reel vertical de 30 s… ») et clique sur « Confier au Scripteur ».
   Seuls le nom de la boutique, son brief et la demande partent. Un e-mail ou une clé dans le brief bloque la commande.
3. La commande est conservée dans la ville du compte, avec son état :
   - **En attente d'une IA** : aucun accès IA autorisé n'est branché. La raison est affichée, et rien n'est inventé.
   - **Rendu à relire** : le texte est affiché avec **sa source** (« Claude Code du propriétaire » ou « Fixture de test — pas une réponse d'IA ») et le contrôle des 5 sections de la fiche.
   - **Accepté** ou **Refusé** : la décision est explicite, prise par le propriétaire seul, avec un motif de refus facultatif. Elle est datée et ne change plus.
     Après un refus, on peut passer une nouvelle commande. Les commandes précédentes sont conservées.
4. Stockage : la commande vit dans les données de la ville du compte (`agora_cities.data` en production, protégée par la RLS existante),
   donc **aucune migration**. En test, chaque compte a son propre stockage, et la recette vérifie qu'un autre compte du même navigateur ne voit rien.

## Ce qui est vérifié

| Étape | État |
|---|---|
| Créer une boutique depuis le brief | vérifiée (test) |
| Commande à un seul Wonq Scripteur, brief filtré | vérifiée (test) |
| Sans IA autorisée : commande bloquée, raison exacte, aucun rendu inventé | vérifiée (test) |
| Rendu conservé et visible du propriétaire après rechargement | vérifiée (test) |
| Accepter / refuser explicitement, décision définitive et conservée | vérifiée (test) |
| Comptes et stockage isolés | vérifiée (test) |
| Aucune requête vers Supabase, Stripe ou un fournisseur d'IA | vérifiée (test) |
| Script local : export → Claude Code → import, avec un rendu lié à SA commande | **plomberie vérifiée avec un faux binaire** dont la sortie se déclare « SORTIE DE TEST » |
| **Vrai rendu d'IA du brief Okeysho** | **obtenu le 8 déc. par passation manuelle dans Claude** (abonnement, sans API) : voir `essai-reel/` |

Tests : `npm test` (23 tests Node, dont 10 pour le Scripteur) et `npm run test:scripteur` (34 vérifications navigateur à 1440 et 390 px).
Captures : `1440-*` et `390-*` dans ce dossier (commande bloquée, rendu à relire, accepté). Le rendu affiché sur les captures
est la fixture de test, marquée comme telle.

## Blocage exact du premier vrai essai

Aucun accès IA officiellement autorisé, déjà disponible et sans facturation en plus n'existe dans cet environnement de travail :
aucune clé de fournisseur n'y est confiée pour AGORA, et je n'utilise pas les identifiants de ma propre session pour faire tourner le produit.
En production, l'Edge Function `agora-agent` n'accepte pas encore de commande Scripteur, et elle n'est pas dans le dépôt :
je ne l'ai pas modifiée.

Chemin prévu pour le premier vrai rendu, sans facturation en plus (abonnement Claude du propriétaire) :
1. Dans la ville, sur la boutique : « Télécharger la commande » (`commande-cmd-….json`).
2. Sur la machine de Rémy, avec Claude Code connecté **par son abonnement** et **sans** `ANTHROPIC_API_KEY` dans l'environnement
   (le script refuse sinon, car Claude Code facturerait l'API) :
   ```
   node scripts/scripteur.mjs commande-cmd-….json --apercu        # relire ce qui part, rien n'est envoyé
   node scripts/scripteur.mjs commande-cmd-….json --claude-code   # écrit rendu-cmd-….json
   ```
   Claude Code tourne dans un dossier temporaire vide, sans accès aux fichiers du projet.
3. Dans la ville : « Importer le rendu », puis Accepter ou Refuser.

Non vérifié :
- les options exactes de `claude -p --output-format json` sur sa version de Claude Code ;
- le comportement en production (Supabase réel), que je n'ai pas testé.

## Aucun déploiement

`vercel.json` (racine et `souche/`) désactive les déploiements Vercel pour cette seule branche.

## Essai réel du 8 décembre — passation manuelle dans Claude

Voie testée : l'abonnement Claude existant, sans API payante ni fixture.
1. Sur la boutique, en attente : « Copier la commande pour Claude » ou « Télécharger (JSON) ». Le JSON contient `pourClaude`
   (le texte complet à coller) et `reponseAttendue` (la forme JSON acceptée en retour).
2. La réponse rédigée dans Claude est collée dans « Réponse de Claude », en texte Markdown ou dans le JSON `agora.scripteur-rendu`.
3. Le rendu est enregistré avec la source `claude-ai-manuel`, le canal « Passation manuelle » et le compte qui le déclare.
   Une note dit qu'AGORA ne peut pas vérifier d'où vient un texte collé. Ce canal est distinct de « Connexion automatisée »
   (Claude Code via `scripts/scripteur.mjs`) et de « Test » (fixture).

Résultat (`essai-reel/`, rejouable avec `python3 tests/ville/essai_reel_claude.py commande` puis `import`) :
la réponse est importée sur la boutique Okeysho, les 5 sections sont reconnues, la réponse est acceptée,
puis l'état est relu après rechargement (`etat-apres-rechargement.json` : accepté, `claude-ai-manuel`, déclaré par le propriétaire).
Le texte a été rédigé par Claude dans la conversation de Rémy ; `PROVENANCE.md` donne le détail, et la correction d'apostrophe
trouvée au passage.

Ce qui reste manuel : copier la commande dans Claude et coller la réponse dans la ville. Aucune connexion automatique n'existe entre
la ville et Claude.ai. La voie automatisée sur abonnement reste `scripts/scripteur.mjs --claude-code`, non exécutée ici
(elle demande Claude Code sur la machine de Rémy).
