#!/bin/bash
# Check all modules against the sibling sources, even in a fresh checkout.
set -euo pipefail
if [[ -n ${EVAL_WORK:-} ]]; then EVAL_WORK=$(cd "$EVAL_WORK" && pwd); export EVAL_WORK; fi
if [[ -n ${RATTLE:-} ]]; then RATTLE=$(cd "$RATTLE" && pwd); fi
if [[ ${ANTT:-} == */* ]]; then ANTT=$(realpath "$ANTT"); fi
cd "$(dirname "$0")"
here=$PWD
all=false
if [[ $# == 1 && $1 == --all ]]; then all=true; shift; fi
if [[ -z ${RATTLE:-} ]]; then
  main=$(cd "$(git rev-parse --path-format=absolute --git-common-dir)/.." && pwd)
  RATTLE=$main/../rattle
fi
lib=$(cd "$RATTLE/antt/lib" && pwd)
logic=$(cd "$RATTLE/rattle/logic/semantics" && pwd)
antt=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
work=$(mktemp -d "${EVAL_WORK:-$here}/index.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
mount() {
  local name=$1 dir=$2 extra=$3
  mkdir "$work/$name"
  cp -R "$dir/src" "$work/$name/src"
  printf '{"name":"%s","mounts":{%s"std":"%s","native":"%s/native","text":"%s/native-text","RattleIeee":"%s/ieee","RattleIntegers":"%s/integers"},"native-extensions":["nat","char","string"]}\n' \
    "$name" "$extra" "$lib" "$lib" "$lib" "$logic" "$logic" > "$work/$name/antt-project.json"
}
mount julia "$here/../definition" ''
mount choosing "$here/../choosing" "\"julia\":\"$work/julia\","
mount index "$here" "\"julia\":\"$work/julia\",\"choosing\":\"$work/choosing\","
cd "$work/index"
if [[ $# == 0 ]]; then set -- --no-cache src; fi
nice -n 19 "$antt" check -j 2 --process-memory 4GiB "$@"
if $all; then RATTLE="$RATTLE" nice -n 19 "$here/borrowed/check.sh"; fi
