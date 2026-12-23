#!/usr/bin/env bash
# Writes the version into apps/mobile/src/config.ts (shown in More and sent with reports). For the release and quick-fix workflows.
# With a signing key in HOT_UPDATER_BUNDLE_SIGNING_KEY it also turns quick fixes on and builds in the key that checks them.
# Usage: scripts/stamp-version.sh <version name> <build number>
set -euo pipefail
name="$1" build="$2"
[[ "$name" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && "$build" =~ ^[0-9]+$ ]] || { echo "Version must look like 1.0.22 and the build like 46." >&2; exit 1; }
cd "$(dirname "$0")/../apps/mobile"
sed -i "s/^export const APP_VERSION = .*/export const APP_VERSION = '${name}';/; s/^export const APP_BUILD = .*/export const APP_BUILD = '${build}';/" src/config.ts
if [ -n "${HOT_UPDATER_BUNDLE_SIGNING_KEY:-}" ]; then
  sed -i "s/^export const APP_FIXES: boolean = .*/export const APP_FIXES: boolean = true;/" src/config.ts
  grep -q "APP_FIXES: boolean = true" src/config.ts
  npx --no-install hot-updater keys export-public --yes > /dev/null
fi
