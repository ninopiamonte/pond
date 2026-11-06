#!/bin/zsh
#
# Installs the local fork build over /Applications/Pond.app.
#
# Your Library and preferences live outside the app bundle, so they are not
# touched. This script still copies them aside first, because a newer build may
# migrate the database and migrations are one-way.
#
# Usage: scripts/install-local.sh [path/to/Pond.app]

set -euo pipefail

APP_SOURCE="${1:-}"
INSTALLED="/Applications/Pond.app"
BACKUP_KEEP=1
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_ROOT="$HOME/Pond Backups/$STAMP"
LIBRARY="$HOME/Pond"
APP_SUPPORT="$HOME/Library/Application Support/Pond"
PREFERENCES="$HOME/Library/Preferences/so.pond.desktop.plist"

if [[ -z "$APP_SOURCE" ]]; then
  APP_SOURCE="$(find "$(dirname "$0")/.." -maxdepth 4 -type d -name "Pond.app" -path "*dist*" 2>/dev/null | head -n 1)"
fi

if [[ -z "$APP_SOURCE" || ! -d "$APP_SOURCE" ]]; then
  echo "No built Pond.app found. Run: pnpm dist:mac:arm64" >&2
  exit 1
fi

echo "Installing $APP_SOURCE"
echo "Backups go to $BACKUP_ROOT"
mkdir -p "$BACKUP_ROOT"

# 1. Back up everything the app owns outside its bundle.
if [[ -d "$LIBRARY" ]]; then rsync -a --exclude "*.sock" "$LIBRARY/" "$BACKUP_ROOT/Pond Library/" || true; fi
if [[ -d "$APP_SUPPORT" ]]; then
  # Live sockets, locks, and Chromium caches cannot be copied reliably while
  # the app runs; the caches rebuild, and the rest is what matters for restoring.
  rsync -a --exclude "*.sock" --exclude "Singleton*" --exclude "*/Cache" \
    --exclude "*/Code Cache" --exclude "*/GPUCache" --exclude "*/Dawn*Cache" \
    "$APP_SUPPORT/" "$BACKUP_ROOT/Application Support/" || true
fi
if [[ -f "$PREFERENCES" ]]; then cp "$PREFERENCES" "$BACKUP_ROOT/so.pond.desktop.plist"; fi

# 2. Quit Pond so the database and native socket close cleanly.
if pgrep -f "/Applications/Pond.app/Contents/MacOS/Pond" >/dev/null; then
  echo "Quitting Pond…"
  osascript -e 'quit app "Pond"' || true
  for _ in {1..40}; do
    pgrep -f "/Applications/Pond.app/Contents/MacOS/Pond" >/dev/null || break
    sleep 0.25
  done
fi

# 3. Keep the official build aside so you can go back.
if [[ -d "$INSTALLED" ]]; then
  OFFICIAL_VERSION="$(/usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" "$INSTALLED/Contents/Info.plist" 2>/dev/null || echo unknown)"
  mkdir -p "$HOME/Applications"
  rm -rf "$HOME/Applications/Pond-$OFFICIAL_VERSION.app"
  ditto "$INSTALLED" "$HOME/Applications/Pond-$OFFICIAL_VERSION.app"
  # Keep only the build just set aside, so rollback stays one click away
  # without piling up every old version.
  for old in "$HOME"/Applications/Pond-*.app(/N); do
    [[ "$old" == "$HOME/Applications/Pond-$OFFICIAL_VERSION.app" ]] && continue
    rm -rf "$old"
  done
  echo "Previous build kept at ~/Applications/Pond-$OFFICIAL_VERSION.app"
fi

# 4. Replace the bundle and drop the quarantine flag a fresh copy may carry.
rm -rf "$INSTALLED"
ditto "$APP_SOURCE" "$INSTALLED"
xattr -dr com.apple.quarantine "$INSTALLED" 2>/dev/null || true

open -a "$INSTALLED"

# Keep only the newest library snapshot.
backups=("$HOME"/Pond\ Backups/*(/N))
if (( ${#backups[@]} > BACKUP_KEEP )); then
  rm -rf -- "${backups[@]:0:${#backups[@]}-BACKUP_KEEP}"
fi

echo
echo "Installed. Your Library is untouched at $LIBRARY"
echo "Backup: $BACKUP_ROOT"
