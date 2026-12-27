# Run the installed loop without its annotation. Observe fixed points.
# An inconclusive run stops the experiment. It never counts as divergence.
using Base: BitInteger, absdiff
src = read(joinpath(Sys.BINDIR, Base.DATAROOTDIR, "julia/base/intfuncs.jl"), String)
args = only(eachmatch(r"(?ms)^@assume_effects :terminates_locally function _gcd(\(.*?^end)$", src))[1]
# Only inspect optimized foreach for singleton tuples. Never supply argument values.
Base.include_string(Main, "function unmarked" * args)
println(VERSION)
for f in (Base._gcd, unmarked, gcd)
    signature = Tuple{typeof(f),Tuple{Int64},Tuple{Int64}}
    term = Base.infer_effects(foreach, signature).terminates
    ir, _ = only(code_typed(foreach, signature; optimize=true))
    jumps = count(enumerate(ir.code)) do (j, op)
        op isa Core.GotoNode && op.label <= j || op isa Core.GotoIfNot && op.dest <= j
    end
    println(f, "  foreach terminates ", term, "  instructions ", length(ir.code),
            "  back edges ", jumps, "  first ", first(ir.code))
end

# The running probe gets a separate copy with a check before each iteration.
head = "while a != 0"
@assert count(head, args) == 1
monitor = """
    prev, fuel = nothing, 128
    while a != 0
        fuel > 0 || error("out of fuel")
        fuel -= 1
        prev === (a, b, za) && return nothing
        prev = (a, b, za)
"""
Base.include_string(Main, "function observed" * replace(args, head => monitor))

# Use wider arithmetic and remainders as a separate reference.
function expected(a::T, b::T) where T
    x, y = abs(Int128(a)), abs(Int128(b))
    x == 0 && return y % T
    y == 0 && return nothing
    a == typemin(T) && return y == typemax(T) ? T(-1) : nothing
    while y != 0
        x, y = y, rem(x, y)
    end
    return T(x)
end

function check(xs, ys=xs)
    fixed = negative = 0
    for a in xs, b in ys
        got = observed(a, b)
        got === expected(a, b) || error("mismatch at $((a, b, got))")
        fixed += isnothing(got)
        negative += !isnothing(got) && got < 0
    end
    println(eltype(xs), "  ", length(xs), " × ", length(ys), "  fixed ", fixed, "  negative ", negative)
end
check(typemin(Int8):typemax(Int8))
check([typemin(Int16)], typemin(Int16):typemax(Int16))
m, h = typemin(Int64), typemax(Int64)
check(unique([m:m+3; h-3:h; [s*((Int64(1)<<k)+d) for s in (-1,1) for k in 0:62 for d in -1:1]]))
