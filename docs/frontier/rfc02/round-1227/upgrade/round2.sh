#!/usr/bin/env bash
# Compare first, then check the theorem. Each row gets a fresh Julia.
set -euo pipefail
cd "$(dirname "$0")"
export OPENBLAS_NUM_THREADS=1 ANTT_JOBS=1
julia=${JULIA:-$HOME/.local/opt/julia-1.14.0-rc2/bin/julia}
trial() {
    timeout 20s "$julia" -O1 --startup-file=no --threads=1 look.jl "$@" "$order"
}
echo 'order prior unrelated side method_worlds old direct side new left right direct'
for order in ABC ACB; do
    trial cold  Int8 L
    trial cold  Int  L
    trial other Int  L
    trial call  Int  L
    trial which Int8 L
    trial which Int  L
    trial which Int  R
    trial skip  Int  L
done
./antt.sh check --no-cache src/Cycle.antt
