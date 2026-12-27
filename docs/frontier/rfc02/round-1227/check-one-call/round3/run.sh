#!/usr/bin/env bash
# Two images. Neither the new challenge nor the probes enter the draw.
set -euo pipefail
cd "$(dirname "$0")"
here=$PWD
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
work=$(mktemp -d "${EVAL_WORK:?}/round3-XXXXXX")
export TMPDIR="$work"
echo "$work"
antt=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
flags=(-O1 --startup-file=no --threads=1 -C x86-64)
rc1=$HOME/.local/opt/julia-1.14.0-rc1/bin/julia
for j in "$rc1" "$HOME/.local/opt/julia-1.14.0-rc2/bin/julia"; do
    nice -n 19 timeout 35 "$j" "${flags[@]}" identity.jl
    nice -n 19 timeout 35 "$j" "${flags[@]}" --compile=min identity.jl
    nice -n 19 timeout 35 "$j" "${flags[@]}" ../round2/boundary.jl
done
bash trial.sh | tee "$work/identity"

# Use the previous scripts unchanged. Add the new modules before the
# final cold check of the twenty callers.
cd ../round2
nice -n 19 timeout 110 "$rc1" "${flags[@]}" draw.jl "$work" | tee "$work/counts.txt"
for f in lot.tsv population.tsv counts.txt; do cmp "$f" "$work/$f"; done
export NESTED_CALLS="$work/nested.tsv"
nice -n 19 timeout 110 "$rc1" "${flags[@]}" paths.jl "$NESTED_CALLS" | tee "$work/paths"
bash trial.sh 1 3 8 9 12 17 10 14 16 19 | tee "$work/lot"
bash "$here/split.sh" "$(head -1 "$work/lot")"

for project in identity lot; do
    cd "$(head -1 "$work/$project")"
    nice -n 19 timeout 110 "$antt" check --no-cache -j 2 --process-memory 4GiB src
done
bash "$here/../round2/summary.sh"
