#!/usr/bin/env bash
# Assemble a private project without changing the sibling projects.
set -euo pipefail
cd "$(dirname "$0")"
main=$(cd "$(git rev-parse --path-format=absolute --git-common-dir)/.." && pwd)
rattle=${RATTLE:-$main/../rattle}
lib=$(cd "$rattle/antt/lib" && pwd)
logic=$(cd "$rattle/rattle/logic/semantics" && pwd)
antt=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
scratch=$(cd "${EVAL_WORK:?set EVAL_WORK to a scratch folder}" && pwd)
work=$(mktemp -d "$scratch/redefine.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
mounts=""
mount_project() {
    local name=$1 source=$2
    mkdir -p "$work/$name/src"
    if [[ -d $source ]]; then
        cp -R "$source"/. "$work/$name/src"
    else
        cp "$source" "$work/$name/src/"
        printf 'pub mod %s\n' "$(basename "$source" .antt)" > "$work/$name/src/Lib.antt"
    fi
    printf '{"name":"%s","mounts":{%s"std":"%s","native":"%s/native","text":"%s/native-text","RattleIeee":"%s/ieee","RattleIntegers":"%s/integers"},"native-extensions":["nat","char","string"]}\n' \
        "$name" "$mounts" "$lib" "$lib" "$lib" "$logic" "$logic" > "$work/$name/antt-project.json"
    mounts+="\"$name\":\"$work/$name\","
}
mount_project julia ../definition/src
mount_project choosing ../choosing/src
mount_project basis ../stackless/basis/src/Prefix.antt
mount_project jump ../jump/specs/Interface.antt
mount_project hot bench/specs
mount_project redefine src
cd "$work/redefine"
if [[ ${1:-} == nf ]]; then
    shift
    nice -n 19 "$antt" nf -j 2 --process-memory 4GiB "$@"
    exit
fi
if [[ $# == 0 ]]; then set -- src; fi
nice -n 19 "$antt" check -j 2 --process-memory 4GiB "$@"
