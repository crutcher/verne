# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0366 is one program asking for factorial.
# which on the original calls selected combinatorics.jl:34.

# base/number.jl:405
one(::Type{T}) where {T<:Number} = convert(T,1)

# base/number.jl:406
one(x::T) where {T<:Number} = one(T)

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/boot.jl:748
const NTuple{N,T} = Tuple{Vararg{T,N}}

# base/combinatorics.jl:5-11
const _fact_table64 = let _fact_table64 = Vector{Int64}(undef, 20)
    _fact_table64[1] = 1
    for n in 2:20
        _fact_table64[n] = _fact_table64[n-1] * n
    end
    Tuple(_fact_table64)
end

# base/combinatorics.jl:21-30
# In Main, Checked. → Base.Checked..
function factorial_lookup(
    n::Union{Base.Checked.SignedInt,Base.Checked.UnsignedInt},
    table::Union{NTuple{20,Int64},NTuple{34,UInt128}}, lim::Int)
    idx = Int(n)
    idx < 0 && throw(DomainError(n, "`n` must not be negative."))
    idx > lim && throw(OverflowError(lazy"$n is too large to look up in the table; consider using `factorial(big($n))` instead"))
    idx == 0 && return one(n)
    f = getfield(table, idx)
    return oftype(n, f)
end

# base/combinatorics.jl:34
factorial(n::Union{Int64,UInt64}) = factorial_lookup(n, _fact_table64, 20)

# Calls
println(factorial(0))
println(factorial(1))
println(factorial(2))
println(factorial(5))
println(factorial(10))
println(factorial(20))
