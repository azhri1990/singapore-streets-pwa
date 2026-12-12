#!/data/data/com.termux/files/usr/bin/bash
# Build a self-contained Singapore Streets APK on Termux (aarch64):
#   WebView wrapper + local asset HTTP server, game built by Vite into assets.
# Requires: pkg install openjdk-17 aapt2 apksigner zip
#   ANDROID_JAR (default: ~/android-sdk/platforms/android-35/android.jar, via sdkmanager)
#   R8_JAR      (default: cmdline-tools lib/r8.jar — pure-Java dexer, arch-independent)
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

echo "==> [3/7] Compiling resources + linking APK skeleton"
aapt2 compile --dir "$SCRIPT_DIR/res" -o "$BUILD/res.zip"
aapt2 link -o "$BUILD/base.apk" -I "$ANDROID_JAR" \
  --manifest "$SCRIPT_DIR/AndroidManifest.xml" \
  -A "$BUILD/assets" \
  --min-sdk-version 24 --target-sdk-version 35 \
  --version-code 459 --version-name "4.159" \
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
