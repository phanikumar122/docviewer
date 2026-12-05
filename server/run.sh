#!/usr/bin/env bash
# Compatibility wrapper; the Node launcher also works on Windows.
set -euo pipefail
cd "$(dirname "$0")"

exec node run.mjs "$@"
