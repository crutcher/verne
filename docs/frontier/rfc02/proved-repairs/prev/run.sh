#!/usr/bin/env bash
# Export the two images into a fresh directory and check all the proofs.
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
rc2=ca0c5c992f978e223b91217c95ee1c758f5b1eba
mkdir -p "$EVAL_WORK/prev"
run=$(mktemp -d "$EVAL_WORK/prev/replay.XXXXXXXX")
echo "Working in $run"
export DEFINITION=$run/definition
mkdir -p "$run/prev/src" "$DEFINITION"
cp -R "$doc/definition"/{src,tools,prelude} "$DEFINITION/"
# Allow a local build of rc2. The source and exported image must still match.
sed -i 's/^VERSION in .*/occursin(r"^1\\.14\\.0-rc2(\\.[0-9]+)?$", string(VERSION)) || error("expected an rc2 build")/' "$DEFINITION/tools/export.jl"
cd "$run/prev"
git -C "$tree" show "$rc2:base/intfuncs.jl" | sed -n '/^function prevpow(/,/^end$/p' > rc2.jl
julia=("$bin" -O1 --startup-file=no --threads=1)
runtime=$("${julia[@]}" -e 'print(Base.GIT_VERSION_INFO.commit)')
echo "Built Julia $runtime"
git -C "$tree" show "$repair:base/intfuncs.jl" > repair.jl
git -C "$tree" show "$runtime:base/intfuncs.jl" | cmp - repair.jl
"${julia[@]}" "$here/export.jl" src/Previous.antt
"${julia[@]}" "$here/export.jl" src/Old.antt rc2.jl
for variant in Previous Old; do
    sed -n '/^abbrev prevpow‹/,/^$/p' "src/$variant.antt" > "$variant.method"
done
sha256sum --check <<'HASHES'
22bf744382066e8dc451695509d459a0f981bcb129081e987c587607b18da15f  rc2.jl
e292b58d572619563c75281ea455c86a557f6b5514064023d1857b69f1239597  Previous.method
3a8d23b62f7680210b87dc5afa1e50a9c7c7e57c63a0efb34451f8b91f4e1b03  Old.method
efc756bf0d923657530cd192ad49acfe81580d078376fba7dd07a99fdb22b377  src/Previous.antt
79658487fcafa2da98d489dc9b63328ae0e5aae4088d4567bd71bfd88016da13  src/Old.antt
HASHES

source "$here/project.sh"
cp "$here"/src/*.antt src/
"$antt" check ${CHECK_CACHE---no-cache} -j 1 --process-memory 3900MiB --step-limit 150000000 src
