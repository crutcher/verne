#!/usr/bin/env bash
# The checker and Julia share two CPUs. No package installation is needed.
set -euo pipefail
cd "$(dirname "$0")"
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
export ANTT=${ANTT:-antt}
JULIA=${JULIA:-${JULIAS:-/opt}/julia-1.14.0-rc2/bin/julia}
exec nice -n 19 taskset -c "${CPUS:-0,1}" timeout 270 "$JULIA" -O1 --startup-file=no --threads=1 run.jl "$@"
