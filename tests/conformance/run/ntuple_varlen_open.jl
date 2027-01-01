# A variable length beside other variables, in a tuple or a union (#2611): where `N` is unbounded and only the
# length, the decisions see `Tuple{Vararg{T}}` in its place, with `T` a variable too.
println(isa((1, 2), NTuple), " ", isa((1, 2.0), NTuple), " ", isa((), NTuple))
println(Tuple{Int, Int} <: NTuple, " ", Tuple{Int, String} <: NTuple)
Small = NTuple{N, T} where {N, T <: Integer}
println(isa((1, 2), Small), " ", isa((1.0, 2.0), Small), " ", Tuple{Bool} <: Small, " ", Tuple{Bool, Int} <: Small)
println(isa(((1, 2), 'a'), Tuple{NTuple{N, Int} where N, Char}), " ", isa(((1, 'b'), 'a'), Tuple{NTuple{N, Int} where N, Char}))
println(Tuple{NTuple{2, Int}, Int} <: Tuple{NTuple{N, T}, Int} where {N, T})
const Ints = NTuple{N, Int} where N
const Bytes = NTuple{N, UInt8} where N
kind(x::Tuple{Ints, Char}) = "integers and a character"
kind(x::Ints) = "integers"
kind(x::Union{Bytes, Int}) = "bytes or a number"
kind(x::Tuple) = "a tuple"
println(kind(((1, 2), 'a')), ", ", kind((1, 2)), ", ", kind((0x01,)), ", ", kind(3), ", ", kind(((1, 2.0), 'a')))
first_of(x::NTuple{N, T}) where {N, T} = x[1]
println(first_of((4, 5, 6)), " ", first_of(("a",)))
within(x::Tuple{Int, NTuple{N, T}}) where {N, T} = x[2]
println(within((1, (2.5, 3.5))))
