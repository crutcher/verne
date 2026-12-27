#!/bin/sh
# Each process checks one stored pair in one direction and exits.
set -eu
cd "$(dirname "$0")"
folder=$1
first=$2
last=$3
julia=${JULIA:-${JULIAS:-/opt}/julia-1.14.0-rc2/bin/julia}
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
for i in $(seq "$first" "$last")
do
    for direction in ab ba
    do
        answer=$(timeout 12s "$julia" -O1 --startup-file=no --threads=1 --compile=min \
            query.jl "$folder/pairs.tsv" "$i" "$direction")
        case "$answer" in true|false) ;; *) exit 1 ;; esac
        printf '%s\t%s\t%s\n' "$i" "$direction" "$answer"
    done
done
