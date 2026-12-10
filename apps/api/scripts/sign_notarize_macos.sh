#!/usr/bin/env bash
set -Eeuo pipefail

# Required environment:
#   APPLE_SIGNING_IDENTITY="Developer ID Application: ... (TEAMID)"
#   APPLE_NOTARY_PROFILE="api-engineering-notary"   # created via xcrun notarytool store-credentials
# Optional:
#   APP_PATH=...
#   DMG_PATH=...

: "${APPLE_SIGNING_IDENTITY:?Set APPLE_SIGNING_IDENTITY}"
: "${APPLE_NOTARY_PROFILE:?Set APPLE_NOTARY_PROFILE}"
APP_PATH="${APP_PATH:-}"
DMG_PATH="${DMG_PATH:-}"
[[ -n "$APP_PATH" && -d "$APP_PATH" ]] || { echo "APP_PATH must point to the .app"; exit 2; }
ENTITLEMENTS="$(cd "$(dirname "$0")/.." && pwd)/release/entitlements.plist"

echo "==> Signing nested Mach-O files"
while IFS= read -r -d '' file; do
  if file "$file" | grep -q 'Mach-O'; then
    codesign --force --options runtime --timestamp --sign "$APPLE_SIGNING_IDENTITY" "$file"
  fi
done < <(find "$APP_PATH/Contents" -type f -print0)

echo "==> Signing application bundle"
codesign --force --deep --options runtime --timestamp --entitlements "$ENTITLEMENTS" --sign "$APPLE_SIGNING_IDENTITY" "$APP_PATH"
codesign --verify --deep --strict --verbose=4 "$APP_PATH"
spctl --assess --type execute --verbose=4 "$APP_PATH"

if [[ -n "$DMG_PATH" ]]; then
  echo "==> Signing DMG"
  codesign --force --timestamp --sign "$APPLE_SIGNING_IDENTITY" "$DMG_PATH"
  echo "==> Submitting notarization"
  xcrun notarytool submit "$DMG_PATH" --keychain-profile "$APPLE_NOTARY_PROFILE" --wait
  xcrun stapler staple "$DMG_PATH"
  xcrun stapler validate "$DMG_PATH"
  spctl --assess --type open --context context:primary-signature --verbose=4 "$DMG_PATH"
else
  echo "DMG_PATH not set; app is signed but no DMG was notarized."
fi
