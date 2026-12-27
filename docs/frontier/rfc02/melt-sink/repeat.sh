#!/usr/bin/env bash
# Run the complete experiment in sequence. Everything generated is scratch.
set -euo pipefail
cd "$(dirname "$0")"
: "${EVAL_WORK:?Set EVAL_WORK to an existing scratch directory}"
export JOBS=1
if [[ -z ${STARTS:-} ]]; then
    STARTS=$(nice -n 19 bun cases.ts)
    export STARTS
fi
nice -n 19 bun table.ts
nice -n 19 bun list.ts > "$EVAL_WORK/loops.txt"
nice -n 19 bun time.ts
