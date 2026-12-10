#!/usr/bin/env bash

# Build the macOS app independently from the Finder-decorated DMG. Tauri's
# bundle_dmg.sh can fail after the Rust binary and .app are already valid (for
# example when Finder automation times out). In that case we keep the .app and
# create a plain drag-to-Applications DMG with Apple's hdiutil.
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_DIR"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "This script must run on macOS."
  exit 1
fi

if [[ -s "$HOME/.cargo/env" ]]; then
  # shellcheck disable=SC1091
  source "$HOME/.cargo/env"
fi

if ! command -v cargo >/dev/null 2>&1; then
  echo "Rust/Cargo is missing. Install it with:"
  echo "curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y"
  exit 1
fi

case "$(uname -m)" in
  arm64) DEFAULT_TARGET="aarch64-apple-darwin" ;;
  x86_64) DEFAULT_TARGET="x86_64-apple-darwin" ;;
  *) echo "Unsupported Mac architecture: $(uname -m)"; exit 1 ;;
esac

TARGET="${1:-$DEFAULT_TARGET}"
SIDECAR="src-tauri/binaries/api-workspace-engine-$TARGET"
BUNDLE_ROOT="src-tauri/target/$TARGET/release/bundle"
APP_PATH="$BUNDLE_ROOT/macos/API Engineering Workspace.app"
DMG_DIR="$BUNDLE_ROOT/dmg"
DMG_LOG="$BUNDLE_ROOT/dmg-build.log"

if [[ ! -f "$SIDECAR" ]]; then
  echo "Missing Python sidecar: $SIDECAR"
  echo "Build it first with: python3 desktop/build_sidecar.py --target $TARGET --clean"
  exit 1
fi

chmod +x "$SIDECAR"
rustup target add "$TARGET"

echo "==> Building the macOS .app ($TARGET)..."
cargo tauri build --target "$TARGET" --bundles app

if [[ ! -d "$APP_PATH" ]]; then
  echo "Tauri completed but the expected app was not found: $APP_PATH"
  exit 1
fi

mkdir -p "$DMG_DIR"
echo "==> Building the standard Tauri DMG..."
set +e
cargo tauri build --target "$TARGET" --bundles dmg 2>&1 | tee "$DMG_LOG"
TAURI_DMG_STATUS=${PIPESTATUS[0]}
set -e

if [[ "$TAURI_DMG_STATUS" -eq 0 ]]; then
  echo "==> DMG created successfully."
  find "$DMG_DIR" -maxdepth 1 -name '*.dmg' -print
  exit 0
fi

echo
echo "Tauri's Finder-decorated DMG failed. The .app is still valid:"
echo "$APP_PATH"
echo "Full DMG log: $DMG_LOG"
echo "==> Creating a Finder-independent fallback DMG with hdiutil..."

STAGING_DIR="$(mktemp -d "${TMPDIR:-/tmp}/api-workspace-dmg.XXXXXX")"
cleanup() {
  [[ -n "${STAGING_DIR:-}" && -d "$STAGING_DIR" ]] && rm -rf "$STAGING_DIR"
}
trap cleanup EXIT INT TERM

ditto "$APP_PATH" "$STAGING_DIR/API Engineering Workspace.app"
ln -s /Applications "$STAGING_DIR/Applications"

ARCH_LABEL="${TARGET%%-apple-darwin}"
FALLBACK_DMG="$DMG_DIR/API_Engineering_Workspace_1.0.0_${ARCH_LABEL}.dmg"
hdiutil create \
  -volname "API Engineering Workspace" \
  -srcfolder "$STAGING_DIR" \
  -ov \
  -format UDZO \
  "$FALLBACK_DMG"

echo "==> Fallback DMG created successfully:"
echo "$FALLBACK_DMG"

