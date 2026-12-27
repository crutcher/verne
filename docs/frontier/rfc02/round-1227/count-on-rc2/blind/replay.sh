#!/usr/bin/env bash
# Run from the repository root with nice -n 19. Use only trusted job folders.
set -euo pipefail
: "${EVAL_WORK:?Set EVAL_WORK to the absolute work folder from the count}"
lower=$PWD/docs/frontier/rfc02/yardstick/lower.jl
scratch=$EVAL_WORK/blind
mkdir -p "$scratch/depot"
export TMPDIR="$scratch" JULIA_DEPOT_PATH="$scratch/depot:" OPENBLAS_NUM_THREADS=1
rc2=("${RC2:-$HOME/.local/opt/julia-1.14.0-rc2/bin/julia}" -O1 --startup-file=no --threads=1 -C x86-64)
cd "$scratch"
"${rc2[@]}" -e '@assert VERSION == v"1.14.0-rc2"'

# Each fresh module starts with its own counter. Check the names embedded by
# Meta.lower before evaluating either the source expression or its thunk.
"${rc2[@]}" -e '
for extra in (false, true), twice in (false, true)
    m = Module()
    if extra
        Core.eval(m, :(map([1]) do s; s; end))
    end
    println("extra do block = ", extra, ", evaluate source again = ", twice)
    for code in ("println(x -> x)", "println(y -> y)")
        x = Meta.parse(code)
        y = Meta.lower(m, x)
        tag = match(r"#[0-9]+#[0-9]+", string(y)).match
        print("  saved ", tag, "  live ")
        Core.eval(m, twice ? x : y)
    end
end'

# Exercise the real lowerer. Its live run and its saved statements are separate.
printf '%s\n' 'println(x -> x)' 'println(y -> y)' > two.jl
echo "Untouched"
"${rc2[@]}" two.jl
echo "Live during lowering"
"${rc2[@]}" -e '
include(popfirst!(ARGS))
for tag in (Symbol("#1#2"), Symbol("#5#6"))
    if isdefined(Main, tag)
        method = only(methods(getglobal(Main, tag).instance))
        println(tag, " defined in ", basename(string(method.file)), " line ", method.line)
    end
end' "$lower" two.jl two.jls
echo "Saved thunks"
"${rc2[@]}" -e '
using Serialization
for (_, steps) in deserialize(only(ARGS)), (kind, x) in steps
    @assert kind === :thunk
    ccall(:jl_eval_thunk, Any, (Any, Any, Cint), Main, x, 1)
end' two.jls

# These six jobs have no setup record. Replay the saved wrappers in Julia,
# with the one deserialization step they use in definition/tools/export.jl.
for id in C018 D0814 D0815 F001 F012 DM052; do
    job=$EVAL_WORK/jobs/$id
    jq -e 'length == 2 and .[0] == .[1] and .[0].status == 0 and
        .[0].signal == null and .[0].err == ""' "$job/reference.json" >/dev/null
    jq -er '.[0].out' "$job/reference.json" | base64 -d > "$id.ref"
    "${rc2[@]}" -e '
    module Export
    function script_inputs(ser, path)
        @assert path == ARGS[2]
        record = ser.deserialize(path)
        @assert record isa AbstractVector
        record
    end
    end
    include(ARGS[1])
    t001()' "$job/lowered/$id.jl" "$job/lowered/$id.jls" > "$id.out" 2> "$id.err"
    for stream in out err; do
        jq -er ".$stream" "$job/answer.json" | base64 -d | cmp - "$id.$stream"
    done
    test ! -s "$id.err"
    echo "$id replay matches answer.json on both streams"
    diff -U0 --label untouched --label replay "$id.ref" "$id.out" || test "$?" -eq 1
done
