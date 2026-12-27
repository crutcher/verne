#!/usr/bin/env bash
# Repeat the examples and the eight-bit checks on a built Julia checkout.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tree=${1:-${EVAL_WORK:?Give a Julia checkout}/julia}
runner="$tree/julia"
export JULIA_PKG_OFFLINE=true OPENBLAS_NUM_THREADS=1
flags=(-O1 --startup-file=no --threads=1 --compiled-modules=existing)
run_julia() {
    timeout -k 5 115 "$runner" "${flags[@]}" "$@"
}
echo "Branch with the original prevpow"
run_julia "$here/previous.jl"
preview=${PREVPOW_SOURCE:-"$tree/../pr66160.jl"}
if [[ -f "$preview" ]]; then
    echo "Separate process with the upstream prevpow"
    run_julia "$here/previous.jl" "$preview"
else
    echo "Set PREVPOW_SOURCE to a copy of intfuncs.jl with the upstream patch to compare it."
fi
run_julia "$here/examples.jl"
for mode in 0 1; do
    echo "JULIA_USE_FLISP_LOWERING=$mode"
    JULIA_USE_FLISP_LOWERING=$mode run_julia "$here/bindings.jl"
done
run_julia "$here/powers.jl"
case "${2:-fast}" in
    fast) run_julia "$here/reductions.jl" ;;
    --complete)
        for type in Int8 UInt8; do
            start=0
            if [[ "$type" == Int8 ]]; then start=-128; fi
            for ((i=start; i<start+256; i+=32)); do
                run_julia "$here/reductions.jl" --complete "$type" "$i:$((i+31))"
            done
        done
        ;;
    *) echo "Expected a checkout path followed by optional --complete" >&2; exit 2 ;;
esac
