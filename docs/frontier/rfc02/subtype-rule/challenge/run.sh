#!/bin/sh
# Run each small program in a fresh process to avoid sharing method caches.
set -eu
cd "$(dirname "$0")"
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
compare() {
    build=$1
    j=$2
    for p in forced swap bridge tuplelower lower instances tail smaller free places range relax show selector vect
    do
        printf '\n%s %s\n' "$build" "$p"
        timeout 30 "$j" -O1 --startup-file=no --threads=1 "$p.jl"
    done
    for order in ad da
    do
        timeout 30 "$j" -O1 --startup-file=no --threads=1 union.jl "$order"
    done
}
compare rc2 "${JULIA:-julia}"
if [ -n "${JULIA110:-}" ]; then compare 1.10 "$JULIA110"; fi
