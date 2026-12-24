#!/usr/bin/env bash
# CI only: the same on an iPhone simulator that is already started. $1 is the built app.
out="$PWD/apps/mobile/e2e/screens/out"; mkdir -p "$out"
export PATH="$HOME/.maestro/bin:$PATH"
xcrun simctl install booted "$1" || exit 1
cd "$out" || exit 1
record() {
  xcrun simctl terminate booted com.wehdathub > /dev/null 2>&1; sleep 2
  xcrun simctl io booted recordVideo --codec h264 --force "$1.mp4" > /dev/null 2>&1 & video=$!
  sleep 2; xcrun simctl launch booted com.wehdathub > /dev/null; sleep 9; kill -INT "$video"; wait "$video"
}
mains="ar:01000000001:1 en:01000000002:5"; [ "$ONLY" = sample ] && mains=""
for p in $mains; do
  IFS=: read -r name phone lead <<< "$p"
  xcrun simctl keychain booted reset # the sign-in stays there when the app's data is cleared
  maestro test -e NAME="iphone-$name" -e PHONE="$phone" -e LEAD="$lead" --test-output-dir "/tmp/shots/$name" ../iphone.yaml > "/tmp/$name.log" 2>&1 || { echo "== $name failed"; grep -iE "fail|error|not found" "/tmp/$name.log" | tail -5; } >> errors-iphone.txt
  { echo "== $name skipped steps"; grep -E "WARNED|FAILED" "/tmp/$name.log" | head -12; } >> errors-iphone.txt
  record "iphone-splash-$name"
done
for p in sample-owner:01000000015 sample-solo:01000000009; do
  IFS=: read -r name phone <<< "$p"
  xcrun simctl keychain booted reset # the sign-in stays there when the app's data is cleared
  maestro test -e NAME="iphone-$name" -e PHONE="$phone" --test-output-dir "/tmp/shots/$name" ../sample.yaml > "/tmp/$name.log" 2>&1 || { echo "== $name failed"; grep -iE "fail|error|not found" "/tmp/$name.log" | tail -5; } >> errors-iphone.txt
done
xcrun simctl ui booted appearance dark; record iphone-splash-dark
find "$HOME/.maestro" /tmp/shots .. -name '*-[0-9][0-9]-*.png' -not -path "$out/*" -exec cp -f {} "$out/" \;
for f in "$out"/*.png; do [ -f "$f" ] && sips --resampleWidth 540 "$f" > /dev/null; done
exit 0
