#!/usr/bin/env bash
# CI only: install the APK on the emulator and capture each person's screens. Keeps going past a failed flow; logs errors only.
device="${DEVICE:-phone}"
# The payment screens are taken on the two phone sizes only.
[ "$ONLY" = payment ] && case "$device" in tablet|fold) exit 0 ;; esac
out="$PWD/apps/mobile/e2e/screens/out"; rm -rf "$out"; mkdir -p "$out"
adb install -r "${APK:-apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk}" >/dev/null
export PATH="$HOME/.maestro/bin:$PATH"
cd "$out" || exit 1

# A cold start, recorded: the splash and its landing on the first page.
motion() { for s in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global $s "$1"; done; }
record() {
  motion 1 # the emulator runs with animations off, which the app reads as "reduce motion"
  adb shell am force-stop com.wehdathub; adb shell input keyevent KEYCODE_HOME; sleep 3
  adb shell screenrecord --time-limit 18 /sdcard/splash.mp4 & sleep 1.5
  adb shell monkey -p com.wehdathub -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; wait
  adb pull /sdcard/splash.mp4 "$1.mp4" > /dev/null; motion 0
}

roles="role:empty:01000000009: role:team-lead:01000000021: role:manager:01000000014: role:owner:01000000015: role:data-entry:01000000022: sample:sample-owner:01000000015: sample:sample-solo:01000000009: sample:sample-data-entry:01000000022:"
[ "$device" = tablet ] && roles="lists:lists-en:01000000002: lists:lists-owner:01000000015: sample:sample-owner:01000000015:"
[ "$device" = small ] && roles=""
[ "$device" = fold ] && roles="pair:pair:01000000001: sample:sample-owner:01000000015:"
# flow : picture name : phone : the client opened (sample-server.js)
mains="broker:broker-ar:01000000001:1 broker:broker-en:01000000002:5"
# The calculator once more in dark, and with large text: opened by its app link, still signed in.
looks() {
  calc="am start -a android.intent.action.VIEW -d 'wehdathub://open/app/payment?unit=PV-201' com.wehdathub"
  adb shell cmd uimode night yes > /dev/null; adb shell am force-stop com.wehdathub; adb shell "$calc" > /dev/null; sleep 15
  adb exec-out screencap -p > "$out/$device-70-calculator-dark-ar.png"; adb shell cmd uimode night no > /dev/null
  adb shell settings put system font_scale 1.3; adb shell am force-stop com.wehdathub; adb shell "$calc" > /dev/null; sleep 15
  adb exec-out screencap -p > "$out/$device-71-calculator-large-ar.png"; adb shell settings put system font_scale 1.0
}
# Only the payment screens: two brokers and the manager (flow : picture name : phone : client : role).
[ "$ONLY" = payment ] && { mains="payment:pay-ar:01000000001:1:broker payment:pay-en:01000000002:5:broker payment:pay-manager:01000000014::manager"; roles=""; }
# Only the sample office and its tour, for a quicker run.
[ "$ONLY" = sample ] && { mains=""; roles=$(tr " " "\n" <<< "$roles" | grep "^sample:"); }
for p in $mains $roles; do
  IFS=: read -r flow name phone lead role <<< "$p"
  maestro test -e NAME="$device-$name" -e PHONE="$phone" -e LEAD="$lead" -e ROLE="$role" --test-output-dir "/tmp/shots/$name" "../$flow.yaml" > "/tmp/$name.log" 2>&1 || { echo "== $name failed"; grep -iE "fail|error|not found" "/tmp/$name.log" | tail -5; } >> "errors-$device.txt"
  { echo "== $name skipped steps"; grep -E "WARNED|FAILED" "/tmp/$name.log" | head -12; } >> "errors-$device.txt"
  [ "$name" = pay-ar ] && looks
  [ "$flow" = broker ] || continue
  # The next showing, outside the app: the countdown in the notification shade.
  adb shell monkey -p com.wehdathub -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 8; adb shell input keyevent KEYCODE_HOME
  adb shell cmd statusbar expand-notifications; sleep 3; adb exec-out screencap -p > "$out/$device-31-live-${name#broker-}.png"; adb shell cmd statusbar collapse
  record "$device-splash-${name#broker-}"
done
# An unfolded phone: a lead beside the list, then the same phone folded, unfolded, and with another text density (some phones change it when they fold).
shot() { sleep 4; adb exec-out screencap -p > "$out/$device-$1.png"; }
if [ "$device" = fold ]; then
  adb emu fold 2>&1 | head -2 >> errors-fold.txt; shot 42-folded-with-lead-open
  adb emu unfold 2>&1 | head -2 >> errors-fold.txt; shot 43-unfolded-again
  adb shell wm size >> errors-fold.txt; adb shell wm density >> errors-fold.txt
  adb shell wm density 360; shot 44-other-density; adb shell wm density reset; sleep 2
fi
[ "$ONLY" = payment ] || { adb shell cmd uimode night yes > /dev/null; record "$device-splash-dark"; }
# Maestro decides where takeScreenshot lands, so collect from every place it uses.
find "$HOME/.maestro" /tmp/shots .. -name '*-[0-9][0-9]-*.png' -not -path "$out/*" -exec cp -f {} "$out/" \;
# Small enough to look at quickly.
size=540x; case "$device" in tablet|fold) size=1280x ;; esac
command -v mogrify > /dev/null && mogrify -resize "$size" "$out"/*.png
adb logcat -d '*:E' | grep -iE "ReactNativeJS|FATAL EXCEPTION" | cut -c1-200 | tail -20 >> "errors-$device.txt"
exit 0
