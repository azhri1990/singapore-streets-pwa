#!/data/data/com.termux/files/usr/bin/bash
# Build a self-contained Singapore Streets APK on Termux (aarch64):
#   WebView wrapper + local asset HTTP server, game built by Vite into assets.
# Requires: pkg install openjdk-17 aapt2 apksigner zip
#   ANDROID_JAR (default: ~/android-sdk/platforms/android-35/android.jar, via sdkmanager)
#   R8_JAR      (default: cmdline-tools lib/r8.jar — pure-Java dexer, arch-independent)
# Flags:
#   --cdn-split  Phase 6 Gate 4 store variant: excludes Split B (*-lod2.glb,
#                ~39 MB) from the APK; the game prefetches verified packs from
#                SG_CDN_BASE (env, may be empty -> prefetch reports and game
#                runs on bundled/core content only via procedural fallback).
CDN_SPLIT=0
for arg in "$@"; do [ "$arg" = "--cdn-split" ] && CDN_SPLIT=1; done
SG_CDN_BASE="${SG_CDN_BASE:-}"
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
BUILD="$SCRIPT_DIR/build"
ANDROID_JAR="${ANDROID_JAR:-$HOME/android-sdk/platforms/android-35/android.jar}"
R8_JAR="${R8_JAR:-$HOME/android-sdk/cmdline-tools/cmdline-tools/lib/r8.jar}"
JAVAC="${JAVAC:-$PREFIX/lib/jvm/java-17-openjdk/bin/javac}"
[ -x "$JAVAC" ] || JAVAC="$(command -v javac)"
# Keystore lives OUTSIDE $BUILD: step 2 rm -rf's $BUILD every run, so a
# keystore inside it was regenerated (new fingerprint) on EVERY build —
# breaking APK update continuity and TWA assetlinks verification.
KEYSTORE="$SCRIPT_DIR/sg-streets.keystore"
OUT_APK="$ROOT/singapore-streets.apk"

echo "==> [1/7] Building web bundle (Vite, base './')"
(cd "$ROOT" && npm run build)

echo "==> [2/7] Staging APK assets from dist/"
rm -rf "$BUILD"
mkdir -p "$BUILD/assets" "$BUILD/classes" "$BUILD/dex"
cp -r "$ROOT/dist/"* "$BUILD/assets/"
if [ "$CDN_SPLIT" = "1" ]; then
  # Gate 4: strip Split B from staged assets; generate the CDN manifest the
  # prefetcher will fetch (version-label from public/version.json).
  python3 "$ROOT/tools/cdn_pack_manifest.py" --models "$ROOT/public/models" --out "$BUILD/assets/models-cdn"
  rm -f "$BUILD/assets/models/"*-lod2.glb
  if [ -n "$SG_CDN_BASE" ]; then
    printf 'window.__SG_CDN__ = { base: "%s", cacheName: "sgstreets-cdn-fleet" };\n' "$SG_CDN_BASE" \
      > "$BUILD/assets/cdn-config.js"
  else
    printf 'window.__SG_CDN__ = null;\n' > "$BUILD/assets/cdn-config.js"
  fi
  # Inject the config script ahead of the module entry (CSP: external file).
  python3 - "$BUILD/assets/index.html" <<'PY'
import sys
p = sys.argv[1]
s = open(p).read()
tag = '<script src="./cdn-config.js"></script>'
if tag not in s:
    s = s.replace('<script type="module"', tag + '\n  <script type="module"', 1)
    open(p, 'w').write(s)
print('cdn-config injected:', tag in open(p).read())
PY
  echo "CDN-SPLIT: lod2 count in staged assets: $(ls "$BUILD/assets/models/"*-lod2.glb 2>/dev/null | wc -l)"
fi

echo "==> [3/7] Compiling resources + linking APK skeleton"
aapt2 compile --dir "$SCRIPT_DIR/res" -o "$BUILD/res.zip"
aapt2 link -o "$BUILD/base.apk" -I "$ANDROID_JAR" \
  --manifest "$SCRIPT_DIR/AndroidManifest.xml" \
  -A "$BUILD/assets" \
  --min-sdk-version 24 --target-sdk-version 35 \
  --version-code 661 --version-name "4.361" \
  --auto-add-overlay "$BUILD/res.zip"

echo "==> [4/7] Compiling Java wrapper"
"$JAVAC" -source 17 -target 17 -cp "$ANDROID_JAR" \
  -d "$BUILD/classes" \
  "$SCRIPT_DIR/src/main/java/com/singapurasia/streets/MainActivity.java"

echo "==> [5/7] Dexing with R8 (pure Java)"
java -cp "$R8_JAR" com.android.tools.r8.D8 --release --lib "$ANDROID_JAR" --min-api 24 \
  --output "$BUILD/dex" \
  $(find "$BUILD/classes" -name '*.class')

echo "==> [6/7] Packaging dex + aligning"
cp "$BUILD/dex/classes.dex" "$BUILD/classes.dex"
(cd "$BUILD" && zip -q base.apk classes.dex)
if command -v zipalign >/dev/null 2>&1; then
  zipalign -p -f 4 "$BUILD/base.apk" "$BUILD/aligned.apk"
else
  python3 "$SCRIPT_DIR/align_apk.py" "$BUILD/base.apk" "$BUILD/aligned.apk"
fi

echo "==> [7/7] Signing (local sideload key) + verify"
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -v -keystore "$KEYSTORE" -alias sg -keyalg RSA -keysize 2048 \
    -validity 10000 -storepass android -keypass android \
    -dname "CN=Singapore Streets, O=SG Streets, C=SG" >/dev/null 2>&1
fi
apksigner sign --v4-signing-enabled false --ks "$KEYSTORE" --ks-pass pass:android --key-pass pass:android \
  --out "$OUT_APK" "$BUILD/aligned.apk"
apksigner verify --verbose "$OUT_APK" | head -n 8 || true
aapt2 dump badging "$OUT_APK" | head -n 6 || true
ls -lh "$OUT_APK"
sha256sum "$OUT_APK" || true
echo "APK built: $OUT_APK"
