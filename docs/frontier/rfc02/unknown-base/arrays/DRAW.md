# A draw from the array interface, before looking

Julia 1.14.0-rc1. Take sorted exported names of Base bound to functions
with that name, excluding builtins, macros and **all names** in either
old lot (ff08aeb96). Give each name one ticket for its first eligible
signature in this order, V, VI, VV, IV, VII, where V is Vector{Int64}
and I is Int64. Keep a unique dispatch by which in array.jl,
abstractarray.jl, essentials.jl, multidimensional.jl, indices.jl,
abstractarraymath.jl, reducedim.jl, reduce.jl or arraymath.jl.
Require one inferred concrete return type with Base.return_types,
Int64, UInt64, Bool, V, Nothing, or a nonempty tuple of those.
This samples the interface including its short methods. Unlike the old
draw there is no work floor and no inspection for foreign calls.
If fewer than twenty qualify, extend to any source file with the same
other conditions, taking the narrow set first.

Shuffle each required pool in sorted name order with one Xoshiro(20261229)
and take the first twenty distinct names. Keep failures, including
export failures. Commit the list once, with no replacements.
Only count proofs over all representable input lengths and contents,
varying scalar inputs too. Use distinct fresh roots for separate vectors.
State the observation, including mutable results, and any restrictions.
Count lines of handwritten method-specific code or proof, including hints.
Generic machinery, generated text and the draw itself are separate.
