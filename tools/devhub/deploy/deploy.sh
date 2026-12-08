#!/usr/bin/env bash
# Run on YOUR machine: copies the hub (and optionally the AppImage) to the server and restarts it.
#   ./deploy/deploy.sh deploy@your-server-ip            (first time: then run setup-vps.sh on the server)
#   ./deploy/deploy.sh deploy@your-server-ip --appimage  (also publish the app for teammates to download)
# Uses your SSH key; the remote user needs sudo.
set -euo pipefail
TARGET=${1:?usage: deploy.sh user@host [--appimage]}
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STAGE=$(mktemp -d)
mkdir -p "$STAGE/teamide-hub"
cp -r "$ROOT/hub/src" "$ROOT/hub/package.json" "$ROOT/hub/package-lock.json" "$STAGE/teamide-hub/"
cp -r "$ROOT/deploy" "$STAGE/teamide-hub/deploy"
tar -C "$STAGE" -czf "$STAGE/hub.tgz" teamide-hub
scp "$STAGE/hub.tgz" "$TARGET:/tmp/teamide-hub.tgz"
ssh -t "$TARGET" 'set -e
  sudo mkdir -p /opt/teamide-hub
  sudo tar -C /opt -xzf /tmp/teamide-hub.tgz && rm /tmp/teamide-hub.tgz
  if systemctl list-unit-files teamide-hub.service >/dev/null 2>&1 && [ -f /etc/systemd/system/teamide-hub.service ]; then
    (cd /opt/teamide-hub && sudo npm ci --omit=dev --no-audit --no-fund) && sudo systemctl restart teamide-hub && echo "Hub updated and restarted."
  else
    echo "Hub copied. Now run once on the server: sudo bash /opt/teamide-hub/deploy/setup-vps.sh <domain> <admin-name>"
  fi'
if [ "${2:-}" = "--appimage" ]; then
  APP=$(ls -t "$ROOT"/app/release/ZENRES-Development-Hub-*.AppImage | head -1)
  VERSION=$(node -p "require('$ROOT/app/package.json').version")
  # The manifest lets running apps see the new version and update themselves (Settings → Updates).
  printf '{"version":"%s","sha256":"%s","size":%s,"published":%s}\n' "$VERSION" "$(sha256sum "$APP" | cut -d' ' -f1)" \
    "$(stat -c %s "$APP")" "$(date +%s)000" > "$STAGE/ZENRES-Development-Hub.json"
  scp "$APP" "$TARGET:/tmp/ZENRES-Development-Hub.AppImage"
  scp "$STAGE/ZENRES-Development-Hub.json" "$TARGET:/tmp/ZENRES-Development-Hub.json"
  ssh -t "$TARGET" 'sudo install -o teamide -g teamide -m 644 /tmp/ZENRES-Development-Hub.AppImage /var/lib/teamide/downloads/ZENRES-Development-Hub.AppImage &&
    sudo install -o teamide -g teamide -m 644 /tmp/ZENRES-Development-Hub.json /var/lib/teamide/downloads/ZENRES-Development-Hub.json &&
    rm /tmp/ZENRES-Development-Hub.AppImage /tmp/ZENRES-Development-Hub.json && echo "App published at /download/ZENRES-Development-Hub.AppImage"'
fi
rm -rf "$STAGE"
