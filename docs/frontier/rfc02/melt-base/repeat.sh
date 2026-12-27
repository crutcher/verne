#!/usr/bin/env bash
# Everything goes into the scratch directory EVAL_WORK: two exports by Julia, the
# generated Rattle program, the counts, the timings. The two tables here are copies.
set -euo pipefail
cd "$(dirname "$0")"
: "${EVAL_WORK:?Set EVAL_WORK to an existing scratch directory}" "${KIT:?Set KIT to a folder with the Rattle libraries, see ../melt-sink}"
: "${RATTLE:?Set RATTLE to the Rattle checkout}" "${ANTT:?Set ANTT}" "${JULIA:?Set JULIA to Julia 1.14.0-rc1}" "${TERM_DIR:?Set TERM_DIR, see ../melt}"
export JOBS=1
if [[ -z ${STARTS:-} ]]; then
    STARTS=$(bun ../melt/prepare.ts)
    export STARTS
fi
if [[ -z ${IMAGES:-} ]]; then
    IMAGES=$(bun prepare.ts)
    export IMAGES
fi
echo "STARTS=$STARTS IMAGES=$IMAGES"
bun count.ts
bun check.ts
bun time.ts
bun table.ts
mkdir -p "$EVAL_WORK/original"
unset STARTS
EVAL_WORK="$EVAL_WORK/original" bun original.ts
