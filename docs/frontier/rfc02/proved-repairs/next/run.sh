#!/usr/bin/env bash
# Regenerate the three finite images. All generated material goes in WORK.
set -euo pipefail
cd "$(dirname "$0")"
here=$PWD
root=$(cd ../.. && pwd)
rfc=$root
export DEFINITION=$rfc/definition
repo=$JULIA_TREE
export OPENBLAS_NUM_THREADS=1
julia=("${JULIA_BIN:-$repo/usr/bin/julia}" -O1 --startup-file=no --threads=1)
antt=$ANTT
work=$(mktemp -d "${EVAL_WORK:?set EVAL_WORK}/pow.XXXXXXXX")
printf 'Images and lowered code in %s\n' "$work"
mkdir "$work/src"
cp "$rfc"/unknown-base/src/{Save,Code}.antt src/*.antt "$work/src/"
rattle=$RATTLE
lib=$rattle/antt/lib
sem=$rattle/rattle/logic/semantics
mkdir "$work/julia"
cp -R "$DEFINITION/src" "$work/julia/src"
project() {
    printf '{"name":"%s","mounts":{%s"std":"%s","native":"%s/native","text":"%s/native-text","RattleIeee":"%s/ieee","RattleIntegers":"%s/integers"},"native-extensions":["nat","char","string"]}\n' \
        "$1" "$2" "$lib" "$lib" "$lib" "$sem" "$sem"
}
project julia "" > "$work/julia/antt-project.json"
project openbase "\"julia\":\"$work/julia\"," > "$work/antt-project.json"

current=f749cbccfe3913bcc24a7c57be4dc5479af019fb
built=$("${julia[@]}" -e 'print(Base.GIT_VERSION_INFO.commit)')
printf "Julia build %s\n" "$built"
git -C "$repo" diff --exit-code "$current" "$built" -- base/intfuncs.jl
export_method() {
    local name=$1 id=$2
    local -a historical=()
    git -C "$repo" show "$id:base/intfuncs.jl" > "$work/$name.jl"
    if [[ "$id" != "$current" ]]; then
        historical+=("$work/$name.jl")
        diff <(grep -E '^_nextpow2\(x::(Integer|Unsigned)\)' "$work/$name.jl") \
             <(grep -E '^_nextpow2\(x::(Integer|Unsigned)\)' "$work/Latest.jl")
    fi
    "${julia[@]}" export.jl "$work/src/$name.antt" "${historical[@]}"
    local digest
    digest=$(sha256sum "$work/src/$name.antt.lowered" | cut -d' ' -f1)
    grep -A1 -Fx -- "-- $id" src/Runs.antt | grep -Fx -- "-- $digest"
}
export_method Latest "$current"
export_method First 383c4781216dfd9d40d4617bcaa9c548e3eee68c
export_method Rc2 ca0c5c992f978e223b91217c95ee1c758f5b1eba

cd "$work"
printf 'pub mod %s\n' Code Save Replay History Select Rc2 First Latest Route Runs Least Repair Guides > src/Lib.antt
sha256sum --check <<'HASHES'
83473e9d4c3fd709dc44502c06d91fb5f16f91fecfd84d97369206ba39e0a4bf  src/Latest.antt
760c7af60a0da67ae651aa0b073621db61c76a29c4bd02c31b1d4d37416bdb6d  src/First.antt
cb853d922cd0b6e96a3abd72a3c11d11d965e2829b7a7b56f38d061f18b41ccb  src/Rc2.antt
HASHES
"$antt" check ${CHECK_CACHE---no-cache} -j 1 --process-memory 4GiB src
