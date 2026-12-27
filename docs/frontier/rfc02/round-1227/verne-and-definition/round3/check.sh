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
julia_one "$here/export.jl" "$work"
cp "$def/from-text/src/Open.antt" "$here/../src/File.antt" "$here"/*.antt src/
# Use only the existing step observers, with their original imports.
sed '/^-- What is left/,$d' "$def/unknown-inputs/src/Reads.antt" >src/Reads.antt
sed -n '/^abbrev pub after_value :/,/^after_value s v =/p;/^abbrev pub peeled :/,/^next_verb s =/p' \
    "$def/unknown-inputs/src/Reads.antt" >>src/Reads.antt
printf 'pub mod %s\n' Cases Reads Observe Cuts Open File Target Match >src/Lib.antt
if [[ ${LEARN:-0} == 1 ]]; then
    echo 'pub mod Survey' >> src/Lib.antt
    bun "$here/explore.ts"
else
    cp "$here/trees.json" .
fi
if [[ $# == 0 ]]; then set -- D0012 D0617 D0512 D0751 D0752 D0625 D0623 D0753 Control; fi
printf 'pub mod %s\n' "$@" >>src/Lib.antt
bun "$here/prove.ts" "$@"
bun "$here/binary.ts" "$@"
julia_one "$here/capacity.jl"
julia_one "$here/buckets.jl"
flags=()
if [[ ${FRESH:-0} == 1 ]]; then flags+=(--no-cache); fi
for item in "$@"; do
    if ! timeout -k 1 109s "$ANTT" check -j 1 --process-memory 4GiB "${flags[@]}" "src/$item.antt" >"$item.log" 2>&1; then
        head -c 1500 "$item.log"
        echo "Check of $item did not finish successfully"
        exit 1
    fi
    grep "src/$item.antt: .*admitted, 0 rejected, 0 with holes" "$item.log" | cut -d';' -f1
done
