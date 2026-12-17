#!/usr/bin/env bash
# Regenerates the public site's favicons and social card from the sources in this folder.
# Needs: chromium, rsvg-convert, ImageMagick (magick), and `npm ci` run at the repo root (for fonts).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="$here/../../apps/web-public/static"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT

cp "$here/favicon.svg" "$out/favicon.svg"
for s in 16 32 48 96 192 512; do rsvg-convert -w $s -h $s "$here/favicon.svg" -o "$tmp/icon-$s.png"; done
cp "$tmp/icon-32.png" "$out/favicon-32.png"
cp "$tmp/icon-96.png" "$out/favicon-96.png"
cp "$tmp/icon-192.png" "$out/favicon-192.png"
cp "$tmp/icon-512.png" "$out/zenres-logo-512.png"
magick "$tmp/icon-16.png" "$tmp/icon-32.png" "$tmp/icon-48.png" "$out/favicon.ico"
# Apple pads the icon itself, so the touch icon is full-bleed with no rounded corners.
sed 's/rx="14"/rx="0"/' "$here/favicon.svg" | rsvg-convert -w 180 -h 180 -o "$out/apple-touch-icon.png"

chromium --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --allow-file-access-from-files --virtual-time-budget=3000 --window-size=1200,630 \
  --screenshot="$tmp/og.png" "file://$here/og-card.html" >/dev/null 2>&1
magick "$tmp/og.png" -crop 1200x630+0+0 +repage -strip "$out/og-zenres.png"
echo "Wrote favicons and og-zenres.png to $out"
