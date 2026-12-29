# A first decision for Stage B

[RFC 05](../../rfcs/05-stage-b-types.md#proposal) asks for an algorithm
with answers yes, no and gave up. [Decide.antt](src/Decide.antt) gives
one total case. Its input is a fixed tuple of inhabited concrete nominal
types on the left. On the right it takes
`Tuple{Vararg{T}} where T>:L`. L is a finite union of such types,
possibly empty. Numbers identify complete types, including parameters.
For example `Vector{Int}` and `Vector{Real}` need different numbers.
A type object contributes its actual type, such as `DataType`.

1. At length zero or one, answer yes. T can be `Any`.
2. Otherwise let K be the first type. Answer yes exactly when every
   remaining type and every member of L equals K.

This takes one pass once the codes are available. For example a lower
bound `Union{Int,Float64}` permits a single String but rules out even
two Ints. Two Ints work with lower bound `Int`. The checker reduces
five examples. For **every** input, `decide` returns either a function
taking any accepted list to evidence for the right side, or a refutation
of such a function. To prove necessity it uses one list with the given
types. At two uses the first argument forces the whole choice.

A Stage B implementation could try this case after looking up closed
types and before general search. It needs a proved translation to these
codes, including inhabitation and equality. Give up here on a missing
fact, a type-object constraint like `Type{X}`, an unknown length on the
left or other bounds. The broader judge can also return a checked
inclusion given its premises. A failed search still means gave up.

Keep the method's static parameters as a separate result. At length
zero a witness of inclusion tells us nothing about what reading T returns.
Test that operation independently. Keep the two original alternatives
of `Union{Int,T}` until use counts are known. Julia compatibility also
needs an explicit decision on the divergences in the [test list](census/).
