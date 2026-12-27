#!/usr/bin/env bash
# Mount the original sources like redefine/check.sh. Only our library is a check target.
set -euo pipefail
cd "$(dirname "$0")"
root=$(cd ../.. && pwd)
rfc=$root
rattle=${RATTLE:-$(git rev-parse --path-format=absolute --git-common-dir)/../../rattle}
lib=$(cd "$rattle/antt/lib" && pwd)
logic=$(cd "$rattle/rattle/logic/semantics" && pwd)
work=$(mktemp -d "${EVAL_WORK:?set EVAL_WORK to a scratch directory}/upgrade.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
mounts=""
project() {
    local name=$1
    mkdir "$work/$name"
    cp -R "$2" "$work/$name/src"
    printf '{"name":"%s","mounts":{%s"std":"%s","native":"%s/native","text":"%s/native-text","RattleIeee":"%s/ieee","RattleIntegers":"%s/integers"},"native-extensions":["nat","char","string"]}\n' \
        "$name" "$mounts" "$lib" "$lib" "$lib" "$logic" "$logic" > "$work/$name/antt-project.json"
    mounts+="\"$name\":\"$work/$name\","
}
project julia "$rfc/definition/src"
project choosing "$rfc/choosing/src"
project hot "$rfc/redefine/bench/specs"
project redefine "$rfc/redefine/src"
project own "$PWD/src"
if [[ -n ${UPGRADE_CHECKS:-} ]]; then
    cp "$UPGRADE_CHECKS" "$work/own/src/Checks.antt"
    echo "pub mod Checks" >> "$work/own/src/Lib.antt"
fi
cd "$work/own"
mode=$1
shift
nice -n 19 timeout -k 3s 115s "${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}" \
    "$mode" -j "${ANTT_JOBS:-2}" --process-memory 4GiB "$@"
