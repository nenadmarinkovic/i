#!/bin/bash
set -euo pipefail

if [ "$(id -u)" -eq 0 ]; then
  echo "Run as yourself, not with sudo: ./install.sh (it asks for your password)" >&2
  exit 1
fi

DIR="$(cd "$(dirname "$0")" && pwd)"
STATE_DIR="$HOME/Library/Application Support/focus"
STATE="$STATE_DIR/state"
SITES="/usr/local/etc/focus/sites.txt"
HELPER="/usr/local/libexec/focusd"
DAEMON_LABEL="local.focus.daemon"
DAEMON_PLIST="/Library/LaunchDaemons/$DAEMON_LABEL.plist"
OLD_SERVER_PLIST="$HOME/Library/LaunchAgents/local.focus.server.plist"
APP_DEST="$HOME/Applications/Focus.app"

"$DIR/build.sh"

mkdir -p "$STATE_DIR"
[ -f "$STATE" ] || echo 0 > "$STATE"

sudo mkdir -p /usr/local/libexec /usr/local/etc/focus
sudo install -o root -g wheel -m 755 "$DIR/helper/focusd.sh" "$HELPER"
if ! sudo test -f "$SITES"; then
  sudo install -o root -g wheel -m 644 "$DIR/helper/sites.txt" "$SITES"
fi

sudo tee "$DAEMON_PLIST" > /dev/null <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$DAEMON_LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$HELPER</string>
    <string>apply</string>
    <string>$STATE</string>
  </array>
  <key>WatchPaths</key>
  <array>
    <string>$STATE</string>
    <string>$SITES</string>
  </array>
  <key>StartInterval</key><integer>30</integer>
  <key>RunAtLoad</key><true/>
  <key>StandardErrorPath</key><string>/var/log/focus.log</string>
</dict>
</plist>
PLIST
sudo chown root:wheel "$DAEMON_PLIST"
sudo chmod 644 "$DAEMON_PLIST"
sudo launchctl bootout system "$DAEMON_PLIST" 2>/dev/null || true
sudo launchctl bootstrap system "$DAEMON_PLIST"

if [ -f "$OLD_SERVER_PLIST" ]; then
  launchctl bootout "gui/$(id -u)" "$OLD_SERVER_PLIST" 2>/dev/null || true
  rm -f "$OLD_SERVER_PLIST"
  echo "Removed the old localhost Focus page."
fi

osascript -e 'quit app "Focus"' 2>/dev/null || true
mkdir -p "$HOME/Applications"
rm -rf "$APP_DEST"
cp -R "$DIR/build/Focus.app" "$APP_DEST"
open "$APP_DEST"

echo "Installed. Focus is in the menu bar."
echo "Edit blocked sites with: sudo nano $SITES"
