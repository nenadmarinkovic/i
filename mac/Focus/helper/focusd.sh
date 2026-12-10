#!/bin/bash
set -euo pipefail

HOSTS="${FOCUS_HOSTS:-/etc/hosts}"
SITES="${FOCUS_SITES:-/usr/local/etc/focus/sites.txt}"
BEGIN="# >>> focus BEGIN (managed, do not edit) >>>"
END="# <<< focus END <<<"

strip_section() {
  awk -v b="$BEGIN" -v e="$END" '
    $0 == b { skip = 1; next }
    $0 == e { skip = 0; next }
    !skip   { print }
  ' "$HOSTS"
}

current_section() {
  awk -v b="$BEGIN" -v e="$END" '
    $0 == b { on = 1 }
    on      { print }
    $0 == e { on = 0 }
  ' "$HOSTS"
}

sites() {
  [ -f "$SITES" ] || return 0
  tr -d '\r' < "$SITES" | tr 'A-Z' 'a-z' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//' \
    | { grep -E '^[a-z0-9-]+(\.[a-z0-9-]+)+$' || true; } | sort -u
}

desired_section() {
  local state="$1" end=0 now value
  if [ -f "$state" ]; then
    value="$(head -c 32 "$state" | tr -d '[:space:]')"
    if [[ "$value" =~ ^[0-9]{1,12}$ ]]; then end="$value"; fi
  fi
  now="$(date +%s)"
  if [ "$end" -le "$now" ]; then return 0; fi
  echo "$BEGIN"
  sites | while read -r domain; do
    echo "0.0.0.0 $domain"
    echo ":: $domain"
  done
  echo "$END"
}

flush_dns() {
  if [ "$HOSTS" = "/etc/hosts" ]; then
    dscacheutil -flushcache 2>/dev/null || true
    killall -HUP mDNSResponder 2>/dev/null || true
  fi
}

write_hosts() {
  local section="$1" tmp
  tmp="$(mktemp)"
  {
    strip_section
    if [ -n "$section" ]; then printf '%s\n' "$section"; fi
  } > "$tmp"
  cat "$tmp" > "$HOSTS"
  rm -f "$tmp"
  flush_dns
}

apply() {
  local want have
  want="$(desired_section "$1")"
  have="$(current_section)"
  if [ "$want" != "$have" ]; then write_hosts "$want"; fi
}

case "${1:-}" in
  apply)
    [ $# -eq 2 ] || { echo "Usage: focusd apply <state-file>" >&2; exit 2; }
    apply "$2"
    ;;
  clear)
    write_hosts ""
    ;;
  *)
    echo "Usage: focusd {apply <state-file>|clear}" >&2
    exit 2
    ;;
esac
