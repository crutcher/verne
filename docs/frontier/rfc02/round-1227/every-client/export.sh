#!/usr/bin/env bash
# Two client probes for the same methods. Keep images in the scratch folder.
set -euo pipefail
cd "$(dirname "$0")"
out=${1:?give a new scratch directory}
mkdir -p "$out"
cp calls.jl "$out/calls.jl"
head -n 3 calls.jl > "$out/single.jl"
echo 't001() = via(false)' >> "$out/single.jl"
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1 JULIA_PKG_OFFLINE=true
exporter=../../definition/tools/export.jl
julia=${JULIA_RC1:-$HOME/.local/opt/julia-1.14.0-rc1/bin/julia}
for source in single calls; do
    timeout -k 1 110s "$julia" -O1 --startup-file=no --threads=1 -C x86-64 "$exporter" --batch "$out/$source.jl" "$out"
done
