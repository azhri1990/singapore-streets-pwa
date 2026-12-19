#!/data/data/com.termux/files/usr/bin/bash
# Build a short "snippet" (MP4 + GIF) from captured Singapore Streets stills.
# Captures come from tools/store-shot.mjs / tools/headless-qa.mjs; this script
# only stitches, so it is deterministic and cheap compared with another render.
#
# Usage: tools/snippet.sh <out-basename> <img1.png> [img2.png ...]
# Env:   SECONDS_PER_SHOT (default 2.5)  SIZE (default 800x450)  GIF_FPS (default 12)
#        XFADE=1  crossfade between shots (trailer feel) instead of hard cuts
# Out:   <out-basename>.mp4 and <out-basename>.gif
set -euo pipefail

OUT="${1:?usage: snippet.sh <out-basename> <img1.png> [img2.png ...]}"; shift
[ "$#" -ge 1 ] || { echo "need at least one image"; exit 1; }
SECONDS_PER_SHOT="${SECONDS_PER_SHOT:-2.5}"
SIZE="${SIZE:-800x450}"
SCALE_SIZE="${SIZE/x/:}" # scale/pad want W:H in ffmpeg 9.x
GIF_FPS="${GIF_FPS:-12}"
XFADE="${XFADE:-0}"

for img in "$@"; do [ -f "$img" ] || { echo "missing image: $img"; exit 1; }; done

encode() {
  if [ "$XFADE" = "1" ] && [ "$#" -gt 1 ]; then
    local fade; fade=$(python3 -c "print(min(0.5, $SECONDS_PER_SHOT / 3))")
    local inputs=() graph="" i=0
    for img in "$@"; do
      inputs+=(-loop 1 -t "$SECONDS_PER_SHOT" -i "$img")
      graph+="[$i:v]scale=${SCALE_SIZE}:force_original_aspect_ratio=decrease,pad=${SCALE_SIZE}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=30[v$i];"
      i=$((i + 1))
    done
    local n=$i prev="v0"
    for ((j = 1; j < n; j++)); do
      local offset; offset=$(python3 -c "print(round($j * ($SECONDS_PER_SHOT - $fade), 3))")
      local out="x$j"
      graph+="[$prev][v$j]xfade=transition=fade:duration=${fade}:offset=${offset}[$out];"
      prev="$out"
    done
    graph="${graph%;}"
    ffmpeg -hide_banner -loglevel error -y "${inputs[@]}" \
      -filter_complex "$graph" -map "[$prev]" \
      -c:v libx264 -preset veryfast -threads 2 -crf 20 -movflags +faststart "$OUT.mp4"
  else
    local TMP LIST last
    TMP="$(mktemp -d)"
    LIST="$TMP/list.txt"
    : > "$LIST"
    for img in "$@"; do
      printf "file '%s'\nduration %s\n" "$(cd "$(dirname "$img")" && pwd)/$(basename "$img")" "$SECONDS_PER_SHOT" >> "$LIST"
    done
    last="$1"; for img in "$@"; do last="$img"; done
    printf "file '%s'\n" "$(cd "$(dirname "$last")" && pwd)/$(basename "$last")" >> "$LIST"
    ffmpeg -hide_banner -loglevel error -y -f concat -safe 0 -i "$LIST" \
      -vf "fps=30,scale=${SCALE_SIZE}:force_original_aspect_ratio=decrease,pad=${SCALE_SIZE}:(ow-iw)/2:(oh-ih)/2:color=black,format=yuv420p" \
      -c:v libx264 -preset veryfast -threads 2 -crf 20 -movflags +faststart "$OUT.mp4"
    rm -rf "$TMP"
  fi
}

echo "==> stitching $# stills ($SECONDS_PER_SHOT s each, xfade=$XFADE) -> $OUT.mp4"
# x264 occasionally fails to open its encoder on this loaded device
# ("Could not open encoder before EOF"); fewer threads + a retry fixes it.
encode "$@" || { echo "retrying encode once..."; sleep 1; encode "$@"; }

echo "==> gif -> $OUT.gif"
ffmpeg -hide_banner -loglevel error -y -i "$OUT.mp4" \
  -vf "fps=${GIF_FPS},scale=400:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse" \
  "$OUT.gif"

ls -l "$OUT.mp4" "$OUT.gif"
