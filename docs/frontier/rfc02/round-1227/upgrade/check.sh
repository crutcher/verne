#!/usr/bin/env bash
# Check the permanent modules and the claims regenerated from the tables.
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d "${EVAL_WORK:?set EVAL_WORK to an existing scratch directory}/types.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
run_rc2() {
    nice -n 19 timeout -k 3s 110s "${JULIA:-$HOME/.local/opt/julia-1.14.0-rc2/bin/julia}" \
        -O1 --startup-file=no --threads=1 "$@"
}
compare_tables() {
    for t in "$@"; do
        diff -u "./$t.tsv" "$work/$t.tsv"
    done
}

nice -n 19 bun patterns.ts > "$work/DRAW.tsv"
compare_tables DRAW
nice -n 19 bun predict.ts "$work"
UPGRADE_CHECKS="$work/Predict.antt" ./antt.sh nf --no-cache src/Checks.antt results > "$work/answers.nf"
nice -n 19 bun predict.ts "$work" "$work/answers.nf"
compare_tables CELLS PATTERNS
echo "Reproduced the draw and both predicted worlds."

run_rc2 blind.jl > "$work/OBSERVED.tsv"
compare_tables OBSERVED
echo "All calls and witnesses agree with Julia."
run_rc2 fresh.jl
run_rc2 showerror.jl "$work"
compare_tables METHODS LIBRARY PRINTED
nice -n 19 bun library.ts "$work"
echo "Reproduced the library snapshots, choices and output."

# A normal form alone is no verdict. Include the exact answers, keys,
# witnesses, open patterns and depth refusals in the final check.
UPGRADE_CHECKS="$work/Checks.antt" ./antt.sh check --no-cache src
