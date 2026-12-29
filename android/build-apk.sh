#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/android"
GAME_DIR="$ROOT_DIR/game"
BUILD_DIR="$ANDROID_DIR/build"
DIST_DIR="$ROOT_DIR/dist"

ANDROID_SDK="${ANDROID_HOME:-/opt/android-sdk}"
BUILD_TOOLS="$ANDROID_SDK/build-tools/35.0.0"
PLATFORM_JAR="$ANDROID_SDK/platforms/android-35/android.jar"

AAPT2="$BUILD_TOOLS/aapt2"
D8="$BUILD_TOOLS/d8"
ZIPALIGN="$BUILD_TOOLS/zipalign"
APKSIGNER="$BUILD_TOOLS/apksigner"

KEYSTORE="$ANDROID_DIR/oakhaven-release.keystore"
KEY_ALIAS="oakhaven"
KEY_PASS="BlackoutOakhaven2026!"

echo "==> Cleaning build workspace..."
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR"/{compiled_res,gen,classes,dex,assets/game} "$DIST_DIR"

echo "==> Copying game assets into APK bundle..."
cp -R "$GAME_DIR/"* "$BUILD_DIR/assets/game/"

echo "==> Compiling Android resources with aapt2..."
"$AAPT2" compile --dir "$ANDROID_DIR/res" -o "$BUILD_DIR/compiled_res/resources.zip"

echo "==> Linking resources & assets..."
"$AAPT2" link \
  -I "$PLATFORM_JAR" \
  --manifest "$ANDROID_DIR/AndroidManifest.xml" \
  "$BUILD_DIR/compiled_res/resources.zip" \
  -A "$BUILD_DIR/assets" \
  --java "$BUILD_DIR/gen" \
  -o "$BUILD_DIR/unsigned.apk"

echo "==> Compiling Java sources (target Java 11)..."
javac --release 11 \
  -cp "$PLATFORM_JAR" \
  -d "$BUILD_DIR/classes" \
  "$BUILD_DIR/gen/com/oakhaven/blackout/R.java" \
  "$ANDROID_DIR/src/com/oakhaven/blackout/MainActivity.java"

echo "==> Converting class files to Dalvik DEX with d8..."
CLASS_FILES=$(find "$BUILD_DIR/classes" -name "*.class")
"$D8" --min-api 26 --lib "$PLATFORM_JAR" --output "$BUILD_DIR/dex" $CLASS_FILES

echo "==> Adding classes.dex to APK..."
(cd "$BUILD_DIR/dex" && zip -q -u "$BUILD_DIR/unsigned.apk" classes.dex)

echo "==> Zipaligning APK..."
"$ZIPALIGN" -p -f 4 "$BUILD_DIR/unsigned.apk" "$BUILD_DIR/aligned.apk"

if [ ! -f "$KEYSTORE" ]; then
  echo "==> Generating release signing keystore..."
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -storetype PKCS12 \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass "$KEY_PASS" \
    -keypass "$KEY_PASS" \
    -dname "CN=Blackout Oakhaven, OU=GameStudio, O=Oakhaven, L=Unknown, ST=Unknown, C=US" >/dev/null 2>&1
fi

FINAL_APK="$DIST_DIR/BlackoutOakhaven.apk"
echo "==> Signing APK (v1 + v2 + v3)..."
"$APKSIGNER" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEY_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --out "$FINAL_APK" \
  "$BUILD_DIR/aligned.apk"

cp "$FINAL_APK" "/home/antigravity/BlackoutOakhaven.apk"

echo "==> Verifying APK signature..."
"$APKSIGNER" verify --verbose "$FINAL_APK"

echo "==> Dumping APK package metadata..."
BADGING=$("$AAPT2" dump badging "$FINAL_APK")
printf '%s\n' "$BADGING" | head -n 15

echo "==> SUCCESS! Ready-to-install APK:"
ls -lh "$FINAL_APK" "/home/antigravity/BlackoutOakhaven.apk"
