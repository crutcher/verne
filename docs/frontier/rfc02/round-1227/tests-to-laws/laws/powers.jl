# Extract direct positive integer equations. Ignore variables, floats and
# throw assertions. The candidate laws and exact brackets live in powers.ts.
function positive(x)
    if x isa Int64 && x > 0
        return x
    elseif Meta.isexpr(x, :call, 2) && x.args[1] === :Int64
        return positive(x.args[2])
    end
    nothing
end

tree = Meta.parseall(read(only(ARGS), String))
group = only(x for x in tree.args if Meta.isexpr(x, :macrocall) &&
    x.args[1] === Symbol("@testset") && x.args[3] == "nextpow/prevpow")
for m in group.args[end].args
    Meta.isexpr(m, :macrocall, 3) && m.args[1] === Symbol("@test") || continue
    eq = m.args[3]
    Meta.isexpr(eq, :call, 3) && eq.args[1] in (:(==), :(===)) || continue
    _, call, expected = eq.args
    Meta.isexpr(call, :call, 3) && call.args[1] in (:prevpow, :nextpow) || continue
    a, x, y = positive.((call.args[2], call.args[3], expected))
    isnothing(a) || isnothing(x) || isnothing(y) || begin
        f = call.args[1] === :prevpow ? prevpow : nextpow
        @assert f(a,x) === y
        println(join(("seed", m.args[2].line, f, a, x, y), '\t'))
    end
end

function answer(f, a, x)
    try
        f(a,x)
    catch e
        e isa OverflowError || e isa DomainError || rethrow()
        nameof(typeof(e))
    end
end

function point(tag, f, a, x)
    y = answer(f, a, x)
    wide = answer(f, big(a), big(x))
    n = floor(Int,log(a,x))
    println(join((tag, typeof(x), f, a, x, y, wide, n, a^n), '\t'))
end

@assert VERSION == v"1.14.0-rc1"
for T in (Int8, UInt8, Int16, UInt16, Int32, UInt32, Int64, UInt64, Int128, UInt128)
    for a in 2:16, f in (prevpow,nextpow)
        point("end", f, T(a), typemax(T))
    end
end
for delta in 0:4096
    point("square", prevpow, (UInt128(1)<<64)+delta, typemax(UInt128))
end
