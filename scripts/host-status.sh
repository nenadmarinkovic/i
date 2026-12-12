#!/bin/sh
set -eu

out="${1:-/var/lib/i-host/status.json}"
dir="$(dirname "$out")"
mkdir -p "$dir"

reboot=false
[ -f /var/run/reboot-required ] && reboot=true

packages=""
if [ -f /var/run/reboot-required.pkgs ]; then
  packages="$(sort -u /var/run/reboot-required.pkgs | sed 's/[^A-Za-z0-9.+_-]//g' | grep -v '^$' | sed 's/.*/"&"/' | paste -sd, -)"
fi

updates=0
security=0
if [ -x /usr/lib/update-notifier/apt-check ]; then
  counts="$(/usr/lib/update-notifier/apt-check 2>&1 >/dev/null || true)"
  case "$counts" in
    *\;*)
      updates="${counts%%;*}"
      security="${counts##*;}"
      ;;
  esac
fi

journal=null
if [ -d /var/log/journal ]; then
  journal="$(du -sb /var/log/journal 2>/dev/null | cut -f1)"
  [ -n "$journal" ] || journal=null
fi

tmp="$dir/.status.json.tmp"
printf '{"checkedAt":"%s","rebootRequired":%s,"rebootPackages":[%s],"updates":%s,"security":%s,"journalBytes":%s}\n' \
  "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$reboot" "$packages" "$updates" "$security" "$journal" > "$tmp"
chmod 644 "$tmp"
mv "$tmp" "$out"
