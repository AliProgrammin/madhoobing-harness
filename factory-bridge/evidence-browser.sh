#!/usr/bin/env bash
# Persistent Orbit sign-in for evidence uploads. Run as the runner user.
# Needs: xvfb x11vnc novnc websockify and a Playwright Chromium install.
# In the Harness Browser tab, open:
# http://localhost:3113/vnc.html?autoconnect=true&resize=scale&path=preview/3113/websockify
set -euo pipefail
if [[ "${1:-}" == '--allow-sandbox' ]]; then
  [[ "$EUID" -eq 0 ]] || { echo 'Run --allow-sandbox with sudo.' >&2; exit 1; }
  # Ubuntu 24.04 blocks browser user namespaces without an application profile.
  # Permit them only for this browser path. Keep the Chromium sandbox enabled.
  cat > /etc/apparmor.d/factory-evidence-browser <<'PROFILE'
abi <abi/4.0>,
include <tunables/global>
profile factory-evidence-browser /home/ubuntu/.cache/ms-playwright/chromium-*/chrome-linux64/chrome flags=(unconfined) {
  userns,
}
PROFILE
  apparmor_parser -r /etc/apparmor.d/factory-evidence-browser
  exit 0
fi
umask 077
export DISPLAY=:91
profile="$HOME/.factory-bridge/evidence-browser"
mkdir -p "$profile"
chmod 700 "$profile"
browser="${FACTORY_EVIDENCE_CHROMIUM:-}"
if [[ -z "$browser" ]]; then
  browser=$(find "$HOME/.cache/ms-playwright" -path '*/chrome-linux64/chrome' -type f | sort -V | tail -1)
fi
[[ -x "$browser" ]] || { echo 'Install Playwright Chromium first.' >&2; exit 1; }
pids=()
cleanup() { kill "${pids[@]}" 2>/dev/null || true; }
trap cleanup EXIT
trap 'exit 0' TERM INT
Xvfb "$DISPLAY" -screen 0 1440x1000x24 -nolisten tcp -ac &
pids+=($!)
# xdpyinfo waits for the X socket before starting its clients.
for attempt in {1..50}; do
  xdpyinfo -display "$DISPLAY" >/dev/null 2>&1 && break
  sleep 0.1
done
xdpyinfo -display "$DISPLAY" >/dev/null
x11vnc -display "$DISPLAY" -localhost -rfbport 5933 -forever -shared -nopw -quiet &
pids+=($!)
websockify --web=/usr/share/novnc 127.0.0.1:3113 127.0.0.1:5933 &
pids+=($!)
"$browser" --user-data-dir="$profile" --remote-debugging-address=127.0.0.1 \
  --remote-debugging-port=9333 --no-first-run --no-default-browser-check \
  --disable-dev-shm-usage --password-store=basic \
  --window-size=1440,1000 https://d34gensxckzcy7.cloudfront.net &
pids+=($!)
wait -n "${pids[@]}"
exit 1
