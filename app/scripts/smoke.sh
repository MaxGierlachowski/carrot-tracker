#!/usr/bin/env bash
# Installs the APK on the running emulator, opens it and checks that the sign-in
# screen shows. Prints the JS log and a screenshot (base64) for debugging.
set -u
apk="$1"
package=io.mxgi.carrottracker

adb install -r "$apk"
adb logcat -c
adb shell am start -W -n "$package/.MainActivity"
sleep 30

adb shell screencap -p /sdcard/smoke.png
adb pull /sdcard/smoke.png smoke.png >/dev/null
adb shell uiautomator dump /sdcard/ui.xml >/dev/null
adb pull /sdcard/ui.xml ui.xml >/dev/null

echo "::group::JS and crash log"
adb logcat -d | grep -iE "ReactNativeJS|ReactNative|AndroidRuntime|Expo|Hermes|carrottracker|FATAL|SoLoader" | tail -300
echo "::endgroup::"
echo "::group::Screen text"
grep -o 'text="[^"]*"' ui.xml | sort -u
echo "::endgroup::"
echo "::group::Screenshot (base64 png)"
base64 -w0 smoke.png
echo
echo "::endgroup::"

if grep -q 'text="Sign in"' ui.xml; then
  echo "Sign-in screen is showing."
else
  echo "::error::The app did not show the sign-in screen."
  exit 1
fi
