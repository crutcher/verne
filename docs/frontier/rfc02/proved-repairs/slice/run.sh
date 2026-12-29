#!/usr/bin/env bash
# Build the two libraries in a fresh directory and verify the exported statements.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
export DEFINITION=$(cd "$here/../../definition" && pwd)
root=${EVAL_WORK:?}/slice
mkdir -p "$root"
dir=$(mktemp -d "$root/replay.XXXXXXXX")
echo "Building the slice proofs in $dir"
cd "$dir"
mkdir src julia
old=6acab23bbf5f354eb7fcb8d50fc973cece02105c
build=f749cbccfe3913bcc24a7c57be4dc5479af019fb
test "$(git -C "$JULIA_TREE" rev-parse "$build^")" = "$old"
git -C "$JULIA_TREE" show "$old:base/range.jl" > old.jl
git -C "$JULIA_TREE" show "$build:base/range.jl" > repair.jl
"$JULIA_BIN" -O1 --startup-file=no --threads=1 "$here/inspect.jl"
"$JULIA_BIN" -O1 --startup-file=no --threads=1 "$here/boundary.jl"
sha256sum ./*.stmt src/BaseImage.antt old.jl repair.jl
sed -n 's/^-- \([0-9a-f]\{64\}  .*\)$/\1/p' "$here/src/Claims.antt" | cmp - "$here/hashes"
sha256sum --check < "$here/hashes"
cp -R "$DEFINITION/src" julia/
cat > julia/antt-project.json <<JSON
{
  "name": "julia",
  "mounts": {
    "std": "$RATTLE/antt/lib",
    "native": "$RATTLE/antt/lib/native",
    "text": "$RATTLE/antt/lib/native-text",
    "RattleIeee": "$RATTLE/rattle/logic/semantics/ieee",
    "RattleIntegers": "$RATTLE/rattle/logic/semantics/integers"
  },
  "native-extensions": ["nat", "char", "string"]
}
JSON
sed -e 's/"name": "julia"/"name": "unknown"/' \
    -e "s|\"mounts\": {|\"mounts\": {\"julia\": \"$PWD/julia\",|" \
    julia/antt-project.json > antt-project.json
for name in Common Reads BaseCalls Local Flat BaseNumbers BaseProducts; do
    cp "$DEFINITION/../unknown-inputs/src/$name.antt" src
done
echo 'pub from unknown.BaseImage use image' > src/ProgramsImage.antt
cp "$here"/src/*.antt src
for file in src/*.antt; do
    name=$(basename "$file" .antt)
    [[ $name == Lib ]] || echo "pub mod $name"
done > src/Lib.antt
"$ANTT" check ${CHECK_CACHE---no-cache} -j 1 --process-memory 4GiB src
