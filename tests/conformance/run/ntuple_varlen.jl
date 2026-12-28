# `NTuple{N, T}` with a variable length `N` (#2611): Core's `NTuple`, `Tuple{Vararg{T, N}} where {N, T}`,
# applied to a `TypeVar` keeps the length a variable, printed as rc2 prints it; with an `Int` length it is
# a tuple of that many elements. The decisions see `Tuple{Vararg{T}}`, which rc2 finds equal to it.
println(NTuple)
println(NTuple{N, UInt8} where N)
println(NTuple{3, Int}, " ", NTuple{0, Int}, " ", NTuple{5, Int})
println(Tuple{Int, NTuple{N, UInt8} where N})
println(typeof(NTuple{N, Int} where N))
println(isa((1, 2), NTuple{N, Int} where N), " ", isa((1, 2.0), NTuple{N, Int} where N))
println(isa((), NTuple{N, Int} where N))
A = NTuple{N, Int} where N
B = NTuple{M, Int} where M
println(A <: B && B <: A, " ", (NTuple{N, Int} where N) <: (NTuple{N, Integer} where N))
println(Tuple{Int, Int} <: (NTuple{N, Integer} where N))
f(x::NTuple{2, Int}) = x[2]
println(f((1, 2)))
println(Tuple{Int, String} <: Union{Int, NTuple{N, Int} where N}, " ", Tuple{Int, Int} <: Union{Int, NTuple{N, Int} where N})
const Bytes = NTuple{N, UInt8} where N
println(Bytes)
println(isa((0x01, 0x02), Bytes))
