#!/bin/sh
# Each definition order gets a new process. No package installation is needed.
set -eu
cd "$(dirname "$0")"
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1

compare() {
    printf '\n%s\n' "$1"
    julia=$2
    timeout 30 "$julia" -O1 --startup-file=no --threads=1 probe.jl default
    for order in types-first values-first
    do
        timeout 30 "$julia" -O1 --startup-file=no --threads=1 overlap.jl "$order"
        timeout 30 "$julia" -O1 --startup-file=no --threads=1 other.jl "$order"
    done
    timeout 30 "$julia" -O1 --startup-file=no --threads=1 --compile=min identity.jl min
}

compare rc2 "${JULIA:-julia}"
if [ -n "${JULIA110:-}" ]; then compare 1.10 "$JULIA110"; fi
