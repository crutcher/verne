# A draw of functions with one loop over the vector

Written before the draw was made. Choose functions that only read one Int64 vector and give a scalar. A fixed function may be another
argument. Use the sorted exports of Base in Julia 1.14.0-rc1 with their own names, without builtins and macros. Try the signatures in
this order: A, (iszero,A), (+,A), (identity,+,A), (identity,A), (iszero,A,1), (iszero,A,length(A)). Use the first that qualifies. Accept
a unique dispatch in the nine source files of [the first draw](../DRAW.md), or in sort.jl, set.jl, abstractset.jl, operators.jl,
collections.jl and bool.jl. The inferred result must not be the bottom type, and lies in the union of Int64, Bool, Nothing and pairs of
Int64.

Test on runs whether there is one loop over the vector. For at least one family of vectors (1:n, all zeros, all sevens, n:-1:1), at both
lengths 5 and 8, the run has to end with a value, with exactly n reads of the storage of the argument, no writes to memory, and one
back edge that is taken n-c times, with the same c in 0..2. No other edge may change its count with n. Loops of a wrapper with a constant
number of turns, for example over a splatted tuple, don't count as loops over the vector. Leave out runs of more than 30000 steps.
This test can't show that there is no other path, or no other algorithm at other lengths. Look at the header of the selected loop, too.
No filter by a known iterator, by what is alive at the loop, by proofs that exist, or by earlier draws. If fewer than twelve qualify, add
the signatures (f,A) for f in isodd, isnegative, abs, and (iszero,+,A), then other source files for the same scalar calls.

Shuffle the sorted names that qualify with Xoshiro(20261231). Take the first 12, with no replacements. Count only an answer that a script
wrote and AnTT accepted, without a step of the machine in it, with the ending and the heap, at every length and for all words.
Rules by hand for a family of functions are allowed, and named. No rule, proof, invariant, timing, slot number or answer for one function.
