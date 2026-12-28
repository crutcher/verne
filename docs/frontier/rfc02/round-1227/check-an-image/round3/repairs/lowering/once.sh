#!/bin/bash
source "$(dirname "$0")/support.sh"
echo 'Expect named replay to skip #3. Evaluating the saved lowering should recover #1 and #3.'
echo 'Reject a change in sharing across statements or in the contents of the initial array.'
apply_fix 01-name
julia_rc "$here/two.jl" >"$scratch/reference" 2>"$scratch/reference.err"
replay named "$here/two.jl"
printf '#1\n#3\n' | cmp - "$scratch/reference"
printf '#1\n#5\n' | cmp - "$scratch/named.out"
apply_fix 02-once
replay once "$here/two.jl"
cmp "$scratch/reference" "$scratch/once.live"
cmp "$scratch/reference" "$scratch/once.out"
cmp "$scratch/reference.err" "$scratch/once.err"
cat "$scratch/once.out"
julia_rc "$here/sharing.jl" >"$scratch/sharing.ref" 2>"$scratch/sharing.ref.err"
replay sharing "$here/sharing.jl"
printf 'true\n1\n' | cmp - "$scratch/sharing.ref"
cmp "$scratch/sharing.ref" "$scratch/sharing.live"
cmp "$scratch/sharing.ref" "$scratch/sharing.out"
cmp "$scratch/sharing.ref.err" "$scratch/sharing.err"
cat "$scratch/sharing.out"
echo 'Expect one normal exported call with both names and no stderr. Reject a missing or changed answer.'
julia_rc --heap-size-hint=400M "$copy/tools/export.jl" --batch "$scratch/once.jl" "$scratch" >"$scratch/export.log" 2>"$scratch/export.err"
grep -F '1 calls, 0 throws, 0 programs left out' "$scratch/export.log"
grep -Fq '(35 ∷ 49 ∷ 10 ∷ 35 ∷ 51 ∷ 10 ∷ []), [])' "$scratch/OnceImage.antt"
test ! -s "$scratch/export.err"
