#!/usr/bin/env bash
# Fresh export and full kernel check. Leave the input tree untouched.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
export DEFINITION=$repo/definition
root=${EVAL_WORK:?}/tag
fold=$here/../fold
tree=$JULIA_TREE
julia=${JULIA_BIN:-$tree/usr/bin/julia}
antt=$ANTT
rattle=$RATTLE
mkdir -p "$root"
dir=$(mktemp -d "$root/replay.XXXXXXXX")
echo "Building the rc2 fold proofs in $dir"
mkdir "$dir/src" "$dir/julia"
old=ca0c5c992f978e223b91217c95ee1c758f5b1eba
build=f749cbccfe3913bcc24a7c57be4dc5479af019fb
git -C "$tree" show "$old:base/intfuncs.jl" > "$dir/rc2.jl"
git -C "$tree" show "$build:base/intfuncs.jl" > "$dir/repair.jl"
# Discover callees using the old folds on all of the samples. Preserve the
# two separate witness checks in the exporter.
sed -e 's/for f in (gcd, lcm)/for f in (Old.gcd, Old.lcm)/' \
    -e 's/"newG" => gcd, "newL" => lcm, //' \
    "$fold/inspect.jl" > "$dir/inspect.jl"
"$julia" -O1 --startup-file=no --threads=1 "$dir/inspect.jl" "$dir/rc2.jl" "$dir" | tee "$dir/export.log"
runtime=$(awk '$1 == "exporting" && $2 == "Julia" {print $4}' "$dir/export.log")
[[ $runtime =~ ^[0-9a-f]{40}$ ]]
git -C "$tree" show "$runtime:base/intfuncs.jl" > "$dir/runtime.jl"
cmp "$dir/repair.jl" "$dir/runtime.jl"
cd "$dir"
sha256sum ./*.stmt src/BaseImage.antt
sed -n 's/^-- \([0-9a-f]\{64\}  .*\)$/\1/p' "$here/src/Classification.antt" | cmp - "$here/hashes"
sha256sum --check < "$here/hashes"

# Make a project for each library without assuming any local project files.
cp -R "$DEFINITION/src" julia/
cat > julia/antt-project.json <<JSON
{
  "name": "julia",
  "mounts": {
    "std": "$rattle/antt/lib",
    "native": "$rattle/antt/lib/native",
    "text": "$rattle/antt/lib/native-text",
    "RattleIeee": "$rattle/rattle/logic/semantics/ieee",
    "RattleIntegers": "$rattle/rattle/logic/semantics/integers"
  },
  "native-extensions": ["nat", "char", "string"]
}
JSON
sed -e 's/"name": "julia"/"name": "unknown"/' \
    -e "s|\"mounts\": {|\"mounts\": {\"julia\": \"$dir/julia\",|" \
    julia/antt-project.json > antt-project.json
source "$here/build.sh"
"$antt" check ${CHECK_CACHE---no-cache} -j 1 --process-memory 4GiB src
