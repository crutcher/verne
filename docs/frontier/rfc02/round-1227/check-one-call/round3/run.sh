#!/usr/bin/env bash
# The type identity challenge uses its own image, outside the frozen draw.
set -euo pipefail
cd "$(dirname "$0")"
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
work=$(mktemp -d "${EVAL_WORK:?}/round3-XXXXXX")
export TMPDIR="$work"
for v in rc1 rc2; do
    j="$HOME/.local/opt/julia-1.14.0-$v/bin/julia"
    flags=(-O1 --startup-file=no --threads=1 -C x86-64)
    nice -n 19 timeout 40 "$j" "${flags[@]}" identity.jl
    nice -n 19 timeout 40 "$j" "${flags[@]}" --compile=min identity.jl
done
bash trial.sh | tee "$work/trial"
bash ../round2/run.sh
cd "$(head -1 "$work/trial")"
nice -n 19 timeout 110 "${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}" check --no-cache -j 2 --process-memory 4GiB src
