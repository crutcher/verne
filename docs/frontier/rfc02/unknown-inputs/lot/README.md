# The first seven Base calls with unknown inputs

See [the next seven](SECOND.md) for methods 8–14 and [the last seven](THIRD.md)
for 15–21. Each page gives the commands to rebuild its images.

These are the methods in draw order. Each Julia file supplies paths to
the exporter. The claims are about arbitrary inputs of the indicated
types, with the usual capacity bound for vectors in the definition.

## Predictions before running

1. `acotd(n::Int64)` returns degrees. Divide one by the converted integer.
   For zero use π/2. For magnitude one or two reduce the absolute reciprocal
   about 1 or 1/2 respectively. For larger integers use the reciprocal
   directly, skipping the polynomial below 2^-27 in magnitude. Apply the
   split arctangent polynomial, restore the sign and multiply by 180/π.
   Every operation rounds to binary64. No exception.
2. `fill!(a::Vector{Int64}, x::Int64)` returns the same vector. Every
   element becomes x. Empty is allowed. No other storage changes.
3. `exp10(n::Int64)` converts n to binary64. Reduce by multiples of
   log10(2)/256 with a split constant, combine a polynomial with the two
   parts of a table entry and shift the exponent. Scale in two steps for
   subnormals. Return +0 below −323 and +∞ above 308. No exception.
   In both float calls a multiply-add rounds twice.
4. `isassigned(a::Vector{Int64})` has no index. The omitted dimension must
   have length one. Then the sole bits element is assigned. Expect exactly
   the test for length one, without mutation or exception.
5. `a -% b` for two Int64 vectors returns a fresh vector of pairwise
   differences modulo 2^64, even for equal operands. Different lengths
   throw DimensionMismatch. Neither input changes.
6. `searchsortedlast(a::Vector{Int64}, x::Int64)` starts at 0 and length
   plus one. Test the floor midpoint until the ends are adjacent. Replace
   the upper end if x is strictly smaller than the midpoint element in
   signed order, else replace the lower end. Return the lower end. On
   sorted data this counts elements at most x. No mutation or exception.
7. `reshape(a::Vector{Int64}, b::Bool)` requests zero elements for false
   or one for true. Mismatch throws DimensionMismatch. Otherwise return
   a different header sharing the data. The original stays intact.

## Reproduce

Work in `unknown-inputs` with the toolchain and scratch folder from the
[parent instructions](../README.md#run-it). Use rc1 with the generic
x86-64 target. Run one image or generation at a time. The image command
replaces the named image and registers it. It shortens the exporter's own
paths in comments and the source location of its recorded query methods.
It leaves methods, calls and return values alone.

```sh
nice -n 19 bun lot/image.ts acotd
nice -n 19 bun lot/compare.ts
nice -n 19 ./antt.sh check --no-cache -j 2 --process-memory 4GiB src
```

`compare.ts` runs 1,000 cases per method, including repeats. It counts
distinct argument expressions within each method and writes one closed
equality per case in scratch space. AnTT compares the value or failure tag
with the independent `answer` by reduction. Julia separately checks selected
storage effects and exception classes in [check.jl](check.jl).
Pass a basename such as `minus` for one set, or omit it for all 21.
The proofs concern calls in the exported model. They leave export,
inference and agreement with rc1 beyond the samples unchecked.

To time a single row including its imports, use the following loop.
The full check above shares the imports between rows.

```sh
for mod in Degrees Fill Exponent Assigned Empty SearchProof Reshape
do
  nice -n 19 ./antt.sh check --no-cache -j 1 --process-memory 4GiB "src/Lot$mod.antt"
done
```

## Scope

Five complete proofs keep the first committed statement. The sixth,
`acotd`, revises the heap contract. Both `fill!` and `searchsortedlast`
use generated replay and need induction and arithmetic in addition
to their invariants. The generator now covers the zero-index case of
`isassigned` too.

* [LotAcotd](../src/LotAcotd.antt) gives the exact operation tree, including
  the split constants and the order of Horner evaluation. The two extra
  `atan` probes supply reductions outside the integer reciprocal range.
  [LotAtan](../src/LotAtan.antt) checks the two constant powers in whole
  runs. The generator stops at the pause limit during the first power.
  The first contract predicted an unchanged heap.
  [LotDegrees](../src/LotDegrees.antt) proves the revised contract.
  Scalar broadcast needs the image's two recorded objects for a
  `return_type` query. It allocates both the header and the backing
  Memory of an empty Bool vector. The theorem `kept` protects live
  objects when the allocator supplies fresh names.

```sh
TRACE=1 nice -n 19 bun flatten.ts acotd LotAcotdPath --image LotAcotdImage --source trig.jl --line 1582
```

* [LotFill](../src/LotFill.antt) starts at the public method. Its
  `Claim` requires [a vector window](../src/LotWindow.antt) with legal
  capacity. It returns the very same header and preserves all unrelated
  lookups. The induction on the suffix follows [Fills](../src/Fills.antt).
  The last probe supplies a bounds throw that can occur at an arbitrary
  loop head. The induction excludes it for actual calls.

```sh
nice -n 19 bun lot/image.ts fill
nice -n 19 bun flatten.ts 'fill!' LotFillPath --image LotFillImage --source array.jl --line 368 --loop '_fill!:373' --window
nice -n 19 bun lot/compare.ts fill
```

* [LotExp10](../src/LotExp10.antt) specifies each operation. Its signed
  exponent is the arithmetic shift of the low Int32 by eight. The last
  test is signed k ≤ −53. [LotLookup](../src/LotLookup.antt) proves that
  the low byte selects the right tuple field using the general
  [word tuple lemma](../src/LotTuple.antt).
  [LotExponent](../src/LotExponent.antt) uses that fact after 469 moves
  and splits on the remaining tests. The table comes from rc1. Its
  agreement with the table in the image is part of the proof. The claim
  gives no bound on approximation error. The ordinary generator stops
  while trying to print a symbolic normal form for this method.

```sh
nice -n 19 julia -O1 --startup-file=no --threads=1 -C x86-64 lot/table.jl > src/LotTable.antt
nice -n 19 bun lot/image.ts exp10
nice -n 19 bun lot/compare.ts exp10
# To reproduce the limit separately
TRACE=1 nice -n 19 bun flatten.ts exp10 LotExpPath --image LotExp10Image --source math.jl --line 1346
```

* [LotAssigned](../src/LotAssigned.antt) calls the vararg method with
  zero indices. It reads the sole cell only for length one and returns
  a Bool without changing the heap. With the vector type and no indices, the
  generator checks the assignment read through the vector window.
  The proof splits on the length test.

```sh
nice -n 19 bun lot/image.ts isassigned
nice -n 19 bun lot/compare.ts isassigned
nice -n 19 bun flatten.ts isassigned LotAssignedPath --image LotIsassignedImage --source array.jl --line 231 --types 'Vector{Int}' --window
```

* [LotMinus](../src/LotMinus.antt) allows overlapping storage. For any
  valid lengths, `routed` reaches a state whose next step agrees with
  one step into `map(-, a, b)` or the mismatch helper with both axes and
  dimension one. Nonempty collection and the mismatch throw remain open.
  The generator follows the map path through a recorded inference answer
  from the exported heap, then reaches its pause limit.
  The error path builds a string through an IOBuffer.
  [LotEmpty](../src/LotEmpty.antt) finishes the two-empty-input case
  with fresh names and the image heap installed. The model allocates a
  fresh header and fresh storage. In rc1 a new header can reuse an input's
  empty storage. With no cells to mutate, the check compares the backing
  Memory objects directly using `===` and reports reuse separately.

```sh
nice -n 19 bun lot/image.ts minus
nice -n 19 bun lot/compare.ts minus
TRACE=1 nice -n 19 bun flatten.ts --image LotMinusImage --source deprecated.jl --line 623 --types 'Vector{Int},Vector{Int}' -- '-%' LotMinusPath
```

* [LotSearch](../src/LotSearch.antt) searches an open interval. Its
  `partition` proves that on sorted input the result separates values
  at most x from the larger ones. [LotSearchProof](../src/LotSearchProof.antt)
  proves the search for all input orders. Its invariant bounds the distance
  by the fuel plus one. That gives enough visits even with the extra
  adjacency test. The midpoint and its predecessor cannot wrap.

```sh
nice -n 19 bun lot/image.ts search
nice -n 19 bun flatten.ts searchsortedlast LotSearchPath --image LotSearchImage --source sort.jl --line 308 --window --loop searchsortedlast:203
nice -n 19 bun lot/compare.ts search
```

* [LotReshape](../src/LotReshape.antt) compares the size tuple with the
  Boolean converted to an integer. The allocator must have fresh names,
  as in [Growth](../src/Growth.antt). Both paths keep the input alive.
  The new header refers to the same Memory and offset. Mismatch creates
  a lazy message and throws DimensionMismatch before the caller's handler
  runs. With the argument types supplied, the generator stops at
  allocation beside the input array.

```sh
nice -n 19 bun lot/image.ts reshape
nice -n 19 bun lot/compare.ts reshape
nice -n 19 bun flatten.ts reshape LotReshapePath --image LotReshapeImage --source reshapedarray.jl --line 114 --types 'Vector{Int},Bool' --window
```
