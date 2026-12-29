#!/usr/bin/env bash
# Fresh export and full kernel check. Leave the input tree untouched.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
export DEFINITION=$repo/definition
root=${EVAL_WORK:?}/fold
tree=$JULIA_TREE
julia=${JULIA_BIN:-$tree/usr/bin/julia}
antt=$ANTT
rattle=$RATTLE
mkdir -p "$root"
dir=$(mktemp -d "$root/replay.XXXXXXXX")
echo "Building the fold proofs in $dir"
mkdir "$dir/src" "$dir/julia"
old=ca0c5c992f978e223b91217c95ee1c758f5b1eba
build=f749cbccfe3913bcc24a7c57be4dc5479af019fb
git -C "$tree" show "$old:base/intfuncs.jl" > "$dir/rc2.jl"
git -C "$tree" show "$build:base/intfuncs.jl" > "$dir/repair.jl"
runtime=$("$julia" -O1 --startup-file=no --threads=1 -e 'print(Base.GIT_VERSION_INFO.commit)')
git -C "$tree" show "$runtime:base/intfuncs.jl" | cmp - "$dir/repair.jl"
"$julia" -O1 --startup-file=no --threads=1 "$here/inspect.jl" "$dir/rc2.jl" "$dir"
cd "$dir"
sha256sum ./*.stmt src/BaseImage.antt
sed -n 's/^-- \([0-9a-f]\{64\}  .*\)$/\1/p' "$here/src/Claims.antt" | cmp - "$here/hashes"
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
lib=$DEFINITION/../unknown-inputs/src
for name in BaseCalls BaseCommon BaseDivide BaseNumbers BaseProducts Common Flat Local Reads; do
    cp "$lib/$name.antt" src
done
# The arithmetic image is also the default image for the generic modules.
echo 'pub from unknown.BaseImage use image' > src/ProgramsImage.antt
# Retarget the previously generated binary lcm path lemmas. Each path is
# checked again as a claim about the freshly exported statements.
sed -e '1c\-- BaseLcmPaths with the call targets re-bound to this image.' \
    -e '2i\from unknown.BaseImage use newG, newL' \
    -e 's/195/newL/g;s/113/newG/g' "$lib/BaseLcmPaths.antt" > src/BaseLcmPaths.antt
cp "$here"/src/*.antt src
for file in src/*.antt; do
    name=$(basename "$file" .antt)
    [[ $name == Lib ]] || echo "pub mod $name"
done > src/Lib.antt
"$antt" check ${CHECK_CACHE---no-cache} -j 1 --process-memory 4GiB src
