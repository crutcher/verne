#!/usr/bin/env bash
# Use a fresh directory. Never write into the archive or the definition.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cd "$here/../../../.."
root=$(mktemp -d "${EVAL_WORK:-/tmp}/roster.XXXXXXXX")
echo "Working in $root"
archive=${YARDSTICK:-$HOME/src/crutcher/verne-yardstick}
rev=4b7c7dfe598efba5f9cb11622cf0b4d3411423b1
r=docs/frontier/rfc02
def=$root/$r/definition
yard=$root/$r/yardstick
git archive "$rev" "$r/definition"/{src,tools,prelude,table.tsv} \
    "$r/yardstick"/{lower.jl,lowering.jl,macros.jl,wrapped.jl} | tar -x -C "$root"
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1 UNTIL_UNWRITTEN=1
julia1() {
    "${JULIA:-$HOME/.local/opt/julia-1.14.0-rc1/bin/julia}" -O1 --startup-file=no --threads=1 -C x86-64 "$@"
}
source "$here/project.sh"
source "$here/export.sh"
julia1 -e '@assert VERSION == v"1.14.0-rc1" && Sys.ARCH == :x86_64'
julia1 "$here/distinguish.jl"
julia1 "$here/kinds.jl" > "$root/kinds.tsv"
julia1 "$here/slots.jl" > "$root/slots.tsv"
source "$here/sample.sh"
for id in D0745 D0869; do
    grep -q "t001: over 1000000 steps" "$root/$id.log"
done
cd "$root"
julia1 "$here/grid.jl"
mkdir Reduced Listed
cp "$here/listed.jl" Listed/Listed.jl
cp "$here/reduced.jl" Reduced/Reduced.jl
for id in Sparse Full Reduced Listed; do
    export_image "$id" > "$id.log" 2>&1
done
source "$here/score.sh"
source "$here/borrow.sh"
"$checker" check -j 2 --process-memory 6GiB "$@" src
for table in draw census additional reduced listed slots kinds; do
    diff -u "$here/$table.tsv" "$table.tsv"
done
julia1 "$here/totals.jl" census.tsv
