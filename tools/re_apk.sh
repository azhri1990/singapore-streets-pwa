#!/data/data/com.termux/files/usr/bin/bash
# Byte-level RE pipeline for an installed Android game APK (Termux/aarch64).
# Usage: bash tools/re_apk.sh <package.name> [output-dir]
# Example: bash tools/re_apk.sh com.rockstargames.gtasa.de
# Resolves the package via pm path, then produces in the output dir:
#   sha256_manifest.tsv   per-entry SHA-256 + CRC32 of every zip entry
#   badging.txt           aapt2 dump badging
#   manifest_components.txt  aapt2 xmltree component inventory
#   jadx1/ jadx2/ jadx3/  decompiled dex sources (jadx 1.5.7)
#   libs/                 extracted .so files (analysis only, never committed)
#   symbols_<lib>.txt     demangled dynamic symbols per native lib
# Requires: openjdk-21, aapt2, nm/readelf/c++filt (binutils), jadx in $JADX_HOME (default tmp)
set -euo pipefail

PKG="${1:?usage: re_apk.sh <package.name> [outdir]}"
OUT="${2:-/data/data/com.termux/files/usr/tmp/opencode/re_$(echo "$PKG" | tr '.' '_')}"
mkdir -p "$OUT/libs" "$OUT/dex"
export JAVA_HOME="${JAVA_HOME:-$PREFIX/lib/jvm/java-21-openjdk}"
JADX="${JADX:-/data/data/com.termux/files/usr/tmp/opencode/jadx/bin/jadx}"

APKS=$(/system/bin/pm path "$PKG" 2>/dev/null | sed 's/^package://' || true)
if [ -z "$APKS" ]; then echo "ERROR: package not installed: $PKG" >&2; exit 1; fi
echo "APKs for $PKG:"; echo "$APKS"

# --- hash manifest for every split ---
: > "$OUT/sha256_manifest.tsv"
for APK in $APKS; do
  echo "== hashing $APK"
  sha256sum "$APK" >> "$OUT/sha256_manifest.tsv"
  python3 - "$APK" "$OUT" <<'PY'
import zipfile, hashlib, sys
apk, out = sys.argv[1], sys.argv[2]
safe = apk.replace("/", "_")[-60:]
with zipfile.ZipFile(apk) as z:
    with open(f"{out}/entries_{safe}.tsv", "w") as f:
        f.write("filename\tsize\tcompressed\tcrc32\tsha256\n")
        for info in z.infolist():
            h = hashlib.sha256()
            with z.open(info) as fh:
                while True:
                    chunk = fh.read(1024 * 256)
                    if not chunk: break
                    h.update(chunk)
            f.write(f"{info.filename}\t{info.file_size}\t{info.compress_size}\t{info.CRC:08x}\t{h.hexdigest()}\n")
print("entries hashed")
PY
done

BASE=$(echo "$APKS" | head -n 1)
echo "== badging + manifest =="
aapt2 dump badging "$BASE" > "$OUT/badging.txt" 2>&1 || true
aapt2 dump xmltree --file AndroidManifest.xml "$BASE" > "$OUT/manifest_xmltree.txt" 2>&1 || true
apksigner verify --print-certs "$BASE" > "$OUT/signature.txt" 2>&1 || true

echo "== extracting dex + libs =="
python3 - "$BASE" "$OUT" <<'PY'
import zipfile, sys, os
apk, out = sys.argv[1], sys.argv[2]
z = zipfile.ZipFile(apk)
for i in z.infolist():
    if i.filename.startswith("classes") and i.filename.endswith(".dex"):
        z.extract(i, os.path.join(out, "dex"))
    if i.filename.startswith("lib/") and i.filename.endswith(".so"):
        z.extract(i, os.path.join(out, "libs"))
print("done")
PY

echo "== native symbol dumps =="
find "$OUT/libs" -name "*.so" | while read -r LIB; do
  name=$(basename "$LIB" .so)
  nm -D --defined-only "$LIB" 2>/dev/null | awk '{print $3}' | c++filt > "$OUT/symbols_${name}.txt" || true
  readelf -d "$LIB" 2>/dev/null | grep NEEDED > "$OUT/needed_${name}.txt" || true
  echo "  $name: $(wc -l < "$OUT/symbols_${name}.txt") symbols"
done

echo "== jadx decompile =="
for DEX in "$OUT"/dex/classes*.dex; do
  [ -f "$DEX" ] || continue
  tag=$(basename "$DEX" .dex)
  "$JADX" --no-res --no-debug-info -j 4 -d "$OUT/jadx_${tag}" "$DEX" 2>&1 | tail -n 2 || true
  echo "  $tag java files: $(find "$OUT/jadx_${tag}" -name '*.java' 2>/dev/null | wc -l)"
done

echo "RE pipeline complete -> $OUT"
ls -la "$OUT" | head -n 30
