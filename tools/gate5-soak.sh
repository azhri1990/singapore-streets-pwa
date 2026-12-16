#!/usr/bin/env bash
# Phase 6 Gate 5 on-device evidence runner (QA_OPS_AGENT).
# Prereq (user, ~30s): Settings -> Developer options -> Wireless debugging ON
#   -> "Pair device with pairing code" -> note the PAIRING port + 6-digit code,
#   and the CONNECT port shown on the Wireless debugging main screen.
# Usage:
#   bash tools/gate5-soak.sh <pairport> <code> <connport> [soak_seconds]
# Evidence collected: install verdict, launch, gfxinfo FPS/frames,
# meminfo RAM (PSS), battery + thermal, screencaps (title/HUD).
set -u
PAIRPORT="${1:?pairing port required}"
CODE="${2:?6-digit code required}"
CONNPORT="${3:?connect port required}"
SOAK="${4:-120}"
APK="$HOME/storage/shared/Download/SingaporeStreets.apk"
OUT="$HOME/gate5-evidence-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUT"
PKG=com.singapurasia.streets

echo "== pair =="
adb pair "127.0.0.1:$PAIRPORT" "$CODE" 2>&1 | tee "$OUT/pair.log"
echo "== connect =="
adb connect "127.0.0.1:$CONNPORT" 2>&1 | tee -a "$OUT/pair.log"
adb devices 2>&1 | tee "$OUT/devices.log"

echo "== install fresh APK (shell uid) =="
adb push "$APK" /data/local/tmp/SingaporeStreets.apk 2>&1 | tail -2
adb shell pm install -r /data/local/tmp/SingaporeStreets.apk 2>&1 | tee "$OUT/install.log"

echo "== launch =="
adb shell am start -n "$PKG/.MainActivity" 2>&1 | tee "$OUT/launch.log"
sleep 8

snap() { adb shell screencap -p /sdcard/g5-$1.png && adb pull /sdcard/g5-$1.png "$OUT/$1.png" >/dev/null 2>&1 && echo "screencap $1 -> $OUT/$1.png"; }
snap title

echo "== baseline metrics =="
{
  echo "--- gfxinfo ---"; adb shell dumpsys gfxinfo "$PKG" framestats 2>&1 | head -60
  echo "--- meminfo ---"; adb shell dumpsys meminfo "$PKG" 2>&1 | head -40
  echo "--- battery ---"; adb shell dumpsys battery 2>&1 | head -20
  echo "--- thermal ---"; adb shell dumpsys thermalservice 2>&1 | head -30
} | tee "$OUT/baseline.log"

echo "== soak ${SOAK}s (game running, attract/HUD) =="
sleep "$SOAK"
snap hud
{
  echo "--- gfxinfo post-soak ---"; adb shell dumpsys gfxinfo "$PKG" framestats 2>&1 | head -60
  echo "--- meminfo post-soak ---"; adb shell dumpsys meminfo "$PKG" 2>&1 | head -40
  echo "--- battery post-soak ---"; adb shell dumpsys battery 2>&1 | head -20
  echo "--- cpuinfo ---"; adb shell dumpsys cpuinfo 2>&1 | grep -iE "singapurasia|TOTAL" | head -5
} | tee "$OUT/postsoak.log"

echo "EVIDENCE DIR: $OUT"
ls -lh "$OUT"
