# Can one sorted vector stand for an unsorted one in both binary searches?

**Only at certain lengths.** `searchsortedfirst(A, x)` and `searchsortedlast(A, x)` treat every vector as a sorted one. For the first alone, [searchsorted](../unknown-base/searchsorted) proves that each `Vector{Int64}` has a sorted one with the same answer for every `x`. Here the question is whether one sorted vector can serve both.

**Every vector of length n has one exactly if n is 0, 1, 3, 7, 15, …, one less than a power of two** (`exists` and `only` in [Joint.antt](src/Joint.antt), for every length below 2^63). At these lengths both searches look at the same places. At any other length they part somewhere, and a vector with one small number at the right place and large ones elsewhere has none.

`[0,-1]` is the shortest example. Both searches skip nothing for −1, and both skip two numbers for 0. In a sorted vector the numbers that aren't above −1 and those below 0 are the same ones, so the two counts would be equal.

**A test for a given vector:** let U(x) be how many numbers the last search passes, and L(x) how many the first one does. There is a common sorted vector exactly if U(x) = L(x+1) for every x below the largest number, and U is the whole length there (`criterion` in [Adjacent.antt](src/Adjacent.antt)).

**What is proved, and what isn't.** The proofs are about the two halvings, written as small functions on the ranks of the numbers. That Julia's searches are these halvings is tested, not proved: [search.jl](search.jl) tries all vectors of up to eight numbers from −1, 0 and 1 in rc1. At length 8, 4,851 of the 6,561 have no common sorted vector, and the test finds exactly these. It also has an example for each other length up to 1,024. Julia asks for a sorted vector and promises nothing for others, so another version may differ.

## Four limits of rules that look right

[cases.jl](cases.jl) runs these on rc1 and rc2. They say where theorems on other pages would be wrong if one read more into them.

- **`stack(A)` doesn't throw for every single value.** It does for `3` and for `fill(3)`, as in [unknown-inputs](../unknown-inputs) (C57). For `fill(fill(3))` it has an answer of size `()`, and for `[3]` one of size `(1,)`.
- **`map(F, xs)` and `map(x -> F(x), xs)` can differ** if `F` is a type whose constructor gives something else: the first throws a `TypeError`. It's known for vectors of one word (C92). With `Any[1, Flip(2)]` it comes at the second word, and the exception holds the whole vector that the other form returns.
- **`sum(skipmissing(xs))` can throw where `foldl(+, skipmissing(xs))` has an answer,** if `xs` has a missing value of a type of one's own. It works once `Missing` is in the element type, without any change to the numbers.
- **`findall(in(ys), xs)` isn't `findall(x -> x in ys, xs)` for a vector `ys`.** The first finds `NaN` and tells `-0.0` from `0.0`, the second does neither. For a `Set` they agree.

## Run it

On x86-64 Linux. Set `RATTLE`, `ANTT`, `JULIA` (1.14.0-rc1) and `JULIA_RC2` (1.14.0-rc2). It takes about half a minute.

```sh
bun docs/frontier/rfc02/collection-laws/check.ts
```
