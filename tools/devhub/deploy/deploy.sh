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
  APP=$(ls -t "$ROOT"/app/release/*.AppImage | head -1)
  scp "$APP" "$TARGET:/tmp/ZENRES-Development-Hub.AppImage"
  ssh -t "$TARGET" 'sudo install -o teamide -g teamide -m 644 /tmp/ZENRES-Development-Hub.AppImage /var/lib/teamide/downloads/ZENRES-Development-Hub.AppImage && rm /tmp/ZENRES-Development-Hub.AppImage && echo "App published at /download/ZENRES-Development-Hub.AppImage"'
fi
rm -rf "$STAGE"
