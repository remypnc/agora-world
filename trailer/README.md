# AGORA — « Imagine si tes projets prenaient vie » (essai de bande-annonce verticale)

Essai, non publié. 1080×1920, 24 images/s, 19,0 s, sans son. Ville fictive, images de synthèse en argile.

- `index.html` : composition au format HyperFrames (racine `data-composition-id="imagine"`, plans `data-start` / `data-duration` / `data-track-index`, timeline GSAP en pause dans `window.__timelines.imagine`). Ouverte dans un navigateur, elle tourne en boucle.
- `render.py` : rendu local image par image (Playwright + ffmpeg), aucun service en ligne. `python3 render.py` → `out/agora-imagine-essai.mp4`.
- `render/parts.py` : rendus clay haute définition (boutique en pièces, Wonqs en gros plan, feuille, bobine, bâtiments) avec le moteur de `parcelles/rendus/clay.py`.
- `assets/` : rendus produits par `render/parts.py`, plus `walk-front*.webp` repris de `public/ville/assets/`.

Non utilisés : Higgsfield (aucune connexion disponible dans cette session), le service HyperFrames hébergé (pas de projet créé, aucun crédit consommé). La composition n'a pas été validée par le CLI HyperFrames, qui n'est pas installable ici : à passer dans `npx hyperframes lint` avant tout rendu officiel.

## Découpage

| Temps | Plan | Ce qu'on voit |
|---|---|---|
| 0,0–1,8 | Accroche, très serré | La boutique s'assemble en argile : socle qui claque, murs qui poussent, toit qui tombe, auvent, enseigne, la lumière de l'enseigne s'allume. |
| 1,8–5,9 | Large | Recul rapide, les cases de l'île claquent une à une, puis six parcelles tombent en rythme (atelier, studio, kiosque, tour, dôme, chantier). Poussière, onde de choc, secousse. |
| 6,0–9,6 | Serré | Le scripteur (Wonq, chemise jaune pastel) ; la feuille d'argile se grave de trois lignes, étincelles. Il la lance. |
| 9,6–13,2 | Serré, deux Wonqs | Relais : la feuille traverse le plan, Monta (chemise bleu pastel) l'attrape, elle devient une bobine ; quatre vignettes de la ville sortent de la bobine. |
| 13,2–16,4 | Large | La ville vit : des chemins s'allument entre les parcelles, trois Wonqs marchent, le chantier s'ouvre en boutique. |
| 16,4–19,0 | Carton | « Imagine si tes projets prenaient vie. » + « Ville fictive · images de synthèse en argile ». Le logo de Dotty se pose ici. |

## Pour Dotty : voix et logo

- Repères de voix (suggestion, à réécrire librement) : 0,3 s accroche ; 2,2 s pendant les parcelles ; 6,4 s sur le scripteur ; 10,4 s à l'attrape de Monta ; 16,6 s la phrase finale. Laisser 0,4 s de silence avant chaque impact fort (0,28 / 0,82 / 1,32 / 3,55 / 3,92 / 4,25 / 4,56 / 4,86 / 5,15 / 10,38 / 15,35 s).
- Zone de sécurité Reels : rien d'important sous 1 450 px ni au-dessus de 220 px. Le carton final laisse la zone 1 300–1 440 px libre pour le logo.
- Grain : le même que le site (`feTurbulence`, `baseFrequency .85`, 2 octaves, opacité 0,12, `overlay`), décalé à chaque image. Ne pas en rajouter.

## Ce que le film ne prétend pas

- Le scripteur et Monta sont présentés comme une idée (« Imagine si… »). Le film ne dit pas que le clip a été écrit ou monté par AGORA : la ville ne monte pas de vidéo aujourd'hui.
- Pas de saisie d'écran, de formulaire, de prix, de revenu, de paiement ni de promesse d'accès automatique.
