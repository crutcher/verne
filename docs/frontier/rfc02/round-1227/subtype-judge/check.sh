#!/bin/sh
# Run from anywhere. All Julia questions are serial and in fresh processes.
set -eu
cd "$(dirname "$0")"
timeout 110s "${ANTT:-antt}" check --no-cache -j 2 --process-memory 4GiB src
timeout 30s bun test fit.test.ts
timeout 180s bun run.ts
