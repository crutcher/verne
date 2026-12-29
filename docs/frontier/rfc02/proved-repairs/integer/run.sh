#!/usr/bin/env bash
# Export the proposed Int64 method into a fresh directory and check all the proofs.
set -euo pipefail
level=$(ps -o ni= -p "$$")
[[ $level =~ ^[[:space:]]*-?[0-9]+[[:space:]]*$ ]] || exit 1
if (( level < 19 )); then
    exec nice -n 19 bash "$0" "$@"
fi
here=$(cd "$(dirname "$0")" && pwd)
doc=$(cd "$here/../.." && pwd)
tree=$JULIA_TREE
bin=${JULIA_BIN:-$tree/usr/bin/julia}
rattle=$RATTLE
antt=$ANTT
repair=f749cbccfe3913bcc24a7c57be4dc5479af019fb
mkdir -p "$EVAL_WORK/integer"
run=$(mktemp -d "$EVAL_WORK/integer/replay.XXXXXXXX")
echo "Working in $run"
export DEFINITION=$run/definition
mkdir -p "$run/prev/src" "$DEFINITION"
cp -R "$doc/definition"/{src,tools,prelude} "$DEFINITION/"
# Allow a local build of rc2. The source and exported image must still match.
sed -i 's/^VERSION in .*/occursin(r"^1\\.14\\.0-rc2(\\.[0-9]+)?$", string(VERSION)) || error("expected an rc2 build")/' "$DEFINITION/tools/export.jl"
cd "$run/prev"
julia=("$bin" -O1 --startup-file=no --threads=1)
runtime=$("${julia[@]}" -e 'print(Base.GIT_VERSION_INFO.commit)')
echo "Built Julia $runtime"
git -C "$tree" show "$repair:base/intfuncs.jl" > repair.jl
git -C "$tree" show "$runtime:base/intfuncs.jl" | cmp - repair.jl
"${julia[@]}" "$here/export.jl" src/Previous.antt
sed -n '/^abbrev prevpow‹prevpow/,/^$/p' src/Previous.antt > candidate.method
cp "$here/prevpow.jl" .
sed -n 's/^-- \([0-9a-f]\{64\}  .*\)$/\1/p' "$here/src/Complete.antt" > hashes
[[ $(wc -l < hashes) == 3 ]]
sha256sum --check < hashes
source "$here/../prev/project.sh"
cp "$here"/../prev/src/{Powers,Binary}.antt "$here"/src/*.antt src/
"$antt" check ${CHECK_CACHE---no-cache} -j 1 --process-memory 3900MiB --step-limit 150000000 src
JULIA_DEPOT_PATH="$run/depot:" "${julia[@]}" --compiled-modules=existing "$here/base-tests.jl"
