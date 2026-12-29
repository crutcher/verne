# How much of the rulebook can start at the first byte?

The [old table](../TABLE.md) finished five programs from text.
See [the order of work](RANK.md), [thirty rules](TABLE.md), [forty files](SAMPLE.md),
[the variations](VARIATIONS.md) and [where answers differ](DIFFERENCES.md).
The source for a variation is the corresponding array in [cases.ts](cases.ts), counting from one.

The main library accounts for 21 rule answers. All are within the book,
including its free choices. See [the library comparison](COMPACT.md) for
three additional answers. One file in the random draw is also in the book
(`rule_default_skips_method.jl`). Keep it in both counts. The variations
are 358 trials across 32 groups, with 356 distinct files by content.
The two baseline field trials recur in the receiver group. The text route
decides 307 trials, replay 348 and each Verne engine 194. All four reach
an answer on 177. These counts measure coverage. They include wrong answers.

## Repeat

Use the [parent directory's dependencies](../README.md) and a new scratch
directory. Set `MAIN` to the checkout containing the book and conformance
suite (here 548b2f3d1), `VERNE` to its executable, `RC1` and `RC2` to
Julia 1.14.0 release candidates 1 and 2, `RATTLE` to the Rattle checkout,
`ANTT` to its checker and `EVAL_WORK` to the scratch directory. Give
absolute paths. Use trusted inputs. To repeat ten central cases with
controls from the repository root, run

```sh
nice -n 19 bun docs/frontier/rfc02/rules/source/run.ts --focus
```

It prints the table and keeps each input and proof in scratch space.
For the full experiment use another fresh directory and run

```sh
nice -n 19 bun docs/frontier/rfc02/rules/source/run.ts
```

This runs sequentially. It takes hours. For the measured run the same
groups ran in separate directories with up to four single-threaded jobs.
The two Julias use `-O1 --startup-file=no --threads=1 -C x86-64`.
The [lot](lot.txt) was drawn before changing the source driver, with

```sh
find tests/conformance/run/ -type f -name '*.jl' | LC_ALL=C sort | shuf -n 40
```

Keep the draw when repeating. The scan uses Julia syntax. None of that
syntax reaches the source definition.

## What a result means

* **Text.** Start with the bytes of the file, including comments. The
  lexing, parsing and lowering specs run inside AnTT. [Forms](../../from-text/src/Forms.antt)
  expands source forms, [Translate](../../from-text/src/Translate.antt)
  maps IR to statements and declarations of the definition, and
  [Front](../../from-text/src/Front.antt) runs top-level statements in order.
  The budget is 60,000 moves per statement. Only the source file is
  independent of Julia lowering. The seed is a fixed partial library
  of rc1 methods, including lowered Base code. It never sees the programs
  under test. The library contains one replacement method described below.
* **On rc2 code.** Use JuliaLowering in rc2, export the file and its
  library, then reduce the same machine on that input with AnTT.
  Each image has its own coverage. The host's recorded answer is ignored.
  An export failure or an unfinished reduction leaves the cell open.
  Replay has a 5,000,000 move budget and a 120 second process limit.
* **Recursion and machine.** Run both engines of the same Verne build on
  the file. The last column gives a separate rc2 process for orientation.
  Verne's unsupported diagnostic counts as a stop. For an exception we
  compare the class and previous stdout. Hosts add a diagnostic outside
  this comparison. An exception's message can differ within one class.

[check.ts](check.ts) tries the book answer, the indicated conjecture for
a variation, or a host observation. A second attempt can use the direct
rc2 output. A candidate supplies only the right side of an equality.
The checker must derive it from the literal bytes on the left. Every
decision has a proof of `from_text src fuel ≡ observed ending out err`.
[The proof generator](../../from-text/claims.ts) uses `same_run` to stop
at an ending, then reflexivity. A stage diagnosis only explains a gap.
A failed conjecture leaves room for an untried answer. A checker limit
says nothing about termination of the Julia program.

[The smaller library](COMPACT.md) measures the cost of dispatch with
a different fixed set of calls. It runs the same proofs on five
expensive rules and the twelve tuple cases. Only the 1,378-method
library enters the main rule and sample tables. The smaller library
has 762 methods. Both keep the omitted-method check. A cheaper search
can give an answer. Missing coverage must still stop the run.

The twelve `view` variations use their own library for indexed broadcast.
Adding these operations to the main library raised the number of methods
to 1,402. Then even `alias_zero_length` reached the kernel's 50 million
step limit. Adding coverage can lose a proof within the same budget.

With the raw results in place add `--verify` to the command. First
[cold.ts](cold.ts) checks the definition and repeats seven reductions
with AnTT’s `--no-cache`, using the exported rc2 images. Then it builds a
new image and checks the decided equalities in fresh contract modules.
Rattle imports the ordinary dependency contracts. No holes are enabled.
These are proofs about particular files and a particular library. They
do not establish that the library is complete or that a lowering rule
agrees with the manual on all inputs.

## Rules used by the source driver

Line numbers below refer to the 1.14.0-rc1 source tree. Manual paths
are relative to `doc/src/manual`. The lowering references use
`JuliaLowering/src/desugaring.jl` unless another file is named.

* **Vectors and splats.** Evaluate elements in order and pass them to
  `Base.vect`. Let its methods choose the element type and storage.
  A single splat in a call uses `Core._apply_iterate` with Base iteration.
  See arrays.md, array literals, functions.md 667–718 and lowering
  75–80, 1077–1111 and 4528–4530.
* **Named tuples.** A tuple of distinct assignments makes one tuple
  of quoted symbols and one of values. Apply the named tuple type to
  the names and call it on the values. The field names introduce no
  variables. See functions.md 375–392 and lowering 1664–1676.
* **Keyword calls.** For explicit keywords after a semicolon and
  literal positional arguments, save the callee first. Build a named
  tuple of the keywords, then pass it, the callee and the positional
  arguments to Core.kwcall. See functions.md 805–887, lowering 1767–1786
  and the book’s order.md 20–31. The book treats the order as open.
* **Assignment.** Evaluate the right side once before the target of a
  store. Return that value even if a field converts it. Collect all
  elements of an unpacking before writes, threading the iteration state.
  Return the original iterable. An indexed update saves both array
  and index, reads the old value, evaluates the other operand, then
  stores the result in the saved location. See variables.md 169,
  functions.md on destructuring, mathematical-operations.md on updating
  operators, lowering 160–176, 326–420, 748–773 and 1501–1528, and
  the book's order.md 33–46. The book's single index evaluation also
  covers a bare variable here. JuliaLowering 58–65 and 636–663 treat
  that read as repeatable. The manual alone leaves this detail open.
* **Property stores.** Evaluate the receiver before the value. Invoke
  setproperty! and yield the original value. For an update through a
  name both receiver reads precede the right operand. The manual specifies
  the assignment value and names the setter. It leaves receiver timing
  open. JuliaLowering defers a bare name here. See variables.md 169–174,
  231 and lowering 1409–1430, 1527 and 1545–1556.
* **Structs.** Allocate a placeholder before reading the parent and
  field types. Resolve the type group and publish a constant. Install
  the generated constructors as methods, carrying the mutability bit
  into the type. See types.md 30, 378–381 and 539–542, lowering
  3990–4043. This part handles one fresh plain type. A pre-existing
  type in Main, type parameters and inner constructors need more work.
* **Defaults and patterns.** Install methods for omitted suffixes in
  order. Calls from the wrappers dispatch again. Supply the remaining
  independent defaults together. Delay a default that uses an omitted
  parameter until that parameter is bound. An unpacked formal has one
  private slot. Destructure at entry to the full method, so its names
  are invisible in wrappers. See methods.md 885–911, functions.md 586–590 and 890–901 on
  argument destructuring and lowering 2670–2728, 2947–2965 and 3029–3036.
* **Signatures.** Resolve closed types in the current world. A trailing
  splat binds a tuple to one slot. Its element type goes under Vararg
  in the signature. Handle an unshadowed `Vararg{T}` with closed named T
  the same way. A `where` on a single anonymous `Type{T}` argument binds
  the variable over the whole signature. Put it in the method's static
  list too. A homogeneous tuple uses the same binder around
  `Tuple{Vararg{T}}`. Its zero-length instance may leave the static slot
  empty. For a terminal `@isdefined(T)`, query that slot without reading
  it. Other references to T in the body and counted rest arguments remain
  open. See types.md 1016–1032, 1126 and 1406, methods.md 375 and
  836–881, base/essentials.jl 184, lowering 3012–3049 and linear_ir.jl
  1127, 1227 and 1371–1375.
* **Aliases.** Bind type variables from left to right and nest UnionAll
  constructors around the value. During one application consume arguments
  at their original binder positions. A substitution can erase a binder
  before its turn. [TypeRows](../../definition/src/TypeRows.antt) now
  compares its reference with the next surviving one. It starts both
  traversals after capture avoidance. This follows the book's correction
  for zero length. See types.md 1126, lowering 1344–1356 and the book's
  types.md 64–75. A lost binder has no remaining bound check here.
* **Handlers.** Protect a terminal try with a machine handler. On normal
  exit leave it and on unwind restore the previous exception depth after
  the handler. Evaluate cleanup along both edges. An explicit final
  return then replaces the pending transfer. [Handlers](../../from-text/src/Handlers.antt)
  accepts a bare catch, a named catch or an unconditional return in finally.
  Bind the exception in the catch scope. See lowering 2222–2247. No nested
  transfers. See control-flow.md 898–923 and linear_ir.jl 489–571.
* **Loops.** Test the condition before installing a global method. On
  false leave the world unchanged. On true support a body ending with
  break. Decline a back edge in this special form. See control-flow.md
  414 and JuliaLowering/test/closures.jl 1338–1355.
* **Closures.** Uses of one captured binding must see the same cell,
  including after another iteration assigns it. Allocate a new cell at
  the binding site. A loop allocates a fresh cell for each new local on
  each iteration. An assignment to an outer local reuses its cell.
  [Captures](../../from-text/src/Captures.antt) uses the scope pass’s
  slot numbers for identity, one callable struct per lambda and one
  field per cell. This covers one level inside a method, with untyped
  arguments and initialized reads. Nested closures, multiple methods on
  a local function and the check for an uninitialized captured variable
  need more work. See variables-and-scoping.md 319–348, 604–605 and
  653–671, the book’s control.md 40–59 and closure_conversion.jl
  43–89, 201 and 276–278.
* **Broadcast.** Form `Base.broadcasted` calls inside out. Pass the
  tree to `Base.materialize` once. A non-dotted call ends fusion.
  In callee position split a leading dot from a binary operator,
  including a quoted identifier. A value read keeps the name intact.
  See compat.jl 51–59 and 452–461.
  An empty broadcast can depend on a compiler estimate. See functions.md
  1127–1169 and lowering 778–852.
* **Dotted updates.** Keep the destination. For an indexed left side,
  save the array and index, ask `dotview` for the destination and read
  with `getindex`. For a simple variable, the same object plays both
  roles. Materialize the fused call into the destination and return it.
  This covers one plain index and addition, subtraction or multiplication.
  See functions.md 1143–1147, lowering 814–846 and 1518–1537, and
  base/broadcast.jl 924–932, 1001 and 1294–1298.

## What changed in the library

[The seed](../../from-text/library.jl) now exercises vector construction,
iteration, tuple printing including floats, properties and conversion.
A probe type created after the snapshot supplies call shapes for default
constructors and field access. It is absent from the image. This exercises
the existing ancestor path in [Rivals](../../definition/src/Rivals.antt)
and the [exporter's residual index](../../definition/tools/omitted.jl).
A new type can share an old ancestor with the probe. The checker still
has to rule out omitted methods on the actual arguments. An ordinary
named tuple constructor also needs the iterable constructor in the image.
Otherwise its omitted signature needs separate coverage for each
different tuple of field names.

For the book's numerical correction, the source library loads
[one conversion](nearest.jl) before snapshotting. For an Int64 rational
with positive denominator, normalize the quotient to 53 bits. Round up
if twice the remainder exceeds the denominator, or on equality when
the quotient is odd. A carry increments the exponent. This is a change
to the library used in the experiment. Replay uses stock rc2 Base.
See mathematical-operations.md 546 and base/rational.jl 205–208.
Run the independent finite test with

```sh
nice -n 19 "$RC1" -O1 --startup-file=no --threads=1 -C x86-64 docs/frontier/rfc02/rules/source/rounding.jl
```

On rc1 this checked 360,821 conversions against 256-bit division followed
by rounding to Float64. The inputs include both Int64 extremes and
neighbors of powers of two. This finite check exercises the library
directly. Each source answer still requires its own checked equality.
