#!/usr/bin/env bash
# Run on YOUR machine: copies the hub (and optionally the AppImage) to the server and restarts it.
#   ./deploy/deploy.sh root@your-server-ip              (first time: then run setup-vps.sh on the server)
#   ./deploy/deploy.sh root@your-server-ip --appimage          (also publish the app; running apps update themselves)
#   ./deploy/deploy.sh root@your-server-ip --appimage --beta   (publish to the beta update channel only)
# Uses your SSH key; the remote user needs sudo.
set -euo pipefail
TARGET=${1:?usage: deploy.sh user@host [--appimage [--beta]]}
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
  # --beta publishes to the beta channel only (Settings → Updates → Channel: Beta).
  NAME=ZENRES-Development-Hub; [ "${3:-}" = "--beta" ] && NAME=ZENRES-Development-Hub-beta
  APP=$(ls -t "$ROOT"/app/release/ZENRES-Development-Hub-*.AppImage | head -1)
  # The manifest lets running apps see the new version and update themselves (Settings → Updates).
  # Release notes come from the newest section of app/CHANGELOG.md.
  node -e '
    const fs = require("fs"), [app, pkg, log, out] = process.argv.slice(1);
    const notes = fs.existsSync(log) ? (fs.readFileSync(log, "utf8").split(/^## /m)[1] || "").split("\n").slice(1).join("\n").trim() : "";
    const sha = require("crypto").createHash("sha256").update(fs.readFileSync(app)).digest("hex");
    fs.writeFileSync(out, JSON.stringify({ version: require(pkg).version, sha256: sha, size: fs.statSync(app).size, published: Date.now(), notes }) + "\n");
  ' "$APP" "$ROOT/app/package.json" "$ROOT/app/CHANGELOG.md" "$STAGE/$NAME.json"
  scp "$APP" "$TARGET:/tmp/$NAME.AppImage"
  scp "$STAGE/$NAME.json" "$TARGET:/tmp/$NAME.json"
  ssh -t "$TARGET" "sudo install -o teamide -g teamide -m 644 /tmp/$NAME.AppImage /var/lib/teamide/downloads/$NAME.AppImage &&
    sudo install -o teamide -g teamide -m 644 /tmp/$NAME.json /var/lib/teamide/downloads/$NAME.json &&
    rm /tmp/$NAME.AppImage /tmp/$NAME.json && echo 'App published at /download/$NAME.AppImage'"
fi
rm -rf "$STAGE"
