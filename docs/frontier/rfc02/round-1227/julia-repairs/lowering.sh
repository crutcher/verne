#!/usr/bin/env bash
# Test the JuliaLowering source package against a Julia 1.14.0-rc2 binary.
# Split by source file so each group can run under a short timeout.
set -euo pipefail
cd "${1:-${EVAL_WORK:?Set EVAL_WORK or give the checkout path}/julia}"
runner=${2:-./julia}
export JULIA_LOAD_PATH="$PWD/JuliaSyntax:$PWD/JuliaLowering:@stdlib"
export JULIA_PKG_OFFLINE=true OPENBLAS_NUM_THREADS=1
flags=(-O0 --startup-file=no --threads=1 --compiled-modules=existing)
case "${3:-functions}" in
    functions)
        "$runner" "${flags[@]}" -e '
            include("JuliaLowering/test/utils.jl")
            @testset "functions" include("JuliaLowering/test/functions.jl")
            include("JuliaLowering/test/ir_tests.jl")'
        ;;
    compat)
        "$runner" "${flags[@]}" -e '
            include("JuliaLowering/test/utils.jl")
            @testset "provenance" include("JuliaLowering/test/provenance.jl")
            @testset "compat" include("JuliaLowering/test/compat.jl")
            @testset "hooks" include("JuliaLowering/test/hooks.jl")'
        ;;
    rest)
        "$runner" "${flags[@]}" -e '
            include("JuliaLowering/test/utils.jl")
            @test isempty(Test.detect_closure_boxes(JuliaLowering))
            @testset "syntax and scopes" begin
                for file in split("ast validation arrays assignments branching closures decls destructuring exceptions generators import loops macros misc modules quoting scopes typedefs")
                    @testset "$file" include("JuliaLowering/test/$file.jl")
                end
            end'
        ;;
    *) echo 'Choose functions, compat or rest.' >&2; exit 2 ;;
esac
