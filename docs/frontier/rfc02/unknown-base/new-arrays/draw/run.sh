#!/usr/bin/env bash
# The search for a blind draw of loops that fill a new vector, by the rule of DRAW.md. It found too few. Everything is written in a new
# folder under $WORK, or where mktemp puts it.
#
#     new-arrays/draw/run.sh [--keep]
set -euo pipefail
keep=no
for option do
  case "$option" in
    --keep) keep=yes ;;
    *) echo "usage: $0 [--keep]" >&2; exit 2 ;;
  esac
done
source "$(dirname "$0")/../../prepare.sh"
export ARRAYS=$PWD/arrays OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
here=$PWD/new-arrays/draw
julia=(nice -n 19 "${julia[@]}")
cd "$dir"
for first in 1 4; do
  pids=()
  for ((part = first; part < first + 3; part++)); do "${julia[@]}" "$here/screen.jl" 6 "$part" > "log$part" 2>&1 & pids+=("$!"); done
  for pid in "${pids[@]}"; do wait "$pid" || { tail -n 3 log*; exit 1; }; done
done
"${julia[@]}" "$here/screen.jl" 6
cat summary
cmp "$here/summary.txt" summary
