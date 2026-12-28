#!/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TEMP="$(mktemp -d "${TMPDIR:-/tmp}/roxa-build.XXXXXX")"
trap 'rm -rf "$TEMP"' EXIT
/usr/bin/swiftc -target "$(uname -m)-apple-macos13.0" \
  -module-cache-path "$TEMP/module-cache" \
  "$ROOT/desktop/macos/Roxa.swift" -o "$TEMP/Roxa" -framework AppKit -framework WebKit
install -m 755 "$TEMP/Roxa" "$ROOT/Roxa.app/Contents/MacOS/Roxa"
/usr/bin/codesign --force --sign - "$ROOT/Roxa.app"
/usr/bin/codesign --verify --strict --verbose=2 "$ROOT/Roxa.app"
