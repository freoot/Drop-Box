#!/usr/bin/env zsh
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="${CRAFT_ANYTHING_VERSION:-0.7.0}"
BASE_URL="https://github.com/storytold/craft-anything/releases/download/v${VERSION}"

STAGE_DIR="$(mktemp -d)"
MOUNT_POINT="$STAGE_DIR/mnt"

cleanup() {
  if [ -d "$MOUNT_POINT" ] && mount | grep -Fq "$MOUNT_POINT"; then
    hdiutil detach "$MOUNT_POINT" >/dev/null 2>&1 || true
  fi
  rm -rf "$STAGE_DIR"
}
trap cleanup EXIT

mkdir -p "$STAGE_DIR/cli-unpack" "$MOUNT_POINT" "$STAGE_DIR/app" \
         "$PROJECT_DIR/bin" "$PROJECT_DIR/app"

echo "Downloading Craft Anything v${VERSION} macOS universal assets..."
curl -fL -o "$STAGE_DIR/SHA256SUMS.txt" "${BASE_URL}/SHA256SUMS.txt"
curl -fL -o "$STAGE_DIR/craft-anything-cli-${VERSION}-macos-universal.zip" \
  "${BASE_URL}/craft-anything-cli-${VERSION}-macos-universal.zip"
curl -fL -o "$STAGE_DIR/craft-anything-${VERSION}-macos-universal.dmg" \
  "${BASE_URL}/craft-anything-${VERSION}-macos-universal.dmg"

echo "Verifying SHA-256 checksums..."
(
  cd "$STAGE_DIR"
  grep -E "craft-anything(-cli)?-${VERSION}-macos-universal\.(zip|dmg)$" SHA256SUMS.txt | shasum -a 256 -c -
)

echo "Extracting and verifying craft-anything-cli..."
ditto -x -k "$STAGE_DIR/craft-anything-cli-${VERSION}-macos-universal.zip" "$STAGE_DIR/cli-unpack"
CLI_BIN="$(find "$STAGE_DIR/cli-unpack" -type f -name "craft-anything-cli" | head -n 1)"
if [ -z "$CLI_BIN" ]; then
  echo "Error: craft-anything-cli not found in archive" >&2
  exit 1
fi
chmod +x "$CLI_BIN"
xattr -dr com.apple.quarantine "$CLI_BIN" 2>/dev/null || true
codesign --verify --strict --verbose=2 "$CLI_BIN"

echo "Validating notarization and extracting Craft Anything.app..."
xcrun stapler validate "$STAGE_DIR/craft-anything-${VERSION}-macos-universal.dmg"
hdiutil attach -nobrowse -readonly -mountpoint "$MOUNT_POINT" \
  "$STAGE_DIR/craft-anything-${VERSION}-macos-universal.dmg"
ditto "$MOUNT_POINT/Craft Anything.app" "$STAGE_DIR/app/Craft Anything.app"
hdiutil detach "$MOUNT_POINT"
xattr -dr com.apple.quarantine "$STAGE_DIR/app/Craft Anything.app" 2>/dev/null || true
codesign --verify --deep --strict --verbose=2 "$STAGE_DIR/app/Craft Anything.app"

mv -f "$CLI_BIN" "$PROJECT_DIR/bin/craft-anything-cli"
rm -rf "$PROJECT_DIR/app/Craft Anything.app"
mv "$STAGE_DIR/app/Craft Anything.app" "$PROJECT_DIR/app/Craft Anything.app"

echo "Installed successfully:"
echo "  CLI: $PROJECT_DIR/bin/craft-anything-cli"
echo "  App: $PROJECT_DIR/app/Craft Anything.app"
