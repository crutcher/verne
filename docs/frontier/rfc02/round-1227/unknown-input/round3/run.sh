#!/usr/bin/env bash
# Work entirely in a disposable directory. No network or builds.
set -euo pipefail
if [[ ${1:-} != __pinned ]]; then
    exec nice -n 19 taskset -c "${CPUS:-0,1}" bash "$0" __pinned "$@"
fi
shift
cd "$(dirname "$0")"
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
julia=( "${JULIA:-${JULIAS:-/opt}/julia-1.14.0-rc1/bin/julia}" -O1 --startup-file=no --threads=1 )
antt=${ANTT:-antt}
keep=no
mode=(--no-cache)
for option do
    case "$option" in
        --warm) mode=() ;;
        --keep) keep=yes ;;
        *) echo "usage: $0 [--warm] [--keep]" >&2; exit 2 ;;
    esac
done
scratch=${EVAL_WORK:-/tmp/work}
mkdir -p "$scratch"
dir=$(mktemp -d "$scratch"/three.XXXXXXXX)
if [[ $keep == no ]]; then
    trap 'rm -rf -- "$dir"' EXIT
else
    echo "Kept in $dir"
fi
export DEFINITION="$dir/definition"
project="$dir/project"
mkdir -p "$project/src" "$DEFINITION"
repo=$(git rev-parse --show-toplevel)
pin=0837c29007a3af9de17777b4222609f1f9b90786
prefix=docs/frontier/rfc02
git -C "$repo" archive "$pin:$prefix/definition" | tar -xf - -C "$DEFINITION"
git -C "$repo" archive "$pin:$prefix/unknown-base" src/{Save,Discover,Deep,Code}.antt | tar -xf - -C "$project"
bash project.sh "$dir"
cp src/*.antt "$project/src/"
echo "Snapshot $pin with $(($(wc -l < "$DEFINITION/table.tsv") - 1)) primitive names"
echo 'Expect the committed draw. Any change to the sample invalidates the comparison.'
timeout 100 "${julia[@]}" trials.jl "$dir"
cmp draw.txt "$dir/draw.txt"
tail -n 10 "$dir/draw.txt"
echo 'Expect both images to export. Reject missing calls or disagreement.'
timeout 100 "${julia[@]}" export.jl "$project/src/Sample.antt"
timeout 100 "${julia[@]}" digits.jl "$project/src/Wrapper.antt"
test -s "$project/src/Wrapper.antt"
echo 'Expect eight direct certificates and one with guards. A stuck path or a mismatched trial fails.'
cd "$project"
timeout 105 "$antt" check -j 2 --process-memory 4GiB "${mode[@]}" src
