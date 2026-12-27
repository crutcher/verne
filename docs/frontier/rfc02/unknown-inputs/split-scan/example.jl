# One straight path, followed by a division that can fail inside a move.
mix(n::Int) = (n + 3) * (n - 4)
quotient(n::Int) = div(mix(mix(mix(mix(n)))), n)
t001() = quotient(2)
t002() = quotient(0)

# The second allocation refers to the first. Read a tuple after both.
mutable struct PairBox
    pair::Tuple{Int, Int}
end
mutable struct OuterBox
    inner::PairBox
end
boxes(n::Int) = OuterBox(PairBox((n, n + 1))).inner.pair[2]
t003() = boxes(7)

# The statement on the exceptional path names the literal message object.
message(n::Int) = n < 0 ? throw(ArgumentError("negative")) : n
t004() = message(1)
t005() = message(-1)

# A fresh array header has a MemoryRef to its storage and a size tuple.
empty_length(n::Int) = length(Vector{Int}(undef, 0)) + n
t006() = empty_length(7)
