# From lowered Julia to a checked computation

> **Two modules don't check against today's definition (1 January 2027):** `Reverse` and `Reversal`, the proof about `reverse!`.
> Since `9fc2b5fb54` (29 December) a call of a method with a `where` leaves a new type variable on the heap, and the script that writes this proof
> doesn't know that yet. For these two "proved" below means: for the definition before that commit. Every other module holds.
>
> Two statements grew with the definition:
>
> - `minimum`, `argmax`, `extrema` and `hypot` leave one type variable more in the heap. The type `LinearIndices{1,R}` makes it (`src/Variable.antt`).
>   Every object from before is as it was.
> - Since `9685218258` (31 December) the definition stops where Julia has two answers for a NaN. So `exp10`, `acotd` and `hypot` now also show that none
>   of their sums multiplies a NaN: their numbers stay below 2^1020 (`src/Ranges.antt`, `src/Quotients.antt`, `src/Roots.antt`).
>   `isqrt`, which stands under conditions on its floats, has three more of them.
>
> `bun ../check-folders.ts unknown-inputs` says whether this note is still needed.

Start with a Julia method and input types. The values are unknown. The definition
of Julia in [../definition](../definition) runs up to a test, a heap operation or
a loop head. `flatten.ts` asks AnTT for these stops, follows the branches and
writes a function on words and lists. Its proof replays the definition. A mistake
in a jump, heap update or move count has to survive that check.

The [first seven methods drawn from Base](lot/README.md),
[the next seven](lot/SECOND.md) and [the last seven](lot/THIRD.md)
have separate images, statements, path probes and comparisons with
Julia. They include calls the generator cannot handle yet. Run the lot
commands separately from `--all`.

How far the scripts get alone, with no line by hand: [1 of 20 methods](next-method) that a lot chose,
and after two general repairs [4 of 20 new ones](blind-20).

## Run it

Use Bun, Julia 1.14.0-rc1, AnTT and the Bazel toolchain of this checkout.
Set `EVAL_WORK` to an existing scratch directory. Set `RATTLE` to the Rattle
checkout if it is outside the usual sibling directory. `ANTT` and `JULIA` can
name the two executables. Run here, one generation at a time.

```sh
nice -n 19 bun flatten.ts --build s
nice -n 19 bun flatten.ts --build 'reverse!'
nice -n 19 bun flatten.ts --growth
nice -n 19 bun flatten.ts --all
nice -n 19 ./antt.sh check --no-cache -j 2 --process-memory 4GiB src
```

The first command exports the image, derives the sum, checks the whole library
and rebuilds [the Rattle crate](../plain-rattle). The second exports and checks
a heap function. It reports why there is no compiled result. The third rebuilds
the [growing vectors](#growing-vectors) examples. `--all` rebuilds
every selected example. It starts in scratch
space without the selected images or generated AnTT modules. It checks the
library with the cache off, runs the Base comparison, installs the outputs and
regenerates, compares and builds the Rattle sources. It restores the old files
on a failed check. Set `TRACE=1` for diagnostics.

For a quicker edit, set up the local project with `./antt.sh --version` and run
`bun flatten.ts s` or `bun flatten.ts countdown Countdown --image OtherImage --source other.jl`.
This uses an existing image registered in `src/Lib.antt`. The function's body always comes
from the image: `--source` only gives the file's name to look for there, and the
file itself isn't read. So a function of your own needs an image of its own first. Add `--line N` if the
function has several bodies in that file. This mode checks just the output module.
For a vector wrapper whose loop lives in another method in the same file,
add `--loop FUNCTION:LINE`. The scan enters that helper before looking for
back edges. The proof checks the wrapper, the loop and the caller return.
A loop header can have several layouts. The first uses its statement
number, such as `from22`. Later ones add a suffix such as `from22_2`.
Each has its own proof. They spend the same fuel on entry.
For one fixed-size vector, `--window` uses [Windows](src/Windows.antt)
with a capacity bound and arbitrary unused cells before and after the data.
Only the physical addresses in the replay change.
Use `--types 'Vector{Int},Vector{Int}'` to select vector arguments for a
generic two-argument signature. In standalone image mode, `--types` also
accepts `Int`, `Bool` and `Char`. For a `Number` parameter, select `Int` or
`Bool` (the default is `Int`). Give the actual argument list for
a Vararg method. For an operator starting with a dash,
put the options first and the name and module after `--`.

The scan splits Boolean arguments before entry. On read-only paths
it can read a recorded object at a constant field number. The replay
requires a caller lookup equal to the one in the image for every such
object. For a vector loop, `--loop-only` checks the loop from its head
and leaves entry and early returns to the caller. For a scalar word
loop, `--replay Module` reuses the equations from a generated module
and checks the machine proof again in the selected image.
For a proof with the image and operations supplied by other modules, use
`--replay Proof --bind Old=New,Another=Replacement`. This copies the proof,
changing only the specified imports from this library. AnTT checks every
move again. Check the final theorem against the intended public statement,
as the import list alone does not determine which call the proof covers.

## Add a function

For a fresh image and a concrete signature see [the next-method
experiment](next-method). The standalone command accepts these flags.

* `--dispatch` takes `--image` and `--types`. It makes arbitrary inputs
  of those types and checks that the definition chooses the requested
  event. `selected` in the generated proof states this equality.
  This also handles generic and variable-arity signatures. Use `Int`,
  `UInt64`, `Bool`, `Char` or `Vector{Int}`. Give a source and line when
  the image contains several bodies. Do not combine with `--loop`,
  `--loop-only` or replay.
* `--batch-tests` can ask about eight successive tests at once. A test
  with a known answer continues on that path. A symbolic test keeps
  both continuations. On a memory or step limit the script retries
  with one test at a time. With `--dispatch`, a vector wrapper with no back
  edge of its own also looks for a loop in a callee. The selected
  method object identifies the callee. This uses the existing frame
  proof for a single helper. It cannot supply the invariant or settle
  a new loop layout. All generated paths still need the final check.
* `--float-terms` with `--batch-tests` pauses at successful floating-point
  intrinsics. The scan gives a symbolic result a temporary name and
  splits comparisons on their Boolean value. The equation uses
  [the row on the original operands](src/FloatTerms.antt). AnTT replays
  the moves with the definition's own arithmetic. Large expressions,
  long paths and unsupported values can still stop generation.

For branches the probes did not enter, [extend the batch
export](../definition/tools/README.md#calls-outside-a-trace). A missing
method can change a successful call too. The scanner asks the
[ordinary call guard](../definition/README.md#checking-a-method-choice)
before advancing. A coverage refusal stops discovery. Throwing a
`MethodError` explicitly still takes the normal exception path. Re-export
old inputs before scanning. Existing closed-image proofs retain their own
judge and do not establish the completeness of a partial method table.

For a catalogue entry, use the following procedure.

Copy [base/reverse.jl](base/reverse.jl) to a new file in `base/`. Start the
filename with a lowercase letter and use lowercase letters, digits and single
underscores between words. Define the function there or call one in Base. Small numbered
`t001()` probes with scalar answers collect the methods needed on each path.
Include error paths and paths possible at an arbitrary loop head. The theorem
starts at the selected function, with no restriction to the probes' values.

In the Julia comment headed `#= flatten`, put a single JSON line giving
`function`, `types` (`Int` or `Vector{Int}`) and a fresh capitalized `module`.
The types specialize untyped arguments and check the selected signature.
The module names `Lib`, `Fuel` and `Return` are reserved.
For Base add the recorded source basename and method line. For the reverse
wrapper, `loopLine` selects the inner method. For a supported word function set
`"compile":true`. Finish the block with `=#` on its own line. Run
`bun flatten.ts --build NAME`. The filename supplies the image name.

An optional AnTT invariant follows the JSON line. First omit it to see the
arguments of `fromN` at each loop head N. The generator includes it in the
checked module. For reverse the two ends have equal length and reversing the
middle finishes the job. [Reversal](src/Reversal.antt) proves this by induction
with [Exchange](src/Exchange.antt), then applies the generated theorem to the
one-argument call. The invariant alone does not prove the induction.

## Which theorem to use

* `plain f` spends one fuel per loop head. `none` means the fuel ran out.
  `measured` takes a successful result to the caller's observation after exactly
  `moves f` quiet moves. `computed` hides the count. An arbitrary receiving frame
  gets the result through Julia's own return operation.
* For pure words, `tracks k` relates the top-level call to `plain k` in both
  directions. A return by move k needs at most k fuel. See [Return](src/Return.antt).
  Heap changes and exceptions have a forward theorem with a separate `Post`.
* For an explicit callee or statement cut, [prefix.ts](prefix.ts) writes
  `path_*` lemmas with the required callee returns or continuation as premises.
  They count the intervening moves. They supply no unconditional result or fuel
  bound for the omitted code. [Caller.twice_is](src/Caller.antt) uses the
  sum theorem twice for `0 ≤ n < 2^63`. The [Base](base/README.md) theorems
  for `gcd` and `lcm` cover every pair of 64-bit words.

The handwritten clients keep their earlier statements. Some generated
steps have moved inside larger proofs. For example, the 24-move branch
formerly called `S.l3_path_st` is now two steps of 7 and 17 moves inside
[`S.path3`](src/S.antt). Use `measured` for the whole call.

## What the caller sees

* [programs.jl](programs.jl) has branches, loops, a Ref, a mutable field and
  vectors. [WordSums](src/WordSums.antt), [Plus](src/Plus.antt) and
  [Fills](src/Fills.antt) supply fuel and mathematical results under their
  stated size bounds.
* [extras.jl](extras.jl) uses two allocations and a two-field object. A
  [history](src/History.antt) records births and edits, newest first. Replay
  uses the caller's maker and heap. A new object has a name and no address.
  [Rounds](src/Rounds.antt) accounts for every object of the descending loop, including those no longer reachable
  from local variables. The existing single field carried around a loop keeps
  its explicit location and lookup theorem.
* In the fixed layout of [Arrays](src/Arrays.antt), a vector has a header,
  a zero-offset Memory, contents and spare cells.
  [Both](src/Both.antt) allows either identical descriptors or separate storage.
  Writing through either argument preserves the spare cells and all other
  lookups. [Examples](src/Examples.antt) includes aliasing, short vectors and
  a partially written destination. A bounds error, a thrown word or a
  self-contained exception struct (including MethodError) stops
  immediately before unwinding. The caller may have a handler.

These statements concern quiet execution in the exported image at its final
world. Lowering and export are outside the proof. The examples establish
results for selected methods, with no coverage claim for Base as a whole.
There is no general solver for fuel, dispatch, exceptions or allocation.
Local histories handle up to two fresh objects with initialized word fields
between loop heads. Those references cannot cross a back edge. Caller objects
are one single-word box or up to two vectors. Overlapping windows, changing
capacity and general object graphs are outside the fixed layout.

## Growing vectors

Start with [Windows.Holds](src/Windows.antt). `Holds p xs keep h` says that
the vector named p holds the list xs in heap h. It hides the header layout,
the backing Memory and the cells on both sides. Unused cells can hold any
value or be unassigned. Every name selected by keep must differ from both
the header and the Memory. `Same keep h h′` preserves the object at each
of those names. It says nothing about objects reached through its fields.
To protect another vector, protect both of its objects.
[Concat.Pair](src/Concat.antt) does this for two separate vectors.

For a call that can allocate, supply [Free and Live](src/Growth.antt).
The current maker's future names are unused and the protected names exist.
A successful push returns the **same vector name** with the longer list,
preserves the protected lookups and gives back Free. The next call can
use this result directly. Old storage can remain in the heap.
`Back` follows the definition's moves to the receiving frame. It keeps the
caller, the other tasks and the numbers and addresses given so far, and
takes the heap and the makers from the result. These are forward proofs at the exported image's final world.

| Call | Theorem for callers | Result |
|---|---|---|
| `a[k+1]`, `setindex!(a, y, k+1)` | [Index.getindex and setindex](src/Index.antt) | For k below the length, read the word or change just list position k. Windows also covers the primitive operations. |
| `push!(a, y)` | [Append.push and all](src/Append.antt) | Append y. The first rule takes a length bound. The second covers every Holds input, including size errors. |
| `squares(n)` | [Squares.whole](src/Squares.antt) | Push the squares from 1 to n modulo 2^64. Nonpositive inputs give an empty vector. The size error retains the last successful prefix. |
| `pop!(a)` | [Pop.pop and pop_empty](src/Pop.antt) | Return and remove the last word, or reach the ArgumentError throw on an empty vector. |
| `append!(a, b)` | [Concat.concat and all](src/Concat.antt) | Concatenate two separate vectors, preserving b. The second rule includes size errors. No self-append or shared storage. |
| `collect(1:n)` | [Collected.whole](src/Collected.antt) | The increasing list from 1 through n, empty for n ≤ 0, or a size error. This is a unit range of Int64. |
| `filter(iseven, a)` | [Filtered.whole](src/Filtered.antt) | A separate vector of the even words in order. The predicate tests signed remainder by two against zero. |
| `resize!(a, n)` | [Resizing.whole](src/Resizing.antt) | Every Int64 request. Shrinking keeps the requested prefix. Growth keeps the old list and exposes cells of unspecified contents. Negative lengths, size errors and signed overflow have separate results. |

### Where growth stops

Use zero-based offsets. Let o be the number of cells before the data,
m the capacity and n the requested **total** length. For growth by d,
n is the old length plus d. The order matters.

1. If the tail has at least d cells, update the size.
2. Otherwise Julia checks the additions for n and o + n. If
   `o > n + floor(n/4)`, move the data to offset `floor(n/8)` within
   the same Memory. The proof follows the copy and the cleanup loop.
3. Otherwise request `max(overallocation(m), o + n)` cells. Copy the old
   list at offset o, link the new Memory and update the size.
   [Room.Blocked](src/Room.antt) gives the exact allocation failure test
   when the sums fit. [GrowEnd](src/GrowEnd.antt) runs both growth methods.

The definition's [memorynew](../definition/src/Memory.antt) accepts an
Int64 Memory of m cells exactly when `9*m < 2^63`. Nine is one plus the
stride. The largest capacity is **1,024,819,115,206,086,200**.
A new object has no numeric address. The definition gives one when a program
asks, `publish` in [Verbs](../definition/src/Verbs.antt), and growth never
does. The proofs describe the definition's heap, with no prediction about
available RAM on a Julia host.

For one push the allocation request in step 3 is always
`overallocation(m)`. [Capacity](src/Capacity.antt) derives it from the
word operations. With b significant bits in m, it is
`m + 3*2^floor(7*b/8) + floor(m/8)`. In step 3 the first failing m is
**898,940,725,621,310,856**. A vector above this threshold can still have
spare cells or move to the front. [Append.Full](src/Append.antt) includes
all three conditions. For an old length k, `Append.push` guarantees success
whenever `k + (k+1) + floor((k+1)/4)` is below that threshold.
At the largest valid length every push reaches the size error.
[Prepare.Refused](src/Prepare.antt) identifies the ArgumentError operation
and its step, with the heap unchanged at the failing request.

No ordinary Int64 Memory can hold `typemax(Int)` words. For a hypothetical
full header and Memory of that length [Overflow.largest](src/Overflow.antt)
reaches Julia's OverflowError throw on the first addition. A real
`resize!` request can overflow the second addition when o is positive.
The proof records the lazy message and its operands. Error results stop
before a caller handles the exception.

### How to use the script

`nice -n 19 bun flatten.ts --build 'push!'` refreshes the whole
[push image](base/push.jl) because the methods call one another.
`--growth` also refreshes the [range image](base/range.jl).
Both start without the selected images and generated proofs in scratch.
The whole library must check there with the cache off. No Rattle code is
generated for these examples.

The `proof` field chooses a rule for a particular shape of lowered code.
[tape.ts](tape.ts) takes move counts from small executions. Each generated
proof checks the steps again on variables. The counts, concrete outputs
and TypeScript templates carry no proof authority. Some handwritten rules
name rc1 function numbers, slots and statements. A different export may
need new rules. Ordinary path generation cannot automatically substitute
these theorems into arbitrary callers.

The counted builder checks the squares loop in [base/push.jl](base/push.jl)
and the cubes variant in [beyond.ts](beyond.ts). Both start with `Int[]`,
loop over `1:n` and push once per visit. For squares the caller describes
the list after k visits in three lines.

```antt
abbrev pub prefix : ℕ → List ℕ
prefix zero = []
prefix (suc k) = join (prefix k) [ suc k * suc k % 2 ^ 64 ]
```

For both loops, [builder.ts](builder.ts) reads the pushed word and generates
the length proof and induction. The expression matters even when the loop
stays the same. With `i*(i+1)` in place of `i*i`, the script cannot print
the expression as AnTT. It stops before checking the invariant.

[Builder](src/Builder.antt) follows the capacity sequence starting at zero.
[BuildLoop](src/BuildLoop.antt) uses it to cover every input word.
After 150 growths the capacity reaches **928,768,840,709,055,096**.
Once the vector reaches that length, the next push fails.
Collection reserves the whole result at once,
so its limit is the maximum capacity.
Filter writes each candidate before deciding whether to advance. It then
calls `resize!` and `sizehint!` on the accepted prefix.

### Cost in lines

Each row charges shared work once. The TypeScript column includes the
handwritten proof templates. The last column counts their checked AnTT
output. The three lines of the invariant above count only as hand work.

| Part | Hand AnTT | Hand TypeScript | Generated AnTT |
|---|---:|---:|---:|
| Trace, registration and changes to existing files | 96 | 162 | 0 |
| Holds, getindex and setindex! | 367 | 0 | 0 |
| Shared growth, copy, allocation bound and cleanup | 1,317 | 178 | 554 |
| push! | 136 | 61 | 63 |
| Signed overflow in push! and resize! | 141 | 0 | 0 |
| squares and the counted loop rule | 194 | 138 | 115 |
| pop! | 90 | 85 | 114 |
| append! and copyto! | 348 | 69 | 76 |
| collect(1:n) | 129 | 144 | 177 |
| resize! | 202 | 184 | 265 |
| filter, iterate and sizehint! | 431 | 186 | 222 |
| **Total** | **3,451** | **1,207** | **1,586** |

Counts use `wc -l` including comments and blanks. For pre-existing files
they use additions from `git diff --numstat 844dd8bf2`. The first row
includes Trace, tape.ts and the module index. The growth row includes
Capacity, CopyCells, CopyRun, Relocate, Growth, Unset, Prepare and Room.
The two exported images add 9,801 and 4,763 lines. The Julia examples,
probes and selections in push.jl and range.jl occupy 72 lines together,
including the three invariant lines. The separate check below adds 40
TypeScript lines and seven Julia lines.

### Three refusals in the ordinary generator

Run `nice -n 19 bun beyond.ts`. In scratch it first replaces squares with
cubes, changes the prefix formula and checks the new builder with the same
rule. It then exports [three other callers](base/beyond.jl) and checks the
ordinary generator's first refusal for each.

| Caller | First stop |
|---|---|
| `pushfirst!(a, x)` | The word printer cannot express a nested conditional in the path. |
| `sizehint!(a, n)` | The ordinary generator stops at the Memory capacity read. [Hint.trim](src/Hint.antt) covers the specific call with n equal to the current length. |
| `[i for i in 1:n if iseven(i)]` | The generator encounters an unrecognized heap read at an image object. The comprehension takes a different path from the vector filter. |
