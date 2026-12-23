#!/usr/bin/env bash
# A store release leaves a tag, android-v1.0.22, that says which code it was built from, its build number and which key it trusts.
# A quick fix is only for a release with a tag, and only when nothing native changed since (docs/OTA_RELEASE.md).
# Usage: scripts/app-fix-tag.sh free|write|check <android|ios> <version name> [build number]
# check prints the release's build number.
set -euo pipefail
do="$1" platform="$2" version="$3" build="${4:-}"
tag="${platform}-v${version}"
stop() { echo "::error::$1" >&2; exit 1; }
key() { openssl pkey -pubout <<< "${HOT_UPDATER_BUNDLE_SIGNING_KEY:?The signing key secret is missing}" | sha256sum | cut -d' ' -f1; }
# Code a phone gets only from the store.
native=(apps/mobile/android apps/mobile/ios apps/mobile/package.json packages/contact-picker pnpm-lock.yaml)

[[ "$platform" =~ ^(android|ios)$ && "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || stop "Use android or ios, and a version like 1.0.22."
case "$do" in
  free)
    ! git rev-parse -q --verify "refs/tags/$tag" > /dev/null || stop "Version $version was already released. Use a new version name."
    ;;
  write)
    git tag -a "$tag" -m "build=$build" -m "key=$(key)"
    ;;
  check)
    git rev-parse -q --verify "refs/tags/$tag" > /dev/null || stop "No release $tag. Quick fixes reach only a version released with the signing key."
    git merge-base --is-ancestor "$tag" HEAD || stop "This branch does not start from release $tag."
    changed="$(git diff --name-only "$tag" HEAD -- "${native[@]}")"
    [ -z "$changed" ] || stop "Changes that need a store release: $(tr '\n' ' ' <<< "$changed")"
    note="$(git tag -l --format='%(contents)' "$tag")"
    grep -qx "key=$(key)" <<< "$note" || stop "Phones on $version trust another signing key, so they would refuse this fix."
    sed -n 's/^build=//p' <<< "$note"
    ;;
  *) stop "Unknown step $do" ;;
esac
