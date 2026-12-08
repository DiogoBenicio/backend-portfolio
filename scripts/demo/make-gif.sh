#!/usr/bin/env bash
# Converte os vídeos gravados por scripts/demo/record.mjs em docs/assets/demo.gif.
#
# Uso: scripts/demo/make-gif.sh <pasta com os .webm> [saída]
#   - Concatena os .webm da pasta em ordem alfabética (1-site, 2-actions; uma
#     gravação manual em .webm/.mp4 também serve, plano B).
#   - Acelera o conjunto para caber em MAX_SECONDS (padrão 25 s).
#   - Converte com fps=8, largura 800, palettegen/paletteuse, loop infinito.
#   - Se o GIF tiver 5 MB ou mais, tenta de novo com fps e largura menores;
#     falha se nenhuma tentativa couber no limite.
# Usa o ffmpeg do host se existir; senão, o container linuxserver/ffmpeg.
set -euo pipefail

in_dir="${1:?uso: $0 <pasta com os vídeos> [saída]}"
out="${2:-docs/assets/demo.gif}"
max_seconds="${MAX_SECONDS:-25}"
limit_bytes=$((5 * 1024 * 1024))

[ -d "$in_dir" ] || { echo "erro: pasta $in_dir não existe" >&2; exit 1; }
in_dir="$(cd "$in_dir" && pwd)"
mkdir -p "$(dirname "$out")"
out_dir="$(cd "$(dirname "$out")" && pwd)"
out_name="$(basename "$out")"

mapfile -t videos < <(find "$in_dir" -maxdepth 1 -type f \( -name '*.webm' -o -name '*.mp4' \) -size +0 | sort)
[ "${#videos[@]}" -gt 0 ] || { echo "erro: nenhum vídeo não vazio em $in_dir" >&2; exit 1; }

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
for v in "${videos[@]}"; do cp "$v" "$work/"; done

# ffmpeg/ffprobe com caminhos relativos a $work (montado em /work no container).
if command -v ffmpeg >/dev/null && command -v ffprobe >/dev/null; then
  ff() { (cd "$work" && ffmpeg -hide_banner -loglevel error -y "$@"); }
  fprobe() { (cd "$work" && ffprobe -v error "$@"); }
else
  img="linuxserver/ffmpeg:latest"
  ff() { docker run --rm --user "$(id -u):$(id -g)" -v "$work:/work" -w /work --entrypoint ffmpeg "$img" -hide_banner -loglevel error -y "$@"; }
  fprobe() { docker run --rm --user "$(id -u):$(id -g)" -v "$work:/work" -w /work --entrypoint ffprobe "$img" -v error "$@"; }
fi

# 1. Concatena re-codificando (os .webm do Playwright não têm duração no cabeçalho).
inputs=()
filter=""
i=0
for v in "${videos[@]}"; do
  inputs+=(-i "$(basename "$v")")
  filter+="[$i:v]fps=25,scale=1280:-2,setsar=1[v$i];"
  i=$((i + 1))
done
for ((j = 0; j < i; j++)); do filter+="[v$j]"; done
filter+="concat=n=$i:v=1:a=0[out]"
ff "${inputs[@]}" -filter_complex "$filter" -map "[out]" -an -c:v libx264 -preset veryfast -crf 18 joined.mp4

duration="$(fprobe -show_entries format=duration -of csv=p=0 joined.mp4)"
speed="$(awk -v d="$duration" -v m="$max_seconds" 'BEGIN { s = d / m; if (s < 1) s = 1; printf "%.4f", s }')"
echo "duração gravada: ${duration}s; fator de aceleração: ${speed}x (máximo ${max_seconds}s)"

# 2. GIF com paleta própria; reduz fps e largura até caber no limite.
for attempt in "8 800" "6 800" "6 720" "5 640"; do
  read -r fps width <<<"$attempt"
  base="setpts=PTS/${speed},fps=${fps},scale=${width}:-1:flags=lanczos"
  ff -i joined.mp4 -vf "${base},palettegen=stats_mode=diff:max_colors=128" palette.png
  ff -i joined.mp4 -i palette.png -t "$max_seconds" \
    -lavfi "${base}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" \
    -loop 0 demo.gif
  size="$(stat -c %s "$work/demo.gif")"
  echo "tentativa fps=${fps} largura=${width}: ${size} bytes"
  if [ "$size" -lt "$limit_bytes" ]; then
    cp "$work/demo.gif" "$out_dir/$out_name"
    echo "ok: $out ($size bytes)"
    exit 0
  fi
done

echo "erro: GIF com 5 MB ou mais em todas as tentativas; encurte a gravação" >&2
exit 1
