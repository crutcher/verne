#!/bin/bash
source "$(dirname "$0")/support.sh"
echo 'Expect all three archived closure examples to match on both streams after both fixes.'
echo 'Any added warning or mismatch would rule this out.'
apply_fix 01-name
apply_fix 02-once
for id in C018 D0814 D0815; do
    file=${YARD:-/opt/verne-yardstick/corrected}/in/$id.in
    if [[ $id = D* ]]; then
        julia_rc "$def/../yardstick/show_inputs.jl" "$file" >"$scratch/$id.ref" 2>"$scratch/$id.ref.err"
        replay "$id" "$file" docs
    else
        julia_rc "$file" >"$scratch/$id.ref" 2>"$scratch/$id.ref.err"
        replay "$id" "$file"
    fi
    cmp "$scratch/$id.ref" "$scratch/$id.out"
    cmp "$scratch/$id.ref.err" "$scratch/$id.err"
    printf '%s matched on both streams\n' "$id"
done
