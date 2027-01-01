# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/simdloop.jl:10-12
struct SimdError <: Exception
    msg::String
end

#@ base/simdloop.jl:17-22
function parse_iteration_space(x)
    (isa(x, Expr) && (x.head === :(=) || x.head === :in)) || throw(SimdError("= or in expected"))
    length(x.args) == 2 || throw(SimdError("simd range syntax is wrong"))
    isa(x.args[1], Symbol) || throw(SimdError("simd loop index must be a symbol"))
    x.args # symbol, range
end

#@ base/simdloop.jl:25-35
function check_body!(x::Expr)
    if x.head === :break || x.head === :continue
        throw(SimdError("$(x.head) is not allowed inside a @simd loop body"))
    elseif x.head === :macrocall && x.args[1] === Symbol("@goto")
        throw(SimdError("@goto is not allowed inside a @simd loop body"))
    end
    for arg in x.args
        check_body!(arg)
    end
    return true
end

#@ base/simdloop.jl:36-36
check_body!(x::QuoteNode) = check_body!(x.value)

#@ base/simdloop.jl:37-37
check_body!(x) = true

#@ base/simdloop.jl:48-48
simd_outer_range(r) = 0:0

#@ base/simdloop.jl:51-51
@inline simd_inner_length(r, j) = Base.length(r)

#@ base/simdloop.jl:54-54
@inline simd_index(r, j, i) = (@inbounds ret = r[i+firstindex(r)]; ret)
