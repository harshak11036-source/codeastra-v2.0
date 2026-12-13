#!/usr/bin/env bash
# Development mode shortcut - single port with hot reload
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
exec ./start-unified.sh dev
