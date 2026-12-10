#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
[[ "$(uname -s)" == Darwin ]] || { echo "Run on macOS."; exit 1; }
ARCH="$(uname -m)"
case "$ARCH" in
  arm64) TARGET=aarch64-apple-darwin ;;
  x86_64) TARGET=x86_64-apple-darwin ;;
  *) echo "Unsupported architecture: $ARCH"; exit 2 ;;
esac

echo "==> Commercial 1.0 release build for $TARGET"
rm -f workspace.db workspace.db-shm workspace.db-wal
python3 desktop/build_sidecar.py --target "$TARGET" --clean
bash tools/build_macos_app.sh "$TARGET"
APP="src-tauri/target/$TARGET/release/bundle/macos/API Engineering Workspace.app"
DMG="$(find "src-tauri/target/$TARGET/release/bundle/dmg" -maxdepth 1 -name '*.dmg' -print | head -1 || true)"
[[ -n "$DMG" ]] || { echo "No DMG produced"; exit 3; }
APP_PATH="$APP" DMG_PATH="$DMG" bash scripts/sign_notarize_macos.sh

echo "==> Verifying workspace DB is not bundled"
if find "$APP" -name 'workspace.db*' -print | grep -q .; then
  echo "ERROR: mutable workspace database was bundled into the application"
  exit 4
fi

echo "Release artifact: $DMG"
