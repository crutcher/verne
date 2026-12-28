#!/bin/bash
source "$(dirname "$0")/support.sh"
echo 'Expect #1 directly, #3 in the saved statement and #1 after naming the helper.'
echo 'Reject a change in other output or a shift in the repaired name.'
julia_rc "$here/one.jl" >"$scratch/reference" 2>"$scratch/reference.err"
replay original "$here/one.jl"
grep -Fx '#1' "$scratch/reference"
grep -Fx '#3' "$scratch/original.out"
apply_fix 01-name
replay named "$here/one.jl"
cmp "$scratch/reference" "$scratch/named.out"
cmp "$scratch/reference.err" "$scratch/named.err"
cat "$scratch/named.out"
