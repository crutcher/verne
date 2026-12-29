#!/usr/bin/env bash
# Build the two libraries in a fresh directory and verify the exported statements.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
export DEFINITION=$(cd "$here/../../definition" && pwd)
root=${EVAL_WORK:?}/singleton
mkdir -p "$root"
dir=$(mktemp -d "$root/replay.XXXXXXXX")
echo "Building the singleton proofs in $dir"
cd "$dir"
mkdir src julia
old=6acab23bbf5f354eb7fcb8d50fc973cece02105c
build=f749cbccfe3913bcc24a7c57be4dc5479af019fb
test "$(git -C "$JULIA_TREE" rev-parse "$build^")" = "$old"
git -C "$JULIA_TREE" show "$old:base/range.jl" > old.jl
git -C "$JULIA_TREE" show "$build:base/range.jl" > repair.jl
patch --batch --fuzz=0 --output patched.jl repair.jl "$here/fix.patch"
"$JULIA_BIN" -O1 --startup-file=no --threads=1 "$here/inspect.jl"
sha256sum ./*.stmt src/BaseImage.antt old.jl repair.jl patched.jl
sed -n 's/^-- \([0-9a-f]\{64\}  .*\)$/\1/p' "$here/src/Fixed.antt" | cmp - "$here/hashes"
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
base=$here/../slice/src
cp "$base"/{Count,Guard,Inputs,Product,Regression,Stepped}.antt src
cp "$here"/src/{Fixed,Stop}.antt src
# Share private intermediate states without widening the original module interface.
{
    cat <<'IMPORTS'
from Prim.Native.Nat use bit_and, bit_or, ◌-◌
from native.Bool use ltb
from native.Nat use mod-lt
from std.Bool use ◌&&◌
from julia.State use empty, more, struct
from julia.Rows use tuple_of
from julia.Types use typeof
from unknown.BaseImage use patched
from unknown.Count use vacant
from unknown.Inputs use M
from unknown.Stop use fallback, fixed, endpoint, nonzero, empty_result, edge, agrees, positive, negative
use unknown.Stop as Stops
IMPORTS
    cat "$base"/Singleton.antt "$here"/src/{Patch,Empty,Total}.antt
} > src/Singleton.antt
for file in src/*.antt; do
    name=$(basename "$file" .antt)
    [[ $name == Lib ]] || echo "pub mod $name"
done > src/Lib.antt
"$ANTT" check ${CHECK_CACHE---no-cache} -j 1 --process-memory 4GiB src
