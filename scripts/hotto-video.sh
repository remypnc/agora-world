#!/usr/bin/env bash
# Boucle vidéo HOTTO (sans son) à partir des photos du site : emballage → remise → porte → coffrets.
# Usage : bash scripts/hotto-video.sh   → public/hotto/img/hotto-boucle-{16x9,9x16}.mp4 (+ poster)
# À lancer quand les photos pleine résolution sont dans public/hotto/img/.
set -euo pipefail
cd "$(dirname "$0")/../public/hotto/img"
SEQ=(emballage hero-mains hero-porte surprise-50 surprise-100)
DUR=3   # secondes par plan
FPS=30
make() { # $1 = largeur, $2 = hauteur, $3 = suffixe
  local W=$1 H=$2 OUT="hotto-boucle-$3.mp4" in=() f="" n=0
  for s in "${SEQ[@]}"; do in+=(-i "$s.jpg"); done
  for i in "${!SEQ[@]}"; do
    # recadrage plein cadre puis zoom lent (Ken Burns), alterné avant/arrière
    local z; if (( i % 2 )); then z="1.12-0.12*on/($DUR*$FPS)"; else z="1+0.12*on/($DUR*$FPS)"; fi
    f+="[$i:v]scale=${W}*1.2:${H}*1.2:force_original_aspect_ratio=increase,crop=${W}*1.2:${H}*1.2,zoompan=z='$z':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=$(( (DUR+1)*FPS )):s=${W}x${H}:fps=$FPS,setsar=1[v$i];"
  done
  # fondus enchaînés de 0,6 s
  local prev="v0" off=$DUR
  for (( i=1; i<${#SEQ[@]}; i++ )); do
    f+="[$prev][v$i]xfade=transition=fade:duration=0.6:offset=$off[x$i];"; prev="x$i"; off=$(echo "$off+$DUR" | bc)
  done
  ffmpeg -y -loglevel error "${in[@]}" -filter_complex "${f%;}" -map "[$prev]" -c:v libx264 -preset veryfast -crf 24 -pix_fmt yuv420p -movflags +faststart -an "$OUT"
  ffmpeg -y -loglevel error -i "$OUT" -ss 4 -frames:v 1 -q:v 3 "hotto-boucle-$3.jpg"
  echo "$OUT : $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT") s"
}
make 1280 720 16x9
make 720 1280 9x16
