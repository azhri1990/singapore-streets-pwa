#!/data/data/com.termux/files/usr/bin/bash
# Build a short "snippet" (MP4 + GIF) from captured Singapore Streets stills.
# Captures come from tools/store-shot.mjs / tools/headless-qa.mjs; this script
# only stitches, so it is deterministic and cheap compared with another render.
#
# Usage: tools/snippet.sh <out-basename> <img1.png> [img2.png ...]
# Env:   SECONDS_PER_SHOT (default 2.5)  SIZE (default 800x450)  GIF_FPS (default 12)
# Out:   <out-basename>.mp4 and <out-basename>.gif
set -euo pipefail

OUT="${1:?usage: snippet.sh <out-basename> <img1.png> [img2.png ...]}"; shift
[ "$#" -ge 1 ] || { echo "need at least one image"; exit 1; }
SECONDS_PER_SHOT="${SECONDS_PER_SHOT:-2.5}"
SIZE="${SIZE:-800x450}"
SCALE_SIZE="${SIZE/x/:}" # scale wants W:H; pad wants WxH
GIF_FPS="${GIF_FPS:-12}"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
LIST="$TMP/list.txt"
: > "$LIST"
n=0
for img in "$@"; do
  [ -f "$img" ] || { echo "missing image: $img"; exit 1; }
  printf "file '%s'\nduration %s\n" "$(cd "$(dirname "$img")" && pwd)/$(basename "$img")" "$SECONDS_PER_SHOT" >> "$LIST"
  n=$((n + 1))
done
# concat demuxer needs the last file repeated without a duration
last="$1"
for img in "$@"; do last="$img"; done
printf "file '%s'\n" "$(cd "$(dirname "$last")" && pwd)/$(basename "$last")" >> "$LIST"

echo "==> stitching $n stills ($SECONDS_PER_SHOT s each) -> $OUT.mp4"
# x264 occasionally fails to open its encoder on this loaded device
# ("Could not open encoder before EOF"); fewer threads + a retry fixes it.
encode() {
  ffmpeg -hide_banner -loglevel error -y -f concat -safe 0 -i "$LIST" \
    -vf "fps=30,scale=${SCALE_SIZE}:force_original_aspect_ratio=decrease,pad=${SCALE_SIZE}:(ow-iw)/2:(oh-ih)/2:color=black,format=yuv420p" \
    -c:v libx264 -preset veryfast -threads 2 -crf 20 -movflags +faststart "$OUT.mp4"
}
encode || { echo "retrying encode once..."; sleep 1; encode; }

echo "==> gif -> $OUT.gif"
ffmpeg -hide_banner -loglevel error -y -i "$OUT.mp4" \
  -vf "fps=${GIF_FPS},scale=400:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse" \
  "$OUT.gif"

ls -l "$OUT.mp4" "$OUT.gif"
