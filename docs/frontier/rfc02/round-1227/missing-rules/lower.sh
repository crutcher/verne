#!/bin/bash
# Export one documentation example in its own directory. A failed export
# is a result in its own right. Never use a partial image as a full run.
set -eu
id=$1
src="${IMAGES:-/opt/verne-yardstick/images}/all442/in/$id.in"
dir="$EVAL_WORK/prep/$id"
yard="$PWD/docs/frontier/rfc02/yardstick"
mkdir -p "$EVAL_WORK/fresh" "$EVAL_WORK/prep"
mkdir "$dir"
cd "$dir"
export OPENBLAS_NUM_THREADS=1 PATIENCE=20000000
julia=("${JULIA:-$HOME/.local/opt/julia-1.14.0-rc2/bin/julia}" -O1 --startup-file=no --threads=1 -C x86-64)
timeout 50s "${julia[@]}" "$yard/lower.jl" --docs "$src" "$id.jls" >lower.log 2>&1
if grep '^CANT' lower.log; then exit 1; fi
sed "s|@DOCS@|true|g;s|@PATH@|\"$id.jls\"|g" "$yard/wrapped.jl" > "$id.jl"
timeout 220s "${julia[@]}" "$EVAL_WORK/definition/tools/export.jl" --batch "$id.jl" . >export.log 2>&1
head -1 export.log
grep -q '1 calls, 0 throws, 0 programs left out' export.log
cp "${id}Image.antt" "$EVAL_WORK/fresh/"
