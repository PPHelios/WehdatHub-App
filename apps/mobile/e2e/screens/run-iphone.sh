#!/usr/bin/env bash
# CI only: the same on an iPhone simulator that is already started. $1 is the built app, $2 the name of the pictures (iphone, duo).
# The payment screens are not taken on the Duo.
[ "$ONLY" = payment ] && [ "$2" = duo ] && exit 0
out="$PWD/apps/mobile/e2e/screens/out"; mkdir -p "$out"
export PATH="$HOME/.maestro/bin:$PATH"
app="$1"; dev="${2:-iphone}";  xcrun simctl install booted "$app" || exit 1
cd "$out" || exit 1
record() {
  xcrun simctl terminate booted com.wehdathub > /dev/null 2>&1; sleep 2
  xcrun simctl io booted recordVideo --codec h264 --force "$1.mp4" > /dev/null 2>&1 & video=$!
  sleep 2; xcrun simctl launch booted com.wehdathub > /dev/null; sleep 9; kill -INT "$video"; wait "$video"
}
# name : phone : client : role (payment only)
mains="ar:01000000001:1 en:01000000002:5"; flow=iphone; [ "$ONLY" = sample ] && mains=""
[ "$ONLY" = payment ] && { mains="pay-ar:01000000001:1:broker pay-en:01000000002:5:broker pay-manager:01000000014::manager"; flow=payment; }
for p in $mains; do
  IFS=: read -r name phone lead role <<< "$p"
  # A fresh app for each person: the sign-in stays in the keychain after the app's data is cleared.
  xcrun simctl uninstall booted com.wehdathub; xcrun simctl keychain booted reset; xcrun simctl install booted "$app"; sleep 5
  maestro test -e NAME="$dev-$name" -e PHONE="$phone" -e LEAD="$lead" -e ROLE="$role" --test-output-dir "/tmp/shots/$dev-$name" "../$flow.yaml" > "/tmp/$dev-$name.log" 2>&1 || { echo "== $name failed"; tail -8 "/tmp/$dev-$name.log" | cut -c1-300; } >> "errors-$dev.txt"
  { echo "== $name skipped steps"; grep -E "WARNED|FAILED" "/tmp/$dev-$name.log" | head -12; } >> "errors-$dev.txt"
  [ "$flow" = iphone ] && record "$dev-splash-$name"
done
samples="sample-owner:01000000015 sample-solo:01000000009"; [ "$dev" = duo ] && samples="sample-owner:01000000015"
[ "$ONLY" = payment ] && samples=""
for p in $samples; do
  IFS=: read -r name phone <<< "$p"
  xcrun simctl uninstall booted com.wehdathub; xcrun simctl keychain booted reset; xcrun simctl install booted "$app"; sleep 5
  maestro test -e NAME="$dev-$name" -e PHONE="$phone" --test-output-dir "/tmp/shots/$dev-$name" ../sample.yaml > "/tmp/$dev-$name.log" 2>&1 || { echo "== $name failed"; tail -8 "/tmp/$dev-$name.log" | cut -c1-300; } >> "errors-$dev.txt"
done
[ "$ONLY" = payment ] || { xcrun simctl ui booted appearance dark; record "$dev-splash-dark"; xcrun simctl ui booted appearance light; }
find "$HOME/.maestro" /tmp/shots .. -name '*-[0-9][0-9]-*.png' -not -path "$out/*" -exec cp -f {} "$out/" \;
for f in "$out/$dev"-*.png; do [ -f "$f" ] && sips --resampleWidth 540 "$f" > /dev/null; done
exit 0
