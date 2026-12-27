#!/usr/bin/env bash
# Recreate the sample and predictions, check every proof, then call Julia.
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d "${EVAL_WORK:?set EVAL_WORK to a scratch directory}/compare.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
run_rc2() {
    nice -n 19 timeout -k 3s 110s "${JULIA:-$HOME/.local/opt/julia-1.14.0-rc2/bin/julia}" \
        -O1 --startup-file=no --threads=1 "$@"
}

nice -n 19 bun draw.ts "$work"
diff -u src/Lots.antt "$work/Lots.antt"
diff -u lots.jl "$work/lots.jl"
./antt.sh nf --no-cache src/Lots.antt predictions > "$work/answers.nf"
nice -n 19 bun predictions.ts "$work/answers.nf" "$work"
diff -u ./PREDICTIONS.tsv "$work/PREDICTIONS.tsv"
diff -u ./CHANGES.tsv "$work/CHANGES.tsv"

# Normalisation alone gives no verdict. Add the generated closed equations
# to the scratch copy of src and check the whole library without cache reads.
UPGRADE_CHECKS="$work/Checks.antt" ./antt.sh check --no-cache src

run_rc2 example.jl > "$work/example.tsv"
sed -n '2,4p' ./PREDICTIONS.tsv | cut -f3-6 > "$work/four.tsv"
diff -u "$work/four.tsv" "$work/example.tsv"
for mode in warm fresh; do
    run_rc2 witness.jl "$mode" > "$work/$mode.tsv"
    diff -u ./PREDICTIONS.tsv "$work/$mode.tsv"
    echo "$mode calls agree with every prediction."
done
run_rc2 covered.jl
