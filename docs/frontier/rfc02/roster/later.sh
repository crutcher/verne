#!/usr/bin/env bash
# A separate regression test for a later definition. No list is borrowed.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cd "$here/../../../.."
rev=09ccee74fc0e797c0e122c258edace38cad8b31e
root=$(mktemp -d "${EVAL_WORK:-/tmp}/static.XXXXXXXX")
echo "Working in $root"
r=docs/frontier/rfc02
def=$root/$r/definition
yard=$root/$r/yardstick
git archive "$rev" "$r/definition"/{src,tools,prelude,table.tsv} \
    "$r/yardstick"/{lower.jl,lowering.jl,macros.jl,wrapped.jl} | tar -x -C "$root"
source "$here/project.sh"
# Only the images below belong to this separate check.
mkdir "$root/census"
mv "$root/src"/* "$root/census/"
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1 UNTIL_UNWRITTEN=1
julia1() {
    "${JULIA:-$HOME/.local/opt/julia-1.14.0-rc1/bin/julia}" -O1 --startup-file=no --threads=1 -C x86-64 "$@"
}
cd "$root"
: >src/Lib.antt
for t in Vector Array; do
    mkdir "$t"
    cd "$root/$t"
    echo "println(eltype($t.body) === $t.var)" > script.in
    julia1 script.in > direct.txt
    printf 'true\n' | cmp - direct.txt
    julia1 "$yard/lower.jl" script.in script.jls
    sed -e 's|@DOCS@|false|g' -e 's|@PATH@|"script.jls"|g' "$yard/wrapped.jl" > wrapped.jl
    julia1 "$def/tools/script.jl" --batch wrapped.jl "$PWD" > wrapped.log
    {
        cat <<'ANTT'
from std.Path use refl, ◌≡◌
from julia.Lists use len, join, each, nth
from julia.Rows use Judge, runs
from julia.Choice use Candidate, lookup
from julia.Run use booted
from julia.Step use move
from julia.Meaning use view
from julia.Driven use asked
from Prim.Native.Nat use zero, suc
ANTT
        cat WrappedImage.antt
        # Only the ordinary guard and stdout host. Run from boot.
        sed -n '/^abbrev guarded :/,/^guarded =/p; /^abbrev begin :/,/^begin =/p; /^abbrev finish :/,/^abbrev pub observed :/p' "$here/Borrow.antt"
        cat <<'ANTT'
observed = finish 1400 [] begin
pub wrong : observed ≡ ([ 102, 97, 108, 115, 101, 10 ], S.returned (struct Nothing empty))
wrong = refl
ANTT
        echo "abbrev target : Ty"
        echo "target = $t"
        cat <<'ANTT'
abbrev body_of : Ty → Ty
body_of (every v t) = t
body_of t = t
abbrev outer : Ty → Ty
outer (every v t) = var v
outer t = t
abbrev actual : List Ty
actual = [ typeof⟨eltype⟩, only (typ (body_of target)) ]
abbrev world : ℕ
world = len image.defs.events
pub held : each Candidate.place (lookup image.defs world (Rv.query actual)).0 ≡ [ 223, 224, 265 ]
held = refl
pub winner : guarded.choose image.defs world actual ≡ runs 265 [ typ (outer target) ]
winner = refl
pub specific : nth image.defs.events 265 ≡ some (adds eltype‹abstractarray·jl:246›)
specific = refl
ANTT
    } > "$root/src/${t}Image.antt"
    echo "pub mod ${t}Image" >> "$root/src/Lib.antt"
    cd "$root"
done
"$checker" check -j 2 --process-memory 4GiB "$@" src
