#!/usr/bin/env bash
# Run in a scratch directory, keeping both complete images and lowered bodies.
set -euo pipefail
cd "$(dirname "$0")"
rfc=$(cd ../.. && pwd)
export DEFINITION=$rfc/definition
export OPENBLAS_NUM_THREADS=1
julia=("$JULIA_BIN" -O1 --startup-file=no --threads=1)
work=$(mktemp -d "${EVAL_WORK:?}/reverse.XXXXXXXX")
printf 'Images and lowered code in %s\n' "$work"

current=f749cbccfe3913bcc24a7c57be4dc5479af019fb
tag=ca0c5c992f978e223b91217c95ee1c758f5b1eba
built=$("${julia[@]}" -e 'print(Base.GIT_VERSION_INFO.commit)')
printf 'Julia build %s\n' "$built"
[[ "$built" == "$current" ]]
git -C "$JULIA_TREE" show "$current:base/range.jl" > "$work/build.jl"
git -C "$JULIA_TREE" show "$tag:base/range.jl" > "$work/tag.jl"
(cd "$work" && sha256sum --check) <<'SOURCES'
f35e4ac310dccc45de92e045f285ee91c11a0d004518d27a2bd1f329e5c22aa0  build.jl
3be55f7072628618c72e0a3bdbaad2ccdffeb5db37d7fbdab3aa77f7aa45f8ff  tag.jl
SOURCES

mkdir "$work/src" "$work/julia"
cp "$rfc"/unknown-base/src/{Save,Discover}.antt ../next/src/{Replay,Select,History}.antt src/*.antt "$work/src/"
cp -R "$DEFINITION/src" "$work/julia/src"
lib=$RATTLE/antt/lib
sem=$RATTLE/rattle/logic/semantics
project() {
    printf '{"name":"%s","mounts":{%s"std":"%s","native":"%s/native","text":"%s/native-text","RattleIeee":"%s/ieee","RattleIntegers":"%s/integers"},"native-extensions":["nat","char","string"]}\n' \
        "$1" "$2" "$lib" "$lib" "$lib" "$sem" "$sem"
}
project julia "" > "$work/julia/antt-project.json"
project openbase "\"julia\":\"$work/julia\"," > "$work/antt-project.json"

export_method() {
    local name=$1 id=$2 digest
    shift 2
    "${julia[@]}" export.jl "$work/src/$name.antt" "$@"
    digest=$(sha256sum "$work/src/$name.antt.lowered" | cut -d' ' -f1)
    grep -A1 -Fx -- "-- $id" src/Calls.antt | grep -Fx -- "-- $digest"
}
export_method New "$current"
export_method Old "$tag" "$work/tag.jl"
cd "$work"
printf 'pub mod %s\n' Save Discover Replay History Select New Old Words Calls Routes Construct Runs Expression Repair Guides > src/Lib.antt
sha256sum --check <<'HASHES'
a57544351cf8ecf974cafcf2b2a67646d1145360e81c1bac40204443e7a8f6e8  src/New.antt
9c444ab47e73501fbe548e4342bf5bd8ac1b81333cc671703eaf1c7c0d7a4df5  src/Old.antt
HASHES
"$ANTT" check ${CHECK_CACHE---no-cache} -j 1 --process-memory 3500MiB src
