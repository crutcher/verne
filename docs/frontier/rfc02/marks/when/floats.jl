# The rows on words, each definition without its mark, on every argument where that is possible.
include(joinpath(@__DIR__, "unmarked.jl"))
const ROWS = Dict(Base.split(l, '\t')[1] => l for l in eachline(ARGS[1]))
u(n) = unmarked(ROWS[string(n)])[4]
function every(f::F, ::Type{T}) where {F,T}
    bad = 0; ex = nothing
    for b in typemin(UInt32):typemax(UInt32)
        x = reinterpret(T, b)
        try f(x) catch; bad += 1; ex === nothing && (ex = x) end
    end
    bad, ex
end
function chars(f::F, g::G) where {F,G}
    n = 0; bad = 0
    for b in typemin(UInt32):typemax(UInt32)
        c = reinterpret(Char, b)
        Base.ismalformed(c) && continue
        n += 1
        try f(c) catch; bad += 1 end
        try g(c) catch; bad += 1 end
    end
    n, bad
end
function pairs16(f::F, all=true) where F
    bad = 0
    for a in 0x0000:0xffff, b in 0x0000:0xffff
        all || a < 0x8000 && 0 < b < 0x8000 || continue
        try f(reinterpret(Float16, a), reinterpret(Float16, b)) catch; bad += 1 end
    end
    bad
end
w = parse(Int, ARGS[2])
const F = u(w)
const G = w == 42 ? u(41) : nothing
# the check must be able to find something: this one throws for one value of the last argument
one(x...) = last(x) === reinterpret(typeof(last(x)), 0x41000000) ? error() : x
one(x::Float16, y::Float16) = y === Float16(1.5) ? error() : x
if w == 22
    println("the check itself, on a function that throws for one value: ", every(one, Float32))
    println("22 asinh, all Float32: throws ", every(F, Float32))
elseif w == 42
    println("the check itself: ", chars(one, one))
    println("41, 42, all characters that are well formed: (calls, throws) ", chars(G, F))
    println("malformed: ", (G(reinterpret(Char, 0xffffffff)), F(reinterpret(Char, 0xffffffff))))
elseif w == 14
    println("the check itself: ", pairs16(one), " of ", 2^32)
    println("14 _hypot, all pairs of Float16: throws ", pairs16(F))
elseif w == 8
    println("8 rem_internal, all pairs of Float16 without a sign and with a divisor other than 0 end; throws ", pairs16(F, false))
end
