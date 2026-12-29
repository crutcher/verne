#!/bin/sh
# Each process checks one stored pair in one direction and exits.
set -eu
cd "$(dirname "$0")"
folder=$1
i=$2
julia=${JULIA:-julia}
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
for direction in ab ba
do
    answer=$(timeout 12s "$julia" -O1 --startup-file=no --threads=1 --compiled-modules=existing --compile=min \
        query.jl "$folder/pairs.tsv" "$i" "$direction")
    case "$answer" in true|false) ;; *) exit 1 ;; esac
    printf '%s\t%s\t%s\n' "$i" "$direction" "$answer"
done > "$folder/answer.$i"
