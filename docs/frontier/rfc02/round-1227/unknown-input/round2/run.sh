#!/usr/bin/env bash
# Keep the export, normal form and checker in one disposable directory.
set -euo pipefail
if [[ ${1:-} != __pinned ]]; then
    exec nice -n 19 taskset -c "${CPUS:-0,1}" bash "$0" __pinned "$@"
fi
shift
cd "$(dirname "$0")"
repo=$(git rev-parse --show-toplevel)
keep=no
flip=no
mode=(--no-cache)
for option do
    case "$option" in
        --warm) mode=() ;;
        --keep) keep=yes ;;
        --with-flip) flip=yes ;;
        *) echo "usage: $0 [--warm] [--keep] [--with-flip]" >&2; exit 2 ;;
    esac
done
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
antt=${ANTT:-antt}
julia=${JULIA:-${JULIAS:-/opt}/julia-1.14.0-rc1/bin/julia}
rattle=${RATTLE_ROOT:-/opt/rattle}
scratch=${EVAL_WORK:-/tmp/work}
mkdir -p "$scratch"
dir=$(mktemp -d "$scratch"/openbase.XXXXXXXX)
if [[ $keep == no ]]; then
    trap 'rm -rf -- "$dir"' EXIT
else
    echo "Kept in $dir"
fi
export DEFINITION="$dir/definition"
project="$dir/openbase"
mkdir -p "$DEFINITION" "$project/src"
# The desk branch lacks this directory. Get precisely the desk snapshot
# from the local Git object database. No checkout or network needed.
tree=208e1d704074c42a0d44bb28c28ed5f689c84df7
git -C "$repo" archive "$tree" src prelude/Prelude.jl tools/{export.jl,toy.jl,known.txt} table.tsv |
    tar -xf - -C "$DEFINITION"
echo "Definition $tree, $(($(wc -l < "$DEFINITION/table.tsv") - 1)) rows"
cp src/*.antt "$project/src/"
for package in julia openbase; do
    here="$DEFINITION"
    mount=''
    if [[ $package == openbase ]]; then
        here="$project"
        mount="\"julia\": \"$DEFINITION\","
    fi
    cat > "$here/antt-project.json" <<JSON
{"name": "$package", "mounts": {
  $mount
  "std": "$rattle/antt/lib", "native": "$rattle/antt/lib/native",
  "text": "$rattle/antt/lib/native-text",
  "RattleIeee": "$rattle/rattle/logic/semantics/ieee",
  "RattleIntegers": "$rattle/rattle/logic/semantics/integers"
}, "native-extensions": ["nat", "char", "string"]}
JSON
done
echo 'Expect both Base calls in one image. A missing or delegated call rules it out.'
timeout 105 "$julia" -O1 --startup-file=no --threads=1 image.jl "$project/src/Checked.antt"
if [[ $flip == yes ]]; then
    echo 'Expect native true then false and an exported claim of agreement on false.'
    echo 'If the initial value differs or the image returns false, this example fails.'
    timeout 105 "$julia" -O1 --startup-file=no --threads=1 flip/probe.jl
    mv "$DEFINITION/src/Flip.antt" "$project/src/"
    grep -F 'rc1 answers false' "$project/src/Flip.antt" | grep -F 'toy kernel answers the same'
    cp flip/Proof.antt "$project/src/"
    printf 'pub mod Flip\npub mod Proof\n' >> "$project/src/Lib.antt"
fi
cd "$project"
echo 'Expect three questions and four leaves. Reject a changed data file before checking its meaning.'
timeout 105 "$antt" nf -j 2 --shared --process-memory 4GiB src/Export.antt packed > printed.antt
cmp src/Saved.antt printed.antt
mv printed.antt src/Saved.antt
echo "Saved $(wc -c <src/Saved.antt) bytes"
grep '^packed =' src/Saved.antt
echo 'Expect exact replay, full states, the unique exception and 16 rc1 matches. Any open goal fails.'
timeout 105 "$antt" check -j 2 --process-memory 4GiB "${mode[@]}" src
