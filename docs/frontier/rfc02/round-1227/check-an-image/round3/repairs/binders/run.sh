#!/bin/bash
# Export a fresh image twice, changing only the exporter in scratch.
set -euo pipefail
cd "$(dirname "$0")/../../../../../../../.."
source docs/frontier/rfc02/round-1227/check-an-image/env.sh
root=$own/round3/repairs/binders
work=$(mktemp -d "$work/binders.XXXXXX")
echo "Project in $work"
mkdir "$work/src"
cp -R "$def" "$work/definition"
rattle=${RATTLE:-/opt/rattle}
lib=$rattle/antt/lib
logic=$rattle/rattle/logic/semantics
cat >"$work/antt-project.json" <<JSON
{"name":"own","mounts":{"julia":"$def","std":"$lib","native":"$lib/native","text":"$lib/native-text","RattleIeee":"$logic/ieee","RattleIntegers":"$logic/integers"},"native-extensions":["nat","char","string"]}
JSON
cp "$own/src/Gate.antt" "$root/Probe.antt" "$work/src/"
printf 'pub mod Gate\npub mod BindersImage\npub mod Probe\n' >"$work/src/Lib.antt"
proof() {
    local command=$1
    shift
    (cd "$work" && timeout 110s nice -n 19 "$antt" "$command" -j 1 --process-memory 1400MiB "$@")
}
echo 'Expect the unpatched export to join both pairs of binders and take the wrong branch.'
fresh=$(julia_rc "$root/fresh.jl")
printf 'Live variables %s\n' "$fresh"
for stage in before after; do
    if [[ $stage == after ]]; then
        echo 'Expect the repair to preserve aliases, distinguish separate binders and recover the branch.'
        (cd "$work/definition" && git apply -p5 "$root/export.patch")
    fi
    julia_rc "$work/definition/tools/export.jl" --batch "$root/binders.jl" "$work/src"
    answer=$(proof nf --whole src/Probe.antt observed)
    printf '%s %s\n' "$stage" "$answer"
    if [[ $stage == before ]]; then
        [[ $answer == '1 ∷ 1 ∷ 1 ∷ 1 ∷ 1 ∷ 1 ∷ 1 ∷ []' ]]
        mv "$work/src/BindersImage.antt" "$work/before.antt"
    else
        [[ $answer == "$fresh" ]]
    fi
done
cp "$root/Check.antt" "$work/src/"
echo 'pub mod Check' >>"$work/src/Lib.antt"
proof check "$@" src
