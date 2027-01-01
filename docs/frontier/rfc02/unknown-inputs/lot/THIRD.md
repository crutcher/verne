# Base methods 15–21

These are the last seven calls of the draw. Each image has its own probes.
The proofs follow calls with default keywords in each exported image.
They assume faithful export, recorded inference answers and primitive
semantics. They stop at return or just before exception unwinding.
The caller may have a handler. Each vector needs distinct header and
storage objects. Its window may have unused cells on both sides. Nine
times the backing capacity must be strictly below 2⁶³.

## Predictions before running

15. `stack(n::Int64)` throws a BoundsError on index one of an empty
    Int64 vector. Both axis tuples are empty. After splatting, the two
    arguments to `similar` give it the shape of the placeholder range
    `1:0`. The first copy therefore fails. Expect no change to old objects.
16. `issubset(a::Vector{Int64}, b::Int64)` returns true exactly when
    every element equals b. This includes the empty vector. No write or throw.
17. `hypot(x::Int64, y::Int64)` returns a binary64 value. Convert each
    signed input, take magnitudes and divide by one. Put the larger in a
    and the smaller in b. If b ≤ a × sqrt(2⁻⁵³), return the larger magnitude.
    Integer magnitudes need no rescaling. Otherwise set h = sqrt(a×a + b×b).
    If h ≤ 2×b, put d = h−b and c = d×(d−2×(a−b)) + a×(2×d−a).
    Otherwise put d = h−a and c = d×d + (b×(4×d−b) + (2×d)×(a−2×b)).
    Return ((h−c/(2×h))×1)×1. Round every operation to binary64, including
    each product before adding. No exception.
18. `extrema(a::Vector{Int64})` throws ArgumentError for empty input.
    Otherwise return the pair of least and greatest elements in signed
    order. No mutation.
19. `all(n::Int64, a::Vector{Int64})` returns true on empty input.
    Otherwise calling n on the first element throws MethodError. No write.
20. `maximum(c::Char)` returns c with all 32 bits intact, even for
    malformed encodings. No throw.
21. `issorted(a::Vector{Int64})` is true exactly when no adjacent pair
    decreases in signed order. Empty and singleton vectors pass. No write
    or exception.

## Reproduce

Use the [parent setup](../README.md#run-it) in `unknown-inputs`. Prefix each
command with `nice -n 19` on a shared machine. Each image command registers
the image. Use rc1 with `-C x86-64` throughout. For a cold check, including
imports, substitute the proof module for NAME below.

```sh
./antt.sh check --no-cache -j 1 --process-memory 4GiB src/LotNAME.antt
./antt.sh check --no-cache -j 2 --process-memory 4GiB src
```

### 15. A scalar stack

```sh
bun lot/image.ts stack
bun flatten.ts stack LotStackPath --image LotStackImage --source abstractarray.jl --line 2916 --types Int
bun lot/compare.ts stack
```

The middle command stops at the MemoryRef in the new header.
[LotStackProof](../src/LotStackProof.antt) uses the existing empty
vector construction. The caller needs fresh names and two objects
from the recorded inference query at 323 and 324.
[LotStack](../src/LotStack.antt) requires a fresh header and fresh
backing storage in the model. The rc1 comparison keeps the failing
destinations alive and counts both identities separately. It finds
1,000 distinct headers sharing one empty store. The sample equation
compares the index. Julia checks the exception and the empty vector.

The BoundsError contradicts the default shape rule in rc1
`base/abstractarray.jl:2828–2833`.
For example, `size(42)` and `size(first(42))` are both `()`, but
`stack(42)` throws. A concrete inferred return type in this draw
does not ensure that any input returns.

### 16. Membership in one number

```sh
bun lot/image.ts issubset
bun flatten.ts issubset LotIssubsetPath --image LotIssubsetImage --source abstractset.jl --line 339 --types 'Vector{Int},Int' --window
bun lot/compare.ts issubset
```

[LotSubsetProof](../src/LotSubsetProof.antt) consumes one list cell
per iteration. The generated bounds error is excluded with the
same prefix lemmas that serve addition and filling. Repeated elements
can take the loop all the way to the end.

### 17. Two integer legs

```sh
bun lot/image.ts hypot
bun flatten.ts hypot LotHypotPath --image LotHypotImage --source math.jl --line 750 --types Int,Int
bun lot/compare.ts hypot
```

The generator now accepts `Number` but stops at the Float64 cells.
[LotHypot](../src/LotHypot.antt) includes the infinity and rescaling
branches even for the integer specialization. [LotSquares](../src/LotSquares.antt)
uses the IEEE lemmas in RattleSep to rule out a negative square-root
argument. [LotDistance](../src/LotDistance.antt) proves the floating
helper for legs that are 0 or from 1 to 2^64, as those of integers are
([Roots](../src/Roots.antt)). It needs that since the definition stops
where a multiply-add of a NaN has two answers. [LotHypotProof](../src/LotHypotProof.antt)
uses [LotTwo](../src/LotTwo.antt) to account for a temporary vector.
The caller supplies the image objects and fresh names. The inference
query reads objects 466–468. The comparison checks all result bits.
The separate `from_image` theorems for stack and hypot start with the
actual exported heap. They discharge the allocation and lookup conditions.
The temporary vector's index type leaves one type variable in the heap.
The hypot theorem retains both rescaling guards. Integer inputs never
take the one for small legs (`Roots.not_tiny`). Whether they always skip
the one for large legs remains unproved.

### 18. Signed extrema

```sh
bun lot/image.ts extrema
bun flatten.ts extrema LotExtremaPath --image LotExtremaImage --source reducedim.jl --line 997 --types 'Vector{Int}' --window
bun flatten.ts getindex LotExtremaRead --image LotExtremaImage --source essentials.jl --line 1073 --window --types 'Vector{Int},Int'
bun flatten.ts extrema LotPairInterval --image LotExtremaImage --source reducedim.jl --line 997 --types 'Vector{Int}' --window --replay LotLeast --bind LotMinimum=LotBounds
bun flatten.ts extrema LotPairShort --image LotExtremaImage --source reducedim.jl --line 997 --types 'Vector{Int}' --window --replay LotShort --bind LotMinimum=LotBounds,LotMinimumImage=LotExtremaImage,LotLeast=LotPairInterval,LotReduce=LotPairReduce
bun flatten.ts extrema LotPairBlock --image LotExtremaImage --source reducedim.jl --line 997 --types 'Vector{Int}' --window --replay LotBlock --bind LotMinimum=LotBounds,LotMinimumImage=LotExtremaImage,LotLeast=LotPairInterval,LotReduce=LotPairReduce
bun flatten.ts extrema LotPairSplit --image LotExtremaImage --source reducedim.jl --line 997 --types 'Vector{Int}' --window --replay LotSplit --bind LotMinimum=LotBounds,LotMinimumImage=LotExtremaImage,LotLeast=LotPairInterval,LotReduce=LotPairReduce,LotBlock=LotPairBlock
bun flatten.ts extrema LotPairProof --image LotExtremaImage --source reducedim.jl --line 997 --types 'Vector{Int}' --window --replay LotMinimumProof --bind LotMinimum=LotBounds,LotMinimumAxes=LotPairAxes,LotMinimumImage=LotExtremaImage,LotLeast=LotPairInterval,LotReduce=LotPairReduce,LotBlock=LotPairBlock,LotSplit=LotPairSplit,LotShort=LotPairShort
bun lot/compare.ts extrema
```

Direct discovery stops at ArgumentError. The remaining commands
use a window reader and the proof of minimum. The replay copies
proofs with new imports. AnTT checks the slot layout, step counts,
loop invariants and recursive splits in the new image. See
[LotPairReduce](../src/LotPairReduce.antt) for the image parameters
and the two comparisons. The original [statement](../src/LotExtrema.antt)
breaks high ties to the right, like the general real method. The
integer max at rc1 `base/int.jl:595–598` breaks them to the left.
[LotBounds](../src/LotBounds.antt) proves the two folds agree on
all lists of 64-bit words. The difference matters only if a raw
natural outside the word range is used to represent the same bits.

### 19. An integer as a predicate

```sh
bun lot/image.ts all
bun flatten.ts all LotAllPath --image LotAllImage --source reducedim.jl --line 1011 --types 'Int,Vector{Int}' --window
bun lot/compare.ts all
```

The image includes the failed call on the first item. The script
keeps an exception made of values as a value, with all its fields.
AnTT checks the throw before unwinding. [LotAll](../src/LotAll.antt)
requires the integer, the one-element argument tuple and the world's
number in this image. The comparison checks the first two fields and
the exception class. The running process has its own world number.

### 20. A character

```sh
bun lot/image.ts maximum
bun flatten.ts maximum LotMaximumPath --image LotMaximumImage --source reduce.jl --line 718 --types Char
bun lot/compare.ts maximum
```

The return value must have exactly the original bits. The probes
include malformed input. The generator's job here is to follow
`mapreduce` on a one-element iterator (`base/char.jl:259`).

### 21. Nondecreasing words

```sh
bun lot/image.ts issorted
bun flatten.ts issorted LotIssortedPath --image LotIssortedImage --source sort.jl --line 86 --loop issorted:48 --types 'Vector{Int}' --window
bun lot/compare.ts issorted
```

The out-of-range probe supplies the generic reader with the
`_throw_boundserror_indices` method. Without it the exported image
would turn that path into a missing-method exception.

The keyword wrapper and the loop have the same name. Their arities
differ. At the loop header, statement 22, the last iteration can
bring `nothing` instead of a pair. A loose cell already accepts either.
A slot with fixed fields needs a second layout. [LotSortedProof](../src/LotSortedProof.antt)
uses one visit per remaining comparison, plus the final visit on
`nothing`. The empty input skips the loop.

## Reproduce the comparison and count the lines

From `unknown-inputs`, use one command for all seven comparisons.
The sample sets are also included in the default run with no arguments.
The script counts distinct input expressions within each method.
The equations compare results and selected exception fields. The
samples omit full heaps and the world number in MethodError.
The cases include signed and raw character edges, lengths 15 and 16,
and lengths 1024 and 1025 on either side of the block boundary.
Run the cold check after generation finishes.
Use either one worker or two for the whole library.

```sh
nice -n 19 bun lot/compare.ts stack issubset hypot extrema all maximum issorted
nice -n 19 ./antt.sh check --no-cache -j 1 --process-memory 4GiB src
nice -n 19 ./antt.sh check --no-cache -j 2 --process-memory 4GiB src
```

Each name in the table expands to `src/LotNAME.antt`. Use `wc -l` on each
group, including comments and blank lines. The images, scripts, Julia
probes and sample equations are separate. The generator's replay
copies include the earlier invariants, which remain hand-written in
the source proof.

Count the induction statements at `LotSubsetProof:25–26` and
`LotSortedProof:24–26` as new invariants. For extrema count only
the replay output including its headers. The cost of preparing
minimum for reuse belongs to the change in the source modules.

| Method | Generated | Hand |
|---|---|---|
| stack | — | Stack, StackProof |
| issubset | IssubsetPath | Issubset, SubsetProof |
| hypot | — | Hypot, Distance, Squares, Two, HypotProof |
| extrema | ExtremaRead, PairInterval, PairShort, PairBlock, PairSplit, PairProof | Extrema, Bounds, PairReduce, ExtremaProof |
| all | AllPath | All, AllProof |
| maximum | MaximumPath | Maximum, MaximumProof |
| issorted | IssortedPath | Issorted, SortedProof |

For a smaller trial of replay, use the following instead of generating
`LotExtremaRead` from the reader's paths. The body should be the same
apart from the extra line identifying the replay source.

```sh
bun flatten.ts getindex LotExtremaRead --image LotExtremaImage --source essentials.jl --line 1073 --types 'Vector{Int},Int' --window --replay LotMinimumRead --bind LotMinimumImage=LotExtremaImage
```

## Check the original examples

Use the [parent commands](../README.md#run-it) in a disposable checkout
with a sibling Rattle checkout or `RATTLE` set. The `--all` workflow
also writes to the Rattle example next door. For the baseline, start
at `1607f7a70`. Check the image changes with the commands below.
The first comparison drops the two lines for each text declaration.
The second compares the declarations as a multiset including their bodies.
Both must match for a change confined to the order of these declarations.

```bash
nice -n 19 bun flatten.ts --all
git diff --stat
for image in Base Extras Programs Push Range Reverse
do
    file="src/${image}Image.antt"
    old="$EVAL_WORK/${image}.before"
    git show "HEAD:./$file" > "$old"
    rest='/^abbrev .* : Text$/ {getline; next} {print}'
    pairs='/^abbrev .* : Text$/ {h=$0; getline; print h $0}'
    cmp <(awk "$rest" "$old") <(awk "$rest" "$file")
    cmp <(awk "$pairs" "$old" | LC_ALL=C sort) <(awk "$pairs" "$file" | LC_ALL=C sort)
done
```

For a regression on one of the first seven methods, rerun the
[isassigned command](README.md#reproduce) with its existing image.
The Vararg, Bool, recorded-field and tuple support already present
in the second group remains available.
