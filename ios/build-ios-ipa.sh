#!/usr/bin/env bash
set -euo pipefail

# Builds an arm64 iOS .ipa installer (compatible with Sideloadly, AltStore, TrollStore, or Xcode)
# Must be executed on macOS with Xcode installed (or via .github/workflows/build-ios-ipa.yml).

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
GAME_SRC="$ROOT_DIR/game"
APP_GAME_DST="$SCRIPT_DIR/BlackoutOakhaven/game"
BUILD_DIR="$SCRIPT_DIR/build"
DIST_DIR="$ROOT_DIR/dist"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "ERROR: Compiling a native iOS arm64 .ipa binary requires macOS + Xcode (or run .github/workflows/build-ios-ipa.yml on GitHub Actions)."
  exit 1
fi

echo "==> Syncing latest game assets into iOS app bundle..."
rm -rf "$APP_GAME_DST"
cp -R "$GAME_SRC" "$APP_GAME_DST"

echo "==> Building Release arm64 BlackoutOakhaven.app..."
rm -rf "$BUILD_DIR"
xcodebuild \
  -project "$SCRIPT_DIR/BlackoutOakhaven.xcodeproj" \
  -target BlackoutOakhaven \
  -configuration Release \
  -sdk iphoneos \
  ARCHS=arm64 \
  ONLY_ACTIVE_ARCH=NO \
  CODE_SIGN_IDENTITY="" \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGNING_ALLOWED=NO \
  CONFIGURATION_BUILD_DIR="$BUILD_DIR/Release-iphoneos" \
  build

echo "==> Packaging BlackoutOakhaven.ipa..."
mkdir -p "$BUILD_DIR/Payload" "$DIST_DIR"
cp -R "$BUILD_DIR/Release-iphoneos/BlackoutOakhaven.app" "$BUILD_DIR/Payload/"
(cd "$BUILD_DIR" && zip -qry "$DIST_DIR/BlackoutOakhaven.ipa" Payload)

echo "==> SUCCESS! iOS Installer ready:"
ls -lh "$DIST_DIR/BlackoutOakhaven.ipa"
echo "Install on iPhone/iPad via Sideloadly, AltStore, TrollStore, or open BlackoutOakhaven.xcodeproj in Xcode and press Run."
