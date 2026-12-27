# Specialising the Julia definition to one method

**Loops over vectors.** The blind results were **6 of 20** and
**10 of 20** from 52 qualifying methods. Repeating the first draw
after repairs gave **7 of 20**. See [the vector tables](VECTORS.md),
[the draw](#drawing-methods-that-loop-over-a-vector) and
[the check against Julia](#checks-inside-the-loop).

**Earlier unrestricted draws.**
**25 of 30** [new methods](fresh.tsv) melted. **20 of 30** also
returned a value on at least half of eight inputs. The other five
successes only threw. The [tables](TABLES.md) give every result,
graph size and first stop. The [previous draw](lot.tsv) went from
19 to 26. All ten controls kept working.

To melt a method, specialise the [Core interpreter](../one-evaluator/)
to the method's entry frame. The result is a graph of operations on
data. It must run up to the move that returns or throws to an unknown
caller. That last move belongs to the interpreter. No rewrite selects
a Julia method by name. The comparison target is the exported
[definition](../definition/). This is an experiment without a proof of
the specialiser or a claim about all Julia calls.

## Reproduce the vector tables

In this directory, with Bun and the checkout alone, run

```sh
nice -n 19 bash repeat-vectors.sh --read
```

This checks both rankings against [the pool](vector-pool.jsonl),
checks the [archived results](../../../../desk/own/vectors) and
prints [VECTORS.md](VECTORS.md). The method headers, argument roles
and witnesses are in [first.jsonl](first.jsonl) and
[second.jsonl](second.jsonl). Raw rows include the first stop with
its call path, instruction counts and both caller contexts.

For a new execution, set up the absolute paths and normal forms in
the next section. Use a fresh scratch directory. Set `JULIA` to
the Julia 1.14.0-rc1 executable. Then run

```sh
nice -n 19 bash repeat-vectors.sh
```

This runs one worker at a time. Allow time for the seventy earlier
entries, five exports, screening, three trials and their cost checks.
Julia runs at `-O1 --startup-file=no --threads=1 -C x86-64`.
The script checks the pool byte for byte before compiling the two
lists. It writes generated files to `EVAL_WORK`. GNU timeout limits
each method to 598 seconds plus two seconds to exit. A failed trial
worker counts as a failure. A failed measurement of cost stops the
script. Only a first encounter can be blind.

Use `nice -n 19 bash repeat-vectors.sh --llvm` for just the Julia
comparison. It needs Bun, Julia and scratch. It writes optimized IR
under `llvm/` and extracts numbered lines to `llvm.txt`. See the
[archived excerpts](../../../../desk/own/vectors/llvm.txt).

## Reproduce the earlier tables

Use Bun, GNU timeout, a writable scratch directory and the
[one-evaluator toolchain](../one-evaluator/README.md#build-and-try-it).
No Bazel build is needed. Run here. Export `EVAL_WORK`, `RATTLE` and
`ANTT` as absolute paths for scratch, the Rattle checkout and the
AnTT executable. On a new checkout initialise
the definition project with `../definition/check.sh --version`.
`TERM_DIR` holds the shared normal forms `step` and `code`. It defaults to
`desk/own/before/term` at the repository root. To generate them in scratch,
use `export TERM_DIR="$(JOBS=1 nice -n 19 bun ../one-evaluator/generate.ts)/work"`.

```sh
SAMPLES=32 STARTS="$(JOBS=1 nice -n 19 bun prepare.ts)" \
  IMAGES="$(JOBS=1 nice -n 19 bun images.ts)" \
  JOBS=1 nice -n 19 bun experiment.ts
```

[experiment.ts](experiment.ts) uses both committed lists. Standard output
is the [tables](TABLES.md). Each worker gets ten minutes, including checks.
Workers run one at a time. A timeout or crash stays in the denominator.
Each pass replaces its raw JSONL file in scratch. Use a separate directory
for concurrent experiments. Add `--old` or `--fresh` for just one group.
Use `--read DIR` to recheck the rows in DIR and print the tables without
compiling. The first group uses the first 32 deterministic inputs per
control and the previous eight per drawn method. The latter rotate
integers 0–7, printable characters, booleans and vectors of length 0–4.
This keeps all five runs paired. To check the archived measurement
with just Bun, run the following from this directory.

```sh
nice -n 19 bun experiment.ts --read ../../../../desk/own/wider | cmp - TABLES.md
```

Set the variables in the shell. Some versions of Bun lose assignments
to `process.env` on the way to a child. For repeated use, export
`STARTS="$(JOBS=1 nice -n 19 bun prepare.ts)"` and set `IMAGES` as below.
Then the main command is `SAMPLES=32 JOBS=1 nice -n 19 bun experiment.ts`.
To repeat the earlier 1,000-input control experiment separately, run
`SAMPLES=1000 JOBS=1 nice -n 19 bun table.ts controls`.

To reproduce the lists independently of specialisation, use all images.

```sh
export IMAGES="$(JOBS=1 nice -n 19 bun images.ts)"
nice -n 19 bun pool.ts > "$EVAL_WORK/pool"
nice -n 19 bun draw.ts "$EVAL_WORK/pool" original | cmp - lot.tsv
nice -n 19 bun draw.ts "$EVAL_WORK/pool" | cmp - fresh.tsv
```

## Choosing methods and inputs

[pool.ts](pool.ts) scans all 20 exported images. It visits 2,624 method
bodies, including copies. It tries singleton functions and constructors,
using Int64 for open constructor parameters. It requires an argument.
For varargs it tries zero trailing arguments if there is a fixed
argument, then one if still needed. After a type filter it asks Core
to dispatch. The selected method object must match.
No body executes during the draw. Each signature and source location
gets one ticket, preferring Programs and Extras. The argument pool in
order is Int64, UInt64, Bool, Char and Vector{Int64}. The first witness
supplies the call. A second witness can qualify for the Char stratum.

The pool excludes the [ten controls](original.ts), leaving 283 tickets.
[draw.ts](draw.ts) excludes all witnesses of each header in the
[first draw](lot.tsv). It orders the other 253 by SHA-256 of the seed
`20261227/melt-wider`, a slash and the source header. It takes the first
unused methods for three writes, three reads, four loops, two mentions
of throw, three of new, one each of Char, Bool and UInt64, then two
calls. Unfilled places go to the full pool. Strata use body text or
types. A reference to a setter does not guarantee that a write executes.
This sample cannot estimate a frequency in arbitrary Julia programs.

The [new input rule](inputs.ts) uses types, positions and trial number.
The first six integer rows are all ones, all twos, 1/2/3/4, 2/3/4/5,
2/2/4/4 and 1/3/3/5. This supplies small positive steps and divisors
and equal or increasing bounds. The last two are 0/1/2/3 and 4/3/2/1.
Repeat the final scalar if needed. Vectors have lengths 3, 4, 4, 5, 5,
6, 0 and 1 with elements 1–5 and a spare cell. On trials 1, 4 and 7
all vector arguments refer to the same object. Booleans alternate.
Characters include digits, letters, space and punctuation. A throw
helper or a call with an unsuitable generic argument can still always
throw. No row is replaced on account of its outcome.

## What counts

A graph starts at statement 1 of a selected method. Its output after
each move is the whole state, including the heap and suspended callers.
At the first projection of the unknown stack below the entry frame,
[specialise.ts](specialise.ts) probes the rest of that move with an
empty tail. Only return or uncaught throw permits handoff. It discards
the probe and leaves that move to Core on the original state. A nested
return to a known frame stays compiled. [prefix.ts](prefix.ts) can stop
on any move budget, including zero.

* **Melted** requires at least one handoff and no early resume, definition
  stop or host request in any emitted arm, including unsampled arms.
  [audit.ts](audit.ts) inspects the instructions in every arm.
  It admits construction, arithmetic, copies, branches, jumps and handoffs,
  plus text equality, map writes, cell loads, stores, reloads, list repetition
  and rounding. See [native.ts](native.ts) for the native operations. The
  compiled prefix and handoff tests must have zero observed reads of
  marked code and definition data. Every sample must pass the binder,
  hand off and match the interpreter at every checked state.
* **Both** also requires an ordinary return on at least four of the
  eight inputs. Count the result with an empty stack once. An exception
  caught in the suspended caller never supplies a normal return for
  this score. A failed graph can have eight normal results after falling
  back to Core and score in neither column.
* [measure.ts](measure.ts) compares the compiled trajectory with
  [direct Core execution](counter.ts), both alone and over a caller.
  A drawn method's caller enters through Core with a handler. After
  handoff or early resume, direct execution with a separate cache
  continues the comparison. Checks continue through termination and
  at least move 50, including caller moves and stasis. A drawn input
  reaching the 2,000-move cap before termination fails the method.
  Controls allow 10,000 moves and additionally check an empty-stack
  graph and [independent results](samples.ts).
* The first stop is the first obstruction in breadth-first block order
  and arm order within a block. It need not be reachable on the examples.
  A trajectory limit is reported first only if the graph had no earlier
  obstruction. Graphs allow 2,048 blocks, 32 forks in one block, 16
  explicit arms plus a default per dynamic case and ten million visits
  per reduction path.
* Size counts one instruction per emitted operation, copy and exit.
  Constants and register operands are immediate. A scan, list allocation
  or update can take linear time even when charged once. Entry dispatch,
  checking and register binding are separate. These are code sizes.
  They give no speed comparison.

## What the passes change

**Header.** Entry assumes a canonical state matching the selected
world, frame layout and argument types, one task without an active
exception, thread zero and quiet input. The caller, allocation count
and heap can vary. The binder checks a vector's two header cells.
It binds the reference, offset and logical length separately. The
binder relies on dispatch and the state encoding for the rest of the
entry contract. It does not validate arbitrary heaps.

**Store.** Follow each bound reference, look up the actual backing row,
check its declared type and scan every cell, including spare capacity.
Bind the list and its physical length. A missing row or a non-matching
shape declines unchanged before the first move. The supported elements
are present bit patterns. An Int64 that still carries a place is a
different representation. The header length supplies no permission to
index the store.

[Memory.antt](../definition/src/Memory.antt#L61-L71) checks an index when
creating an indexed memory reference. A later load may use the comparison
only while both operands survive. In particular, `compare (i + 1) n`
justifies `i < n` on the exact less and equal arms. Otherwise test again
and retain the missing-cell case. A [typed replacement](lists.ts)
preserves length and metadata. Like [Lists.set](../definition/src/Lists.antt#L17-L20),
it leaves an out-of-range list unchanged. The enclosing program still
decides what an invalid write means. The new heap supplies the cells
of every other observed store that may alias. Two headers can refer
to the same store at different offsets. A write outside this rule
drops the observations.

**Widen.** A block pattern records constants, sharing, successor and
bound relations and map observations. The shift was where the old
budget ran out. In `power`, statement results 14–16 could be empty or
retain operands from an earlier multiply. The accumulator could be
literal 1 or a parameter. One stack of program counters had 16 patterns.
Even before the loops in `ndigits0zpb`, absolute value and conversion
had left different sharing between the original argument and slot 9.

[liveness.ts](liveness.ts) follows jumps and fallthrough backwards to
a fixed point. At a jump between compiled blocks, a dead slot or
statement cell becomes an opaque register. A live literal bit payload
after a dynamic split becomes a number register. The edge transfers
the original values, the result is still the original state, and a
subsequent inspection must reduce, test or resume. Bodies with an
exception entry keep the old pattern. The pass also checks exported
Int64 and UInt64 vectors from the image, including unused ones. This
adds entry work and can decline an otherwise usable heap. In particular
base ten reads a mutable UInt64 table.

**Lists.** Keep two distinct recent map writes, skipping shadowed
keys. For a known list and unknown index, reduce the index operation's
own fallback code. It tests both the index and the list end. Emit a
repeat instruction for a dynamic number of identical cells. A map of
a closed constructor over a repetition can build the item once. The
runtime still materialises every cell. This also covers the terminating
byte in a new String.

**Numbers.** Lower the bit length and the bounded count of trailing
zeros to arithmetic. Convert a signed magnitude to an IEEE bit pattern
using integer shifts, nearest rounding with ties to even and a carry
into the exponent. [rounding.ts](rounding.ts) covers half, single and
double precision. No Julia method or caller name selects a rewrite.

[forms.ts](forms.ts) extracts the [closed Core terms](forms) from the
same AnTT quotation as the interpreter. Interning by constructor and
operands in the move's own graph matches whole terms without depending
on their node numbers. The specialised list and numeric operations are
trusted rewrites. A different translation can prevent a match. To
regenerate the reference terms in scratch and check them, use

```sh
forms_dir="$(JOBS=1 nice -n 19 bun forms.ts)"
for file in forms/*; do cmp "$file" "$forms_dir/${file##*/}" || exit 1; done
```

## What moved on the old forty

* **Store** added `fill_with!`, `_iterate_abstractarray` and `swap_first!`.
  `reverse!` got past the storage read but exhausted the block budget.
  `squares` has no vector argument. It builds a vector inside the method.
  Repeated writes to one key had displaced the allocation it needed.
* **Widen** added `reverse!`, `power` and `ndigits0zpb`. The two shifts
  now fit in 283 and 1,161 blocks respectively. Copying hidden values
  costs instructions. Of the forty graphs, 32 grew and eight shrank.
  For example `gcds` went from 29,943 to 1,801 instructions, while
  `swap_first!` went from 9,542 to 12,140.
* **Lists** added `_string_n`. The next stop in `squares` is the fork
  limit comparing memory references at `_growend_internal!@113`.
  Try sharing the comparison as for the growth cases below. In `dec`,
  tuple indexing works. An arm under `diff_names` asks for a global
  `memoryrefget` missing from that image. Check the export and include
  the binding before investigating later arms.
* **Numbers** added no successes. In `acot` and `acotd` the first fork
  limit moved from conversion to division under `inv`. They now also
  fill the block budget. Those two explain the entire increase from
  385,545 to 746,504 instructions. Successful graphs still total
  189,721. The pass is useful for locating the next failure. Try
  merging branches that compute the same result shape inside division
  before spending more blocks on it.

## Where the new five stop

The [last column](TABLES.md#thirty-new-methods) gives the first stop
in each failed graph. Later arms may still need work after that stop
is removed.

* **Opaque comparison, ranks 1 and 30.** `_growend_internal!` and
  `resize!` both reach `===` on the new and old memory objects after
  a copy ([PushImage](../unknown-inputs/src/PushImage.antt#L5020-L5027)).
  The [split rule](specialise.ts#L345-L362) stops on another unknown
  tag after a dynamic decision. Try emitting exact reference equality
  and keeping both outcomes. A new reference can still denote the old
  object. Both graphs also hit fork and block limits.
* **Lost heap facts, rank 3.** `filter` allocates a result and then
  iterates the input ([PushImage](../unknown-inputs/src/PushImage.antt#L8497-L8503)).
  At `length@3` the index operation can no longer see a checked list.
  [Preserving rows](specialise.ts#L95-L118) currently requires a
  replacement in a known store. Try retaining the input across an
  allocation with a freshness check or a comparison of keys.
* **Fork limit, rank 20.** `fld` reaches the signed division primitive
  ([Words](../base-compiled/words/src/Image.antt#L5075-L5077)).
  Try sharing tests of signs and magnitudes while retaining the zero
  and overflow cases. All eight samples returned after falling back to
  Core. A return alone says nothing about graph completion.
* **Missing code, rank 23.** `_memory_offset` passes no trailing
  indices to [`_to_linear_index`](../unknown-inputs/src/LotMinusImage.antt#L12336-L12348).
  The selected [vararg overload](../unknown-inputs/src/LotMinusImage.antt#L5730-L5735)
  has no body. Export that body and try again. All eight calls stopped
  here after six moves. The eighth `resize!` input reached the move cap
  at `_growend_internal!@122`. No worker timed out.

The 25 melted methods gave 154 returns and 46 throws. Twenty returned
on six to eight inputs.
`_evalpoly`, `require_one_based_indexing`, `oneunit` and `elsize`
gave MethodError throughout. `_throw_boundserror_indices` always gave
BoundsError. The eight inputs are examples for one dispatch each.
They say little about other argument types.

## Additional checks

Use the exported paths above. Set `JULIA` to Julia 1.14.0-rc1 for
the optional numeric comparison. Only this last test compares results
to a native Julia runtime.

```sh
nice -n 19 bun headers.ts numeric
nice -n 19 bun loops.ts 7
nice -n 19 bun loops.ts 10
nice -n 19 bun catch.ts
nice -n 19 bun numbers.ts
```

For a larger control check, use
`SAMPLES=1000 JOBS=1 nice -n 19 bun table.ts controls numeric`.
For direct Core outcomes on the two rows with unfinished inputs,
use `nice -n 19 timeout -k 2s 598s bun ../../../../desk/own/endings.ts 23`
and repeat with 30. To check boot and dispatch against AnTT, use
`nice -n 19 timeout -k 2s 598s bun ../../../../desk/own/dispatch.ts --fresh`.
This adds modules to the scratch project created by `images.ts`.
Keep that project under `EVAL_WORK`.

To inspect the original block patterns for the two shifts, run
`DETAIL=1 nice -n 19 bun ../../../../desk/own/graphs.ts after 7 10`.
Each group shows the slots and statement results down one stack.
Repeated dollar numbers in a group refer to the same unknown value.

[headers.ts](headers.ts) checks twelve headers at offsets 0, 1 and 4.
It also checks swaps with overlapping views and identical references,
including the final cells, and four unchanged declines for placed
words. [loops.ts](loops.ts) checks powers of −2 and both sides of
two decimal boundaries. Changing the table entry 10 to 11 changes
the result for 10 from two digits to one in the same graph and in
Core. [catch.ts](catch.ts) checks a trace across the boundary and a
local handler that requires a resume. [numbers.ts](numbers.ts)
compares 126 cases with the original Core terms, including rounding
ties and overflow. With Julia it also compares 78 conversions with
`-O1 --startup-file=no --threads=1 -C x86-64`.

## Replaying the seventy entries

With the setup above, run `nice -n 19 bun census.ts`. Each line names
one entry. The zero-based index covers ten controls, thirty in
`lot.tsv`, then thirty in `fresh.tsv`. The controls use all 1,000
inputs and the two draws use their original eight each. The script
reads their numeric scores from `desk/own/wider`. It runs the
definition with an empty caller stack, preserving the original move
limits. It keeps the longest witness for each loop and access class.

[trips.ts](trips.ts) counts a trip from the latest visit to the target
through a taken backward jump. Require three completions of the same
edge in one activation on one input. This excludes a final partial
trip, even if it accessed an element. A caller's trip includes work in
its callees. Depth one means the selected method owns the back edge.
A deeper loop by itself does not qualify its caller.

An element touch is a successful ordinary memory reference get or set
in a completed trip. Check the actual builtin and reference in the
executing frame. Match its store and index to a live vector range in
the heap. This detects reads even if the value is unchanged. Headers,
spare cells, raw copies, and unsetting a plain word do not count.
The detector handles callees and references supplied by earlier
statements, slots or literals. It does not resolve direct global
operands or indirect primitive calls through another builtin.

## Drawing methods that loop over a vector

Run `nice -n 19 bun screen.ts upper` for a quick upper bound on
the original images. They have 53 distinct source headers with a
backward jump. Seventeen are among the seventy. Even if every other
one used a vector, there would be at most 36.

[vectors.jl](vectors.jl) walks bindings in Base, Sort and Iterators
and deduplicates methods. It keeps bodies in the listed collection,
reduction and sorting files with a backward jump and one to seven
arguments. It tries layouts by formal slot name and dispatch. The
slot vocabulary limits the sample. For example bounds run from one
to the vector length and the ordering is Forward. This reaches
internal functions which a top-level benchmark can miss. It does
not sample all of Base or weight methods by popularity.

For each layout the exporter traces a permutation and a constant
vector, both of length eight. It builds images in groups of sixteen
methods with the [definition's tools](../definition/tools/export.jl).
The exported programs supply code, competing signatures and fixed
arguments. The pool itself comes from executing the definition.
[screen.ts](screen.ts) checks dispatch to the exact exported method
and tries both inputs. It takes the first qualifying layout per
source header. It excludes the earlier methods, including every
witness to a previously drawn signature. Try 2,000 moves first.
For remaining headers allow up to 6,000 and stop at the first
qualifying trip. Results record the witness trial (zero-based),
edge, trips and accesses. A witness need not reach the return.

Rank by SHA-256 of the seed, a slash and the header as printed by
the exporter. The seeds are `20261227/vector-trips/1` and
`20261227/vector-trips/2`. Remove the entire first lot before
ranking the second. Neither ranking uses compiler results.

[trial.ts](trial.ts) delegates to the previous measurement code.
Singletons and type arguments are fixed at dispatch. All integer
arguments and all vector references, lengths and contents are
unknown to the compiler. The eight trials in [vectors.ts](vectors.ts)
start with the two screening calls. The remaining lengths are
6, 5, 4, 4, 3 and 1. Use distinct vectors to avoid aliasing a
growing destination with its source. The compiler may not assume
that they are distinct. The numerical pass, all-arm audit, two
caller contexts, every-move comparisons and 2,000-move scoring limit
are unchanged. Thus a slow witness can qualify for the pool but
fail the measurement even with a closed graph.

## How the vector trials differ

The commits fixing the protocol, first list, repairs and second list
are `a9124ec1d`, `bfb37fa24`, `dc0b97d17` and `3640d8736` in order.
The first trial uses the earlier `numeric` pass. The paired trial and
second draw use `repair`. For example, after preparing the images,
the first trial alone is `nice -n 19 bun trial.ts first.jsonl numeric blind`.
An optional final 0 or 1 selects even or odd zero-based indices.
Use different output names for the two halves. Sort by the index to
join them. The main result always includes all twenty.

The follow-up is separate. Take just the graphs whose first failure
was the sample move limit. Check the same eight inputs and both
callers with 12,000 moves. The shell driver passes the previous
results file explicitly for this purpose. The extra trials test how
much the fixed budget hides. They cannot rescue an open graph.

### Repairs

* Five of the first twenty stopped first on attempt 0, a lookup by
  position. After adding a row the compiler could lose its knowledge
  of the input arrays. Four of those stops moved after the repairs.
  The one in `splice!` stayed. [freshness.ts](freshness.ts)
  checks the maker of task zero and scans for conflicting allocated
  names on entry when a graph depends on freshness. The counter must
  exceed all numbers already made by that task. On the insertion of
  the next name, retain the input observations and up to four recent
  fresh rows. This uses the definition's increasing counter. It only
  applies to this single-task setup. Writing an input store still
  reloads other possibly aliased input stores.
* Keep a constant low bit constant. Treating even a known Boolean
  remainder as unknown sent a finished iterator down an unpacking
  arm. This accounted for both missing `indexed_iterate` stops.
* [reference.ts](reference.ts) encodes a reference using the same
  tags and numbers as the quoted definition. When equal prefixes
  cancel, two such encodings compare by key. An unknown comparison
  keeps both arms. An offset following the key can use ordinary list
  append. The extra admitted operations are writing and comparing
  references and appending lists. None searches for code.
* Share arithmetic and comparison outcomes within one reduction.
  For the exact signed quotient and remainder terms, use the smaller
  of the distances to zero and to the word modulus as magnitude.
  Select the sign with arithmetic. The enclosing zero and overflow
  guards stay in place. [forms.ts](forms.ts) generates the exact
  terms. [operations.ts](operations.ts) tests against the interpreter.
  [guards.ts](guards.ts) exercises equal and unequal inputs, and
  checks that a conflicting maker causes an unchanged decline.

The earlier problem cases are in the tables too. Only `fld` melted.
The growth graph still reaches a layout read. The graph for `filter`
now reaches the block limit during resize. Increasing the budget or
choosing the observed arm would change the experiment.

## Counting a trip

[cost.ts](cost.ts) compiles every success again in its own mode.
Use the selected input, including the first trip and all completed
trips of the same edge. Count work inside callees. Exclude initial
dispatch, argument checks, the final incomplete trip, and rebuilding
the state at a stop. Charge instructions as in the earlier experiment,
including register copies, pair construction, tests and jumps. A load,
store, reload or native operation costs one, independent of the length
of the list it traverses. These are counts of graph operations.
They give neither machine instructions nor elapsed time.

[sink.ts](sink.ts) adapts the second pass from
`rfc02/trunk`, `docs/frontier/rfc02/melt-sink/sink.ts` (change
`fe76518f7`). That version requires a closed graph and handles scalar
inputs. Here both versions of the second pass accept checked vector
storage and an unknown caller. Both keep every unknown needed to
rebuild a complete state. They perform heap updates immediately,
since the next load may observe a write through a different argument.

1. Work backwards to a fixed point on live registers. Drop pair
   constructions and copies needed only for the complete state after
   each move. This gives the single-move column.
2. Carry expressions across moves. Cut at entry, loop heads, possible
   handoffs and joins that would duplicate a continuation more than
   eight times. Recreate structured inputs from their unknown parts
   as needed. Transfer registers in parallel, breaking cycles with a
   temporary. Drop unused operations again. Each exit gives the exact
   number of moves it took. This gives the final column.

The first graph and the single-move version are checked against Core
at every move of the witness with and without a suspended caller.
The fused version is checked at each cut, including the final handoff.
A fused path may never straddle the measured interval. Its branch,
identity and reload totals must match the single-move counts used to
identify the sites. Checks and diagnostic state reconstruction are
outside the count. The pass does not implement asynchronous stopping
or generate machine code. Pair and copy traffic can still dominate.

## Checks inside the loop

The three numbers in the Checks column count executed case instructions
at the following sites. These are dynamic counts over completed trips.
They are separate from comparisons deciding whether to iterate again.

* `checkbounds@6` branches on the result of the logical array bounds
  test. Its comparison is at `checkbounds@13` in another method.
  Counting that comparison too would double count the test and mix
  in some iterator termination tests.
* `getindex@10` and `_setindex!@9` construct the memory reference.
  [Memory.antt](../definition/src/Memory.antt) checks the physical
  index against the backing size even with a false check argument.
* `getindex@11` and `_setindex!@10` access the cell. The definition
  also checks for empty memory here. See `memoryrefnew_row`,
  `element_of`, `memoryrefget_row` and `memoryrefset_row`. The
  underlying lowered calls are in the generated images, for example
  `Vec4Image.antt` lines 5140–5187 and 6530–6554, and
  `Vec2Image.antt` lines 6465–6479.

Use the [Julia excerpts](../../../../desk/own/vectors/llvm.txt) by
rank. [llvm.jl](llvm.jl) asks for the exact argument types and
checks the selected Base method. These observations apply to the
compiled path for the witness. Seeing a check absent in LLVM does
not distinguish an explicit `@inbounds` from a compiler deduction.

| Julia 1.14.0-rc1, optimized at -O1 | Witness ranks |
|---|---|
| Range or length checked before the data loop, no separate access error branch in it | F2, F13 |
| No separate access error branch on this loop path | F3, F8, F11, F14, F15, F17, S1, S4, S6, S10, S11, S13, S16, S17, S20 |
| Access can branch to a bounds error in the loop | P11, P49, F16, S2, S5, S14 |
| The iterator checks whether another element exists. An exhausted iterator can lead to a bounds error | F20 |
| The outer access is checked. The inner scan compares elements without that branch | F6 |
| Indices checked in a preliminary loop. No separate access error branch in the store loop | F4 |

In S11, Julia loads one length before the loop. The melted graph takes
all three branches for the read and again for the write on every trip.
In S1, Julia still loads a length for iteration. F11 and F14 have
direct indexed loads. The graph still performs the three checks.

The scored calls use distinct inputs. In the longer F4 run the graph
tests identity twice outside the trips. Julia also compares backing
pointers before the loop (IR lines 103 and 170). Its store loop
(lines 228–249) contains no alias branch. The graph performs two
reloads of potentially shared stores per write in this loop. F13
reloads one and F17 reloads two. A reload reads the updated heap by
key. It is not another equality branch. Julia may still load data
pointers from array headers. F15 has a separate object identity
shortcut before the element loop. The additional guard tests cover
both outcomes.

## Individual checks

The full driver shows the environment for each step. Keep `STARTS`,
`IMAGES`, `VECTORS` and `VECTOR_IMAGES` exported to reuse a setup.
The files in `desk/own` are relative to the repository root.

* `nice -n 19 timeout -k 2s 598s bun ../../../../desk/own/why.ts 10 repair`
  inspects the first stop of rank F10. Set `SHOW` to a regular
  expression on the call path for details of matching blocks.
* `nice -n 19 timeout -k 2s 598s bun ../../../../desk/own/check-sink.ts`
  compares the single-move graph with the original on an extra fill.
  The tables use the original census samples.
* `desk/own/screen.log` records suite, object, function, argument roles,
  trial, moves, end tag and qualifying trip count. An end of -1 means
  screening stopped before the method finished. A dash in the last
  column means there was no qualifying edge in that run.
