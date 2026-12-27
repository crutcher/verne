#!/usr/bin/env bash
# Runs in a copy of this folder, in a new one under $WORK or where mktemp puts it. --keep leaves it there.
set -euo pipefail
: "${RATTLE:?Set RATTLE to the checkout of Rattle}"
: "${ANTT:?Set ANTT to the proof checker, antt}"
: "${JULIA:?Set JULIA to the julia of 1.14.0-rc1 or 1.14.0-rc2}"
[[ $# == 0 || ( $# == 1 && $1 == --keep ) ]] || { echo "usage: $0 [--keep]" >&2; exit 2; }
RATTLE=$(cd "$RATTLE" && pwd)
export RATTLE ANTT OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
cd "$(dirname "$0")"
if [[ -n ${WORK:-} ]]; then mkdir -p "$WORK"; dir=$(mktemp -d "$(realpath "$WORK")/first.XXXXXXXX"); else dir=$(mktemp -d); fi
[[ $# == 1 ]] || trap 'rm -rf -- "$dir"' EXIT
mkdir "$dir/own" "$dir/generated"
cp -R ./*.jl cases src "$dir/own/"
cd "$dir/own"
printf '{"name":"own","mounts":{"std":"%s","native":"%s/native"},"native-extensions":["nat"]}\n' "$RATTLE/antt/lib" "$RATTLE/antt/lib" > antt-project.json
export EVAL_WORK=$dir/generated
nice -n 19 "$JULIA" -O1 --startup-file=no --threads=1 run.jl "$@"
