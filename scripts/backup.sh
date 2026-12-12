#!/bin/sh
set -eu

db="${DATABASE_PATH:-data/i.db}"
dir="${BACKUP_DIR:-$(dirname "$db")/backups}"
keep="${BACKUP_KEEP:-30}"

mkdir -p "$dir"
target="$dir/i-$(date +%F-%H%M%S).db"
sqlite3 "$db" "VACUUM INTO '$target'"
sqlite3 "$target" "PRAGMA integrity_check" | grep -qx ok
gzip "$target"

ls -1t "$dir"/i-*.db.gz | tail -n +"$((keep + 1))" | xargs rm -f

if [ -n "${BACKUP_REMOTE:-}" ]; then
  rsync -a --delete "$dir"/ "$BACKUP_REMOTE"
fi

echo "$target.gz"
