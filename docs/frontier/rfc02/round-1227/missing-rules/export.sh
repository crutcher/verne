#!/bin/bash
# Prepare one batch of new test inputs. Keep the export separate from the reference runs.
set -eu
name=$1
: "${EVAL_WORK:?expected a scratch directory}"
dir="$EVAL_WORK/$name"
mkdir "$dir"
cp "docs/frontier/rfc02/round-1227/missing-rules/cases/$name.jl" "$dir/"
cd "$dir"
export OPENBLAS_NUM_THREADS=1
timeout 220s "${JULIA:-$HOME/.local/opt/julia-1.14.0-rc2/bin/julia}" -O1 --startup-file=no --threads=1 -C x86-64 \
  "$EVAL_WORK/definition/tools/export.jl" --batch "$name.jl" . >export.log 2>&1
head -1 export.log
grep -q '20 calls, 0 throws, 0 programs left out' export.log
