#!/usr/bin/env bash
# One-time setup of a fresh Vultr Ubuntu 24.04 server for the ZENRES Development Hub hub. Run as root ON THE SERVER,
# after deploy.sh has copied the hub to /opt/teamide-hub:
#   sudo bash /opt/teamide-hub/deploy/setup-vps.sh hub.example.com your-admin-name
# The domain's DNS A record must already point at this server's IP (for the HTTPS certificate).
set -euo pipefail
DOMAIN=${1:?usage: setup-vps.sh <domain> <admin-name>}
ADMIN=${2:?usage: setup-vps.sh <domain> <admin-name>}
[ "$(id -u)" = 0 ] || { echo "Run as root (sudo)"; exit 1; }
[ -d /opt/teamide-hub/src ] || { echo "Copy the hub to /opt/teamide-hub first (deploy.sh does this)"; exit 1; }

echo "== Packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -yq curl ca-certificates gnupg ufw unattended-upgrades debian-keyring debian-archive-keyring apt-transport-https
if ! node -v 2>/dev/null | grep -qE '^v(2[4-9]|[3-9][0-9])'; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -yq nodejs
fi
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q && apt-get install -yq caddy
fi
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "== Service user and folders"
id teamide >/dev/null 2>&1 || useradd --system --home /var/lib/teamide --shell /usr/sbin/nologin teamide
install -d -o teamide -g teamide -m 750 /var/lib/teamide /var/lib/teamide/downloads /var/backups/teamide
chown -R root:root /opt/teamide-hub
(cd /opt/teamide-hub && npm ci --omit=dev --no-audit --no-fund)

echo "== Download signing secret (shared with the team website)"
if [ ! -s /etc/teamide/hub.env ]; then
  install -d -m 750 -o root -g teamide /etc/teamide
  umask 027; echo "TEAMIDE_DOWNLOAD_SECRET=$(head -c 32 /dev/urandom | base64 | tr -d '/+=' | head -c 43)" > /etc/teamide/hub.env
  chgrp teamide /etc/teamide/hub.env; chmod 640 /etc/teamide/hub.env
fi
if ! grep -q '^TEAMIDE_DEPLOY_SECRET=' /etc/teamide/hub.env; then
  # Signs deploy reports from GitHub Actions (.github/workflows/dev-deploy.yml). Copy this value into the
  # repository secret DEVHUB_DEPLOY_SECRET:  sudo grep TEAMIDE_DEPLOY_SECRET /etc/teamide/hub.env
  umask 027; echo "TEAMIDE_DEPLOY_SECRET=$(openssl rand -hex 32)" >> /etc/teamide/hub.env
  echo "Created TEAMIDE_DEPLOY_SECRET; copy it to the GitHub secret DEVHUB_DEPLOY_SECRET."
fi

echo "== systemd"
cp /opt/teamide-hub/deploy/teamide-hub.service /opt/teamide-hub/deploy/teamide-backup.service /opt/teamide-hub/deploy/teamide-backup.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now teamide-hub teamide-backup.timer

echo "== HTTPS (Caddy)"
sed "s/__DOMAIN__/${DOMAIN}/" /opt/teamide-hub/deploy/Caddyfile.template > /etc/caddy/Caddyfile
systemctl reload caddy || systemctl restart caddy

echo "== Firewall: only SSH and web"
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

echo "== First admin"
if [ ! -s /var/lib/teamide/hub.db ] || ! sudo -u teamide TEAMIDE_DB=/var/lib/teamide/hub.db node /opt/teamide-hub/src/cli.js users | grep -q .; then
  sudo -u teamide TEAMIDE_DB=/var/lib/teamide/hub.db node /opt/teamide-hub/src/cli.js init "$ADMIN"
else
  echo "Hub already has users; skipping."
fi

cat <<MSG

Done. Hub: https://${DOMAIN}
 - Check: curl https://${DOMAIN}/health
 - Invite a teammate: sudo -u teamide TEAMIDE_DB=/var/lib/teamide/hub.db node /opt/teamide-hub/src/cli.js invite
   (or from the app: Settings > Create invite code)
 - Logs: journalctl -u teamide-hub -f
 - Backups: /var/backups/teamide (daily, 14 days). Also enable Vultr automatic backups or copy these off the server.

SSH hardening is NOT changed automatically, so you cannot get locked out. When you have confirmed
that you can log in with an SSH key, set "PasswordAuthentication no" and "PermitRootLogin prohibit-password"
in /etc/ssh/sshd_config and run: systemctl reload ssh
MSG
