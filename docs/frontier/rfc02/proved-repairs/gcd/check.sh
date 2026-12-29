#!/usr/bin/env bash
# Run with nice -n 19. The exporter and all three AnTT projects live in
# a fresh work directory. Nothing is written to the Julia checkout.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
rfc=$(cd "$here"/../.. && pwd)
tree=$JULIA_TREE
checker=$ANTT
mkdir -p "$EVAL_WORK/gcd"
work=$(mktemp -d "$EVAL_WORK/gcd/run.XXXXXXXX")
echo "gcd scratch $work"
cd "$work"
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_THREADS=1
julia=("${JULIA_BIN:-$tree/usr/bin/julia}" -O1 --startup-file=no --threads=1)
built=f749cbccfe3913bcc24a7c57be4dc5479af019fb
fixed=1f9e9a16c25f1deb4979e479607202131bcf4f90
old=ca0c5c992f978e223b91217c95ee1c758f5b1eba
version=$("${julia[@]}" -e 'print(VERSION)')
commit=$("${julia[@]}" -e 'print(Base.GIT_VERSION_INFO.commit)')
[[ $version =~ ^1\.14\.0-rc2\.[0-9]+$ ]]
[[ $commit =~ ^[0-9a-f]{40}$ ]]
git -C "$tree" diff --exit-code --quiet "$built" "$commit" -- base/intfuncs.jl
echo "Julia $version $commit"
test "$(git -C "$tree" rev-parse 'v1.14.0-rc2^{}')" = "$old"
# Preserve Julia's original line numbers for this method.
extract_method() {
  git -C "$tree" show "$1:base/intfuncs.jl" |
    awk '/^@assume_effects :terminates_locally function _gcd\(/ {inside=1}
         !inside {print ""; next}
         !done {print}
         /^end$/ {done=1}'
}
extract_method "$fixed" > repair.jl
extract_method "$built" > built.jl
extract_method "$old" > original.jl
grep -q 'function _gcd(' original.jl
grep -q 'function _gcd(' repair.jl
cmp repair.jl built.jl

# The definition exporter is pinned to the two release candidates.
# Permit this build in the scratch copy. Check the actual data below.
cp -R "$rfc"/definition/{src,prelude,tools} .
sed -i "s/VERSION in (v\"1.14.0-rc1\", v\"1.14.0-rc2\")/VERSION == v\"$version\"/" tools/export.jl
"${julia[@]}" tools/export.jl --batch "$here"/method.jl "$work"
"${julia[@]}" "$here"/old.jl "$work"/tools/export.jl "$work"/original.jl --batch "$here"/rc2.jl "$work"

# A method digest includes the definition and its trailing empty line.
# A second digest binds its entire environment, including all its callees.
sed -n '/^_gcd‹intfuncs·jl:69› =/,/^$/p' MethodImage.antt > repaired.body
sed -n '/^_gcd‹intfuncs·jl:80› =/,/^$/p' Rc2Image.antt > old.body
# The first comment names the build version. Bind every line after it.
tail -n +2 MethodImage.antt > repaired.image
tail -n +2 Rc2Image.antt > old.image
sha256sum --check <<'HASHES'
8149a007bcd650d1d210c6188e47ff8e1b7d0ccf7b17249a41a20a2395c40e3f  repaired.body
534ed4508bc441b818fd83afafa6a031c8de17a6206314d4ab7d8e0193a7e70c  old.body
1a9fed29697d29effda2f1c64fa8580172922ba6c38f9d535f26cf0737c87675  repaired.image
880e19b440dbfb76071708f6767a0b09a057787de4016deb8c2eef3b4bcc54f8  old.image
HASHES

bun "$here"/prepare.ts "$work"
cd repair
"$checker" check ${CHECK_CACHE---no-cache} -j 1 --process-memory 3500MiB src
