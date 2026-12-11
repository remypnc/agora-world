# Essai réel unique avec Gemini (Google Cloud, crédits existants)

**État : voie préparée et testée avec un faux fetch. Aucun appel réel n'a été fait.** Aucun rendu Gemini n'existe.
Il n'y a donc aucune preuve réelle à présenter.

## Pourquoi une voie séparée

L'aperçu privé impose le mode test : `agora-build` y est seulement noté, jamais appelé. C'est voulu, et ça ne change pas.
L'essai réel passe donc par `scripts/essai-gemini-unique.mjs`, qui tourne sur la machine de Rémy, hors de l'aperçu et de la production.
Il lit une commande exportée de la boutique, fait **un seul** appel Gemini et écrit un fichier de rendu à importer à la main
(source `api-google-essai`, canal « Connexion automatisée »). Il ne touche ni Supabase, ni Vercel, ni la ville.

Garde-fous (tests `tests/ville/gemini.test.js`) :
- un verrou est écrit avant l'appel, donc un second essai est refusé, même après un échec ;
- le modèle doit être donné explicitement (`GEMINI_MODEL`), et la sortie est plafonnée à 1200 jetons ;
- la clé n'est ni affichée ni écrite ;
- en cas d'erreur, aucun rendu n'est écrit, et le statut Google est rendu tel quel avec une piste.

## Le 403 de la console

Je ne l'ai pas vu, et je n'ai aucun accès au projet Google Cloud : ce qui suit sont des pistes, pas un diagnostic.
- l'API « Generative Language » n'est pas activée sur le projet de la clé ;
- la clé est limitée à d'autres API ou à des sites précis ;
- la clé appartient à un autre projet que celui qui porte les crédits ;
- il manque un rôle IAM au compte qui ouvre la console ;
- la localisation : depuis certains pays, Google refuse l'API Gemini (réponse « User location is not supported »).

## Pour le faire (Rémy, une fois)

1. Dans la boutique (aperçu ou local), faire « Télécharger (JSON) » pour obtenir `commande-cmd-….json`.
2. `node scripts/essai-gemini-unique.mjs commande-cmd-….json --apercu` : relire ce qui partira. Rien n'est envoyé.
3. `GEMINI_API_KEY=… GEMINI_MODEL=… node scripts/essai-gemini-unique.mjs commande-cmd-….json --un-seul-appel`
4. Dans la boutique, « Importer un fichier » (`rendu-gemini-cmd-….json`), puis Accepter ou Refuser.

Non vérifié d'ici : mon environnement de travail bloque `generativelanguage.googleapis.com`, et aucune clé ne m'est confiée.
