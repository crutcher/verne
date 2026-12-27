#!/usr/bin/env bash
# Run from this worktree. The temporary directory holds only this capture.
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d "${EVAL_WORK:?set EVAL_WORK to a scratch directory}/capture.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
export OPENBLAS_NUM_THREADS=1
julia=("${JULIA:-$HOME/.local/opt/julia-1.14.0-rc2/bin/julia}" -O1 --startup-file=no --threads=1)
./antt.sh check --no-cache src
timeout 45 "${julia[@]}" --compiled-modules=existing exceptions.jl "$work"
for file in METHODS LIBRARY PRINTED; do cmp "$work/$file.tsv" "./$file.tsv"; done
timeout 30 bun verify.ts "$work/errors.tsv"
timeout 30 "${julia[@]}" clients.jl
# Record both paths. Do not turn a difference between them into a required outcome.
for mode in early late; do timeout 30 "${julia[@]}" order.jl "$mode"; done
timeout 30 bun survey.ts
