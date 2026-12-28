#!/bin/bash
set -euo pipefail
APP_DIR="$(cd "$(dirname "$0")" && pwd)"
exec /usr/bin/open "$APP_DIR/Roxa.app"
