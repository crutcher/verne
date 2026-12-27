#!/usr/bin/env bash
set -euo pipefail
if (( $# > 1 )); then echo "usage: run.sh [example.jl]" >&2; exit 2; fi
if (( $# == 1 )); then set -- "$(realpath "$1")"; fi
cd "$(dirname "$0")"
base=$(realpath ../../)
work=$(mktemp -d "${EVAL_WORK:?set EVAL_WORK to a scratch directory}/check-XXXXXX")
echo "$work"
rattle=${RATTLE:-/opt/rattle}
lib=$rattle/antt/lib
logic=$rattle/rattle/logic
antt=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
rc1=$HOME/.local/opt/julia-1.14.0-rc1/bin/julia
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
mkdir "$work"/{julia,unknown,src}
cp -R "$base/definition/src" "$work/julia/src"
cp -R "$base/unknown-inputs/src" "$work/unknown/src"
project() {
    printf '{"name":"%s","mounts":{%s"std":"%s","native":"%s/native","text":"%s/native-text","RattleIeee":"%s/semantics/ieee","RattleIntegers":"%s/semantics/integers","RattleSep":"%s/sep"},"native-extensions":["nat","char","string"]}\n' "$1" "$2" "$lib" "$lib" "$lib" "$logic" "$logic" "$logic"
}
project julia '' > "$work/julia/antt-project.json"
project unknown "\"julia\":\"$work/julia\"," > "$work/unknown/antt-project.json"
project own "\"julia\":\"$work/julia\",\"unknown\":\"$work/unknown\"," > "$work/antt-project.json"
cp src/*.antt "$work/src/"
nice -n 19 timeout 235 "$rc1" -O1 --startup-file=no --threads=1 -C x86-64 emit.jl "$work" "$antt" "$@"
for julia in "$rc1" "$HOME/.local/opt/julia-1.14.0-rc2/bin/julia"; do
    echo "Default compilation"
    nice -n 19 timeout 20 "$julia" -O1 --startup-file=no --threads=1 -C x86-64 boundary.jl
    echo "Minimal compilation"
    nice -n 19 timeout 20 "$julia" -O1 --startup-file=no --threads=1 -C x86-64 --compile=min boundary.jl
done
