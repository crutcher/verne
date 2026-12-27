#!/usr/bin/env bash
# Run from any directory. Supply the patched checkout and optionally a Julia
# binary for before measurements. The audit always comes from the patched tree.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tree=$(cd "${1:-${EVAL_WORK:?Set EVAL_WORK or give the checkout path}/julia}" && pwd)
runner=${2:-"$tree/julia"}
checks=(--check)
if [[ $# -ge 2 ]]; then checks=(); fi
export JULIA_PKG_OFFLINE=true OPENBLAS_NUM_THREADS=1
flags=(-O1 --startup-file=no --threads=1 --compiled-modules=existing)
for mode in 0 1; do
    echo "JULIA_USE_FLISP_LOWERING=$mode"
    JULIA_USE_FLISP_LOWERING=$mode "$runner" "${flags[@]}" "$here/defaults.jl" "${checks[@]}"
done
"$runner" "${flags[@]}" "$here/views.jl" "${checks[@]}"
if [[ $# -lt 2 ]]; then
    "$runner" "${flags[@]}" --check-bounds=yes "$here/edges.jl" "$tree"
fi
"$runner" "${flags[@]}" "$here/reads.jl" "${checks[@]}"
"$runner" "${flags[@]}" --compile=min "$here/reads.jl" "${checks[@]}"
"$runner" "${flags[@]}" "$here/fields.jl" "$tree" "${checks[@]}"
