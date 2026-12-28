#!/bin/bash
source "$(dirname "$0")/support.sh"
echo 'Expect C144 to lose both warnings before repair. Expect C142 and C144 to retain both streams after repair.'
echo 'Reject extra warnings, any change in the combined order, or printing the macro output twice.'
apply_fix 01-name
apply_fix 02-once
apply_fix 03-edition
yard=${YARD:-/opt/verne-yardstick/corrected}
replay before "$yard/in/C144.in"
test ! -s "$scratch/before.err"
apply_fix 04-warnings
for id in C144 C142 expansion; do
    file=$yard/in/$id.in
    if [[ $id == expansion ]]; then file=$here/expansion.jl; fi
    julia_rc -e 'include_string(Main, read(only(ARGS), String), "program.jl")' "$file" >"$scratch/$id.ref" 2>"$scratch/$id.ref.err"
    replay "$id" "$file"
    cmp "$scratch/$id.ref" "$scratch/$id.out"
    cmp "$scratch/$id.ref.err" "$scratch/$id.err"
    julia_rc -e 'include_string(Main, read(only(ARGS), String), "program.jl")' "$file" >"$scratch/$id.direct" 2>&1
    julia_rc -e 'include(ARGS[1]); include(ARGS[2]); t001()' "$copy/tools/export.jl" "$scratch/$id.jl" >"$scratch/$id.joined" 2>&1
    cmp "$scratch/$id.direct" "$scratch/$id.joined"
    printf '%s matched each stream and their merged order\n' "$id"
done
test "$(grep -c 'Warning:' "$scratch/C144.err")" = 2
printf 'A1B' | cmp - "$scratch/expansion.out"

echo 'Expect C188 to warn before throwing UndefVarError for s. Reject a missing warning or a different ending.'
julia_rc -e 'try include_string(Main, read(only(ARGS), String), "program.jl"); error("expected absent s")
             catch e; e isa LoadError && e.error isa UndefVarError && e.error.var === :s || rethrow(); end' \
    "$yard/in/C188.in" >"$scratch/C188.ref" 2>"$scratch/C188.ref.err"
replay C188 "$yard/in/C188.in" missing_s
test "$(grep -c 'Warning:' "$scratch/C188.err")" = 1
cmp "$scratch/C188.ref" "$scratch/C188.out"
cmp "$scratch/C188.ref.err" "$scratch/C188.err"

echo 'Expect a single 1 in the documentation example. Refuse any change in closure numbering or unorderable mixed output.'
printf 'macro m() print(1) end;\n\001\n@m\n\001\n' >"$scratch/docs.in"
julia_rc "$def/../yardstick/show_inputs.jl" "$scratch/docs.in" >"$scratch/docs.ref" 2>"$scratch/docs.ref.err"
replay example "$scratch/docs.in" docs
printf '1' | cmp - "$scratch/example.out"
cmp "$scratch/docs.ref" "$scratch/example.out"
cmp "$scratch/docs.ref.err" "$scratch/example.err"
replay names "$here/two.jl"
printf '#1\n#3\n' | cmp - "$scratch/names.out"
test ! -s "$scratch/names.err"
printf 'macro both() print("a"); print(stderr, "b") end\n@both\n' >"$scratch/both.in"
julia_rc "$scratch/$tree/yardstick/lower.jl" "$scratch/both.in" "$scratch/both.jls" >"$scratch/both.live" 2>"$scratch/both.log"
grep '^CANT one expansion writes to both streams' "$scratch/both.log"

echo 'Expect the new C144 image to contain both streams exactly, with no rejected program.'
julia_rc --heap-size-hint=400M "$copy/tools/export.jl" --batch "$scratch/C144.jl" "$scratch" >"$scratch/export.log" 2>"$scratch/export.err"
grep -F '1 calls, 0 throws, 0 programs left out' "$scratch/export.log"
test ! -s "$scratch/export.err"
julia_rc -e 'bytes(path) = "(" * join(Int.(read(path)), " ∷ ") * " ∷ [])"
    expected = "struct Nothing empty, " * bytes(ARGS[2]) * ", " * bytes(ARGS[3]) * ")"
    @assert occursin(expected, read(ARGS[1], String))' \
    "$scratch/C144Image.antt" "$scratch/C144.ref" "$scratch/C144.ref.err"
