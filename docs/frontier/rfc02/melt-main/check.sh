#!/usr/bin/env bash
# Replay with a fresh archive and project. All AnTT calls are sequential.
set -euo pipefail
cd "$(dirname "$0")"
: "${EVAL_WORK:?Set EVAL_WORK to a scratch directory}"
mkdir -p "$EVAL_WORK"
export EVAL_WORK="$(mktemp -d "$EVAL_WORK/melt.XXXXXX")"
# ../melt wants TERM_DIR to be set. Nothing here reads it.
export TERM_DIR="$EVAL_WORK"
export SOURCE="$EVAL_WORK/main" LOWER="$EVAL_WORK/lower"
case "${1:-}" in
    "") (cd ../../../.. && timeout 595 bazel build --jobs=1 //docs/frontier/rfc02/melt-proof/checker/bench) ;;
    --reuse-checker) test -x ../../../../bazel-bin/docs/frontier/rfc02/melt-proof/checker/bench/bench ;;
    *) echo "Usage: check.sh [--reuse-checker]" >&2; exit 2 ;;
esac
bash source.sh
bash driver.sh
time bun run.ts
time bun finish.ts "$EVAL_WORK"/moves-*
