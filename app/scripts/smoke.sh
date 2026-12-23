#!/usr/bin/env bash
# Opens the APK on the running emulator and walks through it like a person:
# the sign-in screen, then (when a test server is given) signing in, every tab
# and every entry under More. Fails on the error screen or a missing screen.
# Prints the app log and a screenshot (base64) for debugging.
#
#   smoke.sh <apk> [server email password]
set -u
apk="$1"
server="${2:-}"
email="${3:-}"
password="${4:-}"
package=io.mxgi.carrottracker
failed=0

dump() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml ui.xml >/dev/null 2>&1
  # A slow emulator sometimes shows "Pixel Launcher isn't responding" over
  # everything. That is the system, not the app: wait it out and look again.
  if grep -q "isn't responding" ui.xml; then
    adb shell input keyevent KEYCODE_ENTER
    sleep 3
    adb shell am start -n "$package/.MainActivity" >/dev/null 2>&1
    sleep 3
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    adb pull /sdcard/ui.xml ui.xml >/dev/null 2>&1
  fi
}

# Centre of the node labelled $1: an accessibility label (inputs) wins over
# visible text, and with $2 = bottom the lowest match wins (the tab bar).
find_node() {
  python3 - "$1" "${2:-}" <<'PY'
import re, sys, xml.etree.ElementTree as ET
label, where = sys.argv[1], sys.argv[2]
nodes = list(ET.parse("ui.xml").iter("node"))
matches = [n for n in nodes if n.get("content-desc") == label] or [
    n for n in nodes if n.get("text") == label
]
points = []
for node in matches:
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds")))
    if y2 > y1:
        points.append(((x1 + x2) // 2, (y1 + y2) // 2))
if points:
    x, y = max(points, key=lambda p: p[1]) if where == "bottom" else points[0]
    print(x, y)
PY
}

# Taps the element labelled $1, scrolling down a few times to find it.
tap() {
  for _ in 1 2 3 4; do
    dump
    point=$(find_node "$1" "${2:-}")
    if [ -n "$point" ]; then
      adb shell input tap $point
      sleep 3
      return 0
    fi
    adb shell input swipe $((width / 2)) $((height * 3 / 4)) $((width / 2)) $((height / 4)) 300
    sleep 1
  done
  echo "::error::Could not find '$1' on screen. Screen text:"
  grep -o 'text="[^"]*"' ui.xml | sort -u | head -30
  failed=1
  return 1
}

type_into() {
  tap "$1" || return
  adb shell input keyevent KEYCODE_MOVE_END
  adb shell input keyevent $(printf '67 %.0s' $(seq 60))
  adb shell input text "$2"
  # Close the keyboard so the next lookup sees the layout settled, not mid scroll.
  adb shell input keyevent KEYCODE_BACK
  sleep 2
}

# Presses Back and fails if that left the app (it should only close the screen).
go_back() {
  adb shell input keyevent KEYCODE_BACK
  sleep 2
  if ! adb shell dumpsys window | grep mCurrentFocus | grep -q "$package"; then
    echo "::error::Back on $1 closed the app."
    failed=1
    adb shell am start -W -n "$package/.MainActivity" >/dev/null
    sleep 5
  fi
}

open_link() {
  adb shell am start -W -a android.intent.action.VIEW -d "carrottracker://$1" "$package" >/dev/null
  sleep 4
}

# Fails when the screen shows the error boundary or lacks the text $2.
expect() {
  dump
  if grep -q 'text="Something went wrong"' ui.xml; then
    echo "::error::$1 shows the error screen:"
    grep -o 'text="[^"]*"' ui.xml | head -10
    failed=1
  elif [ -n "${2:-}" ] && ! grep -q "text=\"$2\"" ui.xml; then
    echo "::error::$1 does not show '$2'. Screen text:"
    grep -o 'text="[^"]*"' ui.xml | sort -u | head -30
    failed=1
  else
    echo "ok: $1"
  fi
}

adb install -r "$apk"
# Keeps system "isn't responding" dialogs from covering the app on a slow emulator.
adb shell settings put global hide_error_dialogs 1 || true
read -r width height < <(adb shell wm size | grep -o "[0-9]*x[0-9]*" | tail -1 | tr x " ")
adb logcat -c
adb shell am start -W -n "$package/.MainActivity"
sleep 20
# Release builds first ask about usage data (docs/analytics.md). CI says no, so it sends nothing.
dump
if grep -q 'text="No, thanks"' ui.xml; then tap "No, thanks"; fi
expect "Sign in screen" "Sign in"

if [ -n "$server" ]; then
  tap "Server: https://carrot-tracker.hosting.home.mxgi.io. Change"
  type_into "Server address" "$server"
  type_into "Email" "$email"
  type_into "Password" "$password"
  # Scroll to the end: on the small emulator the button sits below the fold,
  # and the lowest "Sign in" is the button, not the segment.
  adb shell input swipe $((width / 2)) $((height * 3 / 4)) $((width / 2)) $((height / 4)) 300
  sleep 1
  tap "Sign in" bottom
  sleep 8
  expect "Overview" "Balance"

  for tab in Transactions Statistics More; do
    tap "$tab" bottom && expect "$tab tab" "$tab"
  done

  # A row under More opens its screen with a header back button.
  tap "Admin and data"
  dump
  if grep -q 'content-desc="Navigate up"' ui.xml; then
    echo "ok: More row opens a screen"
  else
    echo "::error::Tapping a row under More did not open a screen. Screen text:"
    grep -o 'text="[^"]*"' ui.xml | sort -u | head -30
    failed=1
  fi
  go_back "Admin and data"

  # Every screen under More, opened by its link; Back must return to the app.
  for screen in "recurring|Recurring" "trips|Trips" "budgets|Budgets" "import|Import CSV" \
    "bank|Bank sync" "settings/tracker|General and members" "settings/accounts|Accounts" \
    "settings/ai|AI categorization" "settings/claude|Connect Claude (MCP)" \
    "settings/admin|Admin and data"; do
    open_link "${screen%%|*}"
    expect "${screen#*|}" "${screen#*|}"
    go_back "${screen#*|}"
  done
fi

adb shell screencap -p /sdcard/smoke.png
adb pull /sdcard/smoke.png smoke.png >/dev/null

echo "::group::App log"
adb logcat -d | grep -iE "ReactNativeJS|ReactNative|AndroidRuntime|Expo|Hermes|FATAL" | tail -300
echo "::endgroup::"
echo "::group::Screenshot of the last screen (base64 png)"
base64 -w0 smoke.png
echo
echo "::endgroup::"

exit $failed
