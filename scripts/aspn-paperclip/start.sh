#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
root=$(realpath ../../apps/web-app/.aspn-local/paperclip)
mkdir -p "$root"/{state,run}
printf 'aspn:x:%s:%s:ASPN:/state:/bin/sh\n' "$(id -u)" "$(id -g)" > "$root/passwd"
printf 'aspn:x:%s:\n' "$(id -g)" > "$root/group"
exec bwrap --unshare-all --die-with-parent --new-session --clearenv \
 --ro-bind /usr /usr --symlink usr/lib /lib --symlink usr/lib /lib64 --symlink usr/bin /bin \
 --ro-bind "$root/passwd" /etc/passwd --ro-bind "$root/group" /etc/group \
 --proc /proc --dev /dev --tmpfs /tmp --tmpfs /dev/shm \
 --ro-bind "$root/node_modules" /app/node_modules --ro-bind "$PWD" /app/policy \
 --bind "$root/state" /state --bind "$root/run" /run/aspn \
 --setenv HOME /state --setenv USER aspn --setenv LANG C.UTF-8 --setenv PATH /usr/bin \
 --chdir /app /bin/bash /app/policy/inside.sh
