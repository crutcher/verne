#!/usr/bin/env bash
# Run this with nice -n 19 and a single CPU. No builds or remote fetches.
set -euo pipefail
cd "$(dirname "$0")"
here=$PWD
def=$(realpath ../../../)
export GIT_NO_LAZY_FETCH=1 JULIA_NUM_GC_THREADS=1 JULIA_PKG_OFFLINE=true OPENBLAS_NUM_THREADS=1
export ANTT=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
export VERNE=${VERNE:-/opt/verne-yardstick/main-pace/verne-head}
julia=${JULIA_RC1:-$HOME/.local/opt/julia-1.14.0-rc1/bin/julia}
work=$(bun ../stage.ts --specs)
echo "Project in $work"
cd "$work"
mkdir src
function julia_one() {
    timeout -k 1 109s "$julia" -O1 --startup-file=no --threads=1 -C x86-64 "$@"
}
julia_one "$here/draw.jl" "${YARD:-/opt/verne-yardstick/corrected}" "$work/draw.tsv"
cmp draw.tsv "$here/lot.tsv"
julia_one "$here/export.jl" "$work"
cp "$def/from-text/src/Open.antt" "$here/../src/File.antt" "$here"/*.antt src/
# Use only the existing step observers, with their original imports.
sed '/^-- What is left/,$d' "$def/unknown-inputs/src/Reads.antt" >src/Reads.antt
sed -n '/^abbrev pub after_value :/,/^after_value s v =/p;/^abbrev pub peeled :/,/^next_verb s =/p' \
    "$def/unknown-inputs/src/Reads.antt" >>src/Reads.antt
printf 'pub mod %s\n' Cases Reads Observe Cuts Open File Target Match SetProbe Layout Bounds Place SetSample >src/Lib.antt
if [[ ${LEARN:-0} == 1 ]]; then
    echo 'pub mod Survey' >> src/Lib.antt
    bun "$here/explore.ts"
    bun "$here/save.ts" >ready.json
    mv ready.json trees.json
    cmp trees.json "$here/trees.json"
else
    cp "$here/trees.json" .
fi
if [[ $# == 0 ]]; then set -- D0012 D0617 D0512 D0751 D0752 D0625 D0623 D0753 D0750 Control; fi

bun "$here/prove.ts" "$@"
printf '%s\n' Layout Bounds Place SetSample >>check.list
bun "$here/binary.ts" "$@"
julia_one "$here/capacity.jl"
julia_one "$here/buckets.jl"
if [[ ${PROBE:-0} == 1 ]]; then
    timeout -k 1 100s "$ANTT" nf -j 1 --process-memory 3GiB src/SetProbe.antt probe >set-probe.raw
    wc -c set-probe.raw
    # A truncated normal form is a diagnostic only. Never feed it to a proof.
    if ! timeout -k 1 100s "$ANTT" nf -j 1 --process-memory 3GiB src/SetProbe.antt minimum >minimum.raw 2>minimum.err; then
        grep "normal form is over 1 MiB" minimum.err
    fi
fi
if [[ ${CHECK:-1} == 1 ]]; then exec bash "$here/verify.sh" "$work"; fi
