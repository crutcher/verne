#!/bin/bash
source "$(dirname "$0")/support.sh"
echo 'Expect an undefined typegroup before the patch and two linked types afterwards.'
echo 'Reject an absent parse failure in the control, a warning, or a changed answer.'
apply_fix 01-name
apply_fix 02-once
julia_rc "$here/typegroup.jl" >"$scratch/reference" 2>"$scratch/reference.err"
julia_rc "$scratch/$tree/yardstick/lower.jl" "$here/typegroup.jl" "$scratch/default.jls" >"$scratch/default.live" 2>"$scratch/default.log"
sed "s|@PATH@|\"$scratch/default.jls\"|g; s|@DOCS@|false|g" "$def/../yardstick/wrapped.jl" >"$scratch/default.jl"
if julia_rc -e 'include(ARGS[1]); include(ARGS[2]); t001()' "$copy/tools/export.jl" "$scratch/default.jl" >"$scratch/default.out" 2>"$scratch/default.err"; then
    echo 'Expected the old parser to miss the declaration.' >&2
    exit 1
fi
grep -Em1 'UndefVarError.*typegroup' "$scratch/default.err"
apply_fix 03-edition
replay fixed "$here/typegroup.jl"
grep -Fx true "$scratch/reference"
cmp "$scratch/reference" "$scratch/fixed.out"
cmp "$scratch/reference.err" "$scratch/fixed.err"
