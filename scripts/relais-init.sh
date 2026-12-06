#!/usr/bin/env bash
# AGORA · relais — L'UNIQUE étape humaine du premier test réel, lancée par le propriétaire sur SA machine.
#   gh auth login --web            # connexion sur l'écran officiel de GitHub, si ce n'est pas déjà fait
#   bash scripts/relais-init.sh <login-github-de-l-ami> [nom-du-depot]
# Ce que le script fait, après avoir tout affiché et reçu « OUI » :
#   1. crée un dépôt PRIVÉ <vous>/<nom> (défaut agora-relais-test) avec une boutique fictive et ses tests ;
#   2. crée le point de reprise approuvé sur le SHA exact de main, publié sur la branche agora/relais ;
#   3. invite nominativement l'ami avec le droit push (pas admin).
# Il ne crée aucun compte, ne dépense rien, ne touche à aucun autre dépôt et n'écrit aucun jeton sur disque.
set -euo pipefail
friend="${1:?Usage : relais-init.sh <login-github-ami> [nom-du-depot]}"
name="${2:-agora-relais-test}"
here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
command -v gh >/dev/null || { echo "GitHub CLI (gh) requis : https://cli.github.com" >&2; exit 69; }
command -v node >/dev/null || { echo "Node 20+ requis." >&2; exit 69; }
gh auth status >/dev/null 2>&1 || { echo "Connectez-vous d'abord sur l'écran officiel : gh auth login --web" >&2; exit 77; }
owner="$(gh api user --jq .login)"
[[ "${friend,,}" != "${owner,,}" ]] || { echo "L'ami doit avoir un autre compte GitHub que le vôtre." >&2; exit 64; }
gh api "users/$friend" --jq .login >/dev/null 2>&1 || { echo "Compte GitHub introuvable : $friend" >&2; exit 64; }
if gh api "repos/$owner/$name" >/dev/null 2>&1; then echo "Le dépôt $owner/$name existe déjà : rien n'est fait." >&2; exit 73; fi

cat <<EOF

  Propriétaire (vous)   : $owner
  Ami invité            : $friend  (droit : push, pas admin)
  Dépôt créé            : $owner/$name  (PRIVÉ, boutique fictive, aucune donnée réelle)
  Point de reprise      : branche agora/relais (SHA exact de main, brief v1, DA, tests)
  Coût                  : aucun

EOF
read -r -p "Tapez OUI pour créer le dépôt privé et inviter $friend : " ok
[[ "$ok" == "OUI" ]] || { echo "Annulé. Rien n'a été créé."; exit 0; }

work="$(mktemp -d)"; trap 'rm -rf -- "$work"' EXIT
mkdir "$work/repo"
cp -R "$here/relais/seed/." "$work/repo/"; rm -f "$work/repo/brouillon.json"
printf 'node_modules/\n.env*\n' > "$work/repo/.gitignore"
cd "$work/repo"
git init -q -b main
git -c user.name="$owner" -c user.email="$owner@users.noreply.github.com" add -A
git -c user.name="$owner" -c user.email="$owner@users.noreply.github.com" commit -q -m "Boutique de test AGORA (données fictives)"
gh repo create "$owner/$name" --private --source . --remote origin --push >/dev/null
[[ "$(gh api "repos/$owner/$name" --jq .private)" == "true" ]] || { echo "ALERTE : le dépôt n'est pas privé. Arrêt avant toute invitation." >&2; exit 70; }

sed "s#OWNER/agora-relais-test#$owner/$name#" "$here/relais/seed/brouillon.json" > "$work/brouillon.json"
node "$here/scripts/relais.mjs" point --repo "$work/repo" --brouillon "$work/brouillon.json" --partager constraints,design,files --proprietaire "$owner"
mkdir -p "$HOME/.agora-relais/$owner-$name"; cp .agora/checkpoint.json "$HOME/.agora-relais/$owner-$name/checkpoint.json"
git switch -q -c agora/relais
git add .agora/checkpoint.json RELAIS.md
git -c user.name="$owner" -c user.email="$owner@users.noreply.github.com" commit -q -m "Point de reprise AGORA (approuvé par le propriétaire)"
git push -q origin agora/relais

gh api -X PUT "repos/$owner/$name/collaborators/$friend" -f permission=push >/dev/null
sha="$(git rev-parse main)"
cat <<EOF

Fait.
  Dépôt privé     : https://github.com/$owner/$name
  SHA de reprise  : $sha
  Invitation      : $friend doit l'accepter sur https://github.com/$owner/$name/invitations
  Point de reprise: https://github.com/$owner/$name/blob/agora/relais/RELAIS.md (copie locale : ~/.agora-relais/$owner-$name/)

Ensuite (le test lui-même) :
  - $friend : accepte l'invitation, ouvre son propre Claude Code, part de $sha, ouvre une PR vers main,
              puis commente sur la PR : /agora autorise tentative 1
  - vous    : cd ~/.agora-relais/$owner-$name && GH_TOKEN="\$(gh auth token)" node $here/scripts/relais.mjs verifier --pr <n> --point checkpoint.json
              puis accepter | refuser | nouvelle-version  --pr <n> --tentative 1 --point checkpoint.json
EOF
