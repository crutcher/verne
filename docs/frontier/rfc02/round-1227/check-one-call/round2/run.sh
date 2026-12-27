#!/usr/bin/env bash
# Run each stage under a separate time limit. Leave all evidence in scratch.
set -euo pipefail
cd "$(dirname "$0")"
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
julia=$HOME/.local/opt/julia-1.14.0-rc1/bin/julia
antt=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
out=$(mktemp -d "${EVAL_WORK:?}/round2-XXXXXX")
echo "$out"
export TMPDIR="$out"
flags=(-O1 --startup-file=no --threads=1 -C x86-64)
nice -n 19 timeout 110 "$julia" "${flags[@]}" draw.jl "$out" | tee "$out/counts.txt"
for f in lot.tsv population.tsv counts.txt; do cmp "$f" "$out/$f"; done
export NESTED_CALLS="$out/nested.tsv"
nice -n 19 timeout 110 "$julia" "${flags[@]}" paths.jl "$NESTED_CALLS" | tee "$out/paths"
for version in "$julia" "$HOME/.local/opt/julia-1.14.0-rc2/bin/julia"; do
    nice -n 19 timeout 35 "$version" "${flags[@]}" boundary.jl
done
bash trial.sh 1 3 8 9 12 17 10 14 16 19 | tee "$out/trial"
here=$PWD
cd "$(head -1 "$out/trial")"
nice -n 19 timeout 110 "$antt" check --no-cache -j 2 --process-memory 4GiB src
bash "$here/summary.sh"
