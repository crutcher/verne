# Reading past a keyword assignment

These are historical tables. To check them as published use afbd75a71.
[The next round](../cross/README.md) changes the definition for tuple parameters.

Run these as separate files.

```jl
f(x) = string(x; base=(x=2))
println(f(5))
```

```jl
f(x) = (y=x; string(y; base=(x=2)))
println(f(5))
```

The source definition prints `101` twice. Julia 1.14.0-rc2 prints `10`
then `101`. Replaying its lowering gives the same two answers as Julia.
So do both Verne engines at fe5930a49. What looks like a change in
number representation is a change to the number.

## Results

| Programs | Source proofs | Replay | rc2 | Verne recursion | Verne machine |
|---|---:|---:|---:|---:|---:|
| [Original book](book.md), 30 | 30 | 29 | 30 | 15 | 15 |
| [Draw](original.md), 30 | 10 | 28 | 30 | 9 | 9 |
| [First](first.md), [second](second.md) and [third](third.md) variations, 90 | 12 | 85 | 90 | 18 | 18 |
| [Keyword controls](focus.md), 10 | 9 | 10 | 10 | 6 | 6 |
| [Tuple parameters](params.md), 11 | 11 | 9 | 11 | 2 | 2 |
| [Method controls](methods.md), 11 | 10 | 10 | 11 | 5 | 5 |
| [Stateful inputs to zip](iterators.md), 8 | 7 | 8 | 8 | 0 | 0 |
| [Lengths of zips](sizes.md), 5 | 4 | 5 | 5 | 0 | 0 |
| [Marks after peek](marks.md), 2 | 2 | 2 | 2 | 0 | 0 |
| [Prefixes at EOF](prefixes.md), 3 | 2 | 3 | 3 | 1 | 1 |

Counts are completions. A completed exception counts, a refusal does
not. The last seven groups are follow-ups. In the 120 sampled files,
six rows have conflicting completed results. Two repeat the BigInt
identity problem (#1450), one converts NaN outside the range of Int
and three put a type inside a tuple parameter. Both engines agree
where they finish. The primary library alone has 19 proofs in the old
book and 9 in the 120. The 30 old proofs use ten different fixed
libraries in all.

### The nine stops in the previous primary pass

| Files | What made the difference |
|---|---|
| typed_variable_convert, literal_power | Install a method on an existing callable, then translate a typed store and a literal exponent. |
| tuple_of_a_type, sum_grouping, false_times_infinity | Reuse the smaller library already tried [last round](../source/COMPACT.md). |
| div_and_slash | Exercise the trailing-zero path in float display. |
| datatype_method | Keep the methods needed to show a pair of strings in a smaller library. |
| repeated_index_update | Keep reads independent of writes during export. |
| empty_broadcast_type | Exercise allocation after broadcast preprocessing. |

The new primary pass also lost two previous proofs. It hit the checker
limit for alias_zero_length and left fraction_to_float unproved. The
previous and rounded libraries recover those two respectively. See
[bookcheck.ts](bookcheck.ts) for the precise assignment of files to
libraries. One library covering all thirty remains an open problem.

### A tuple of types

Try `Val{NamedTuple{(:a,), Tuple{Any}}((1,))}` with Any and then Int.
The value stays 1. Both the source definition and replay accept both.
Julia rejects the first as required by test/core.jl 2566 in rc2 (2555 in rc1). In
[TypeRows](../../definition/src/TypeRows.antt) 310–321, `fit_param`
recurses on values, allowing a type at every depth. Julia’s
rc1 src/builtins.c 1971–1999 checks the declared field types instead.

## When all the completed routes agree

Combine two drawn rules, zip_leaves_next and cycle_once. Inspect the
first value left over after the last successful pair.

```jl
s = Iterators.Stateful(1:3)
for _ in zip(s, Iterators.cycle(Iterators.Stateful(4:4))); end
println(first(s))
```

Source, replay and Julia print 3. Swap the partners and all three print 2.
The zip docstring in rc2 base/iterators.jl 347–348 promises to leave
unpaired elements alone. The first pass through the cycle consumes 4.
The cycle then says it has another value (1067). Zip takes 2 (488),
but restarting a consumed Stateful fails (1070). There is no second pair.
An empty range exposes a separate problem with length.

```jl
z = zip(Iterators.cycle(1:0), 1:3)
println((length(z), isempty(z)))
```

Here all three give `(3, true)`. The size trait at 1063 treats every
cycle as infinite. Lines 385–392 use that trait to ignore it in the
minimum. See test/iterators.jl 284 on empty cycles. Neither Verne
engine completes these programs.

The ranges library probes zip with nonempty cycles and probes empty
cycles separately. The streams library copies each mutable argument
before each probe. Its library data include compiler return types.
The finite cycle and the zip with a cycle of the empty tuple still
stop in the source definition. The tables show the primary library's
stop where no other library yields an answer.

### Look at the stream after a read

A different way to lose state is to overwrite a caller's mark.
`peek(io, Char)` on a marked IOBuffer preserves its position but
clears its mark. Peeking a byte preserves both. The promise at rc2
base/essentials.jl 1556 is only about position. The generic method
uses mark and reset at base/io.jl 369–374.

```jl
io = IOBuffer("")
r = try startswith(io, 'a') catch e; typeof(e) end
println((r, ismarked(io)))
```

Julia and replay give `(EOFError, true)`. Pass `"a"` and both give
`(false, false)`. In base/strings/util.jl 94–96 the character read
throws before reset. The test at test/strings/basic.jl 196–201
compares buffers to strings on nonempty input. At EOF they differ.
The buffers library probes nonempty inputs. It proves the two peek
results, the string prefix and the plain string control. The character
prefix on the empty buffer remains open from source.

## Repeat

At the repository root, set EVAL_WORK to a fresh writable directory,
RC1 and RC2 to the Julia 1.14.0 release candidate executables, VERNE to
the executable under test, RATTLE to the Rattle checkout and ANTT to its
checker. Set JULIA to the same path as RC1 for the library export.
Use the regular build environment for `//crates/verne/lower:lower.dev`.
The version checks use the Julia binaries. Set MAIN for the full run to
the main checkout at 59e51fa34 or an archive of its rule table and fixtures.

```sh
nice -n 19 bun docs/frontier/rfc02/rules/third/run.ts --pair
```

This command fails if either row changes. Omit `--pair` to rebuild the
tables in this directory. The full run works serially. To share time
between routes we also ran individual groups in parallel with separate
work directories. Timeouts can be raised with EXPORT_SECONDS and
NF_SECONDS. The serial driver sets NF_MEMORY to 8GiB. A single
parallel replay defaults to 4GiB. Julia runs with `-O1 --startup-file=no --threads=1 -C x86-64`.

To check only the successful source proofs in fresh directories, run
the following commands from the repository root. The first takes its
predictions from the original book, supplying explicit conjectures for
the three entries that leave the answer open. The second takes its
predictions from the published text columns. Both rebuild their libraries
and use the lowerer's regular checked dependencies. Neither reads the
lowered target files or runs rc2.

```sh
nice -n 19 bun docs/frontier/rfc02/rules/third/bookcheck.ts
nice -n 19 bun docs/frontier/rfc02/rules/third/verify.ts
```

Use `verify.ts --iterators` for the eleven zip and cycle results, or
`verify.ts --positions` for the four stream results.

After a full run, `nice -n 19 bun docs/frontier/rfc02/rules/third/cold.ts`
checks the shared definition and repeats seventeen replay reductions under
`antt --no-cache`. It compares each entire normal form with the saved
one. This cache option applies to the standalone checker. Rattle checks
source claims in separate projects with fresh local contract outputs.

* **Text.** Only file bytes enter the front end. The partial library
  is the same for every file on the primary pass. It contains Julia
  rc1 Base methods and residual dispatch checks, with the existing
  nearest-float correction. No target lowered code enters that library.
  [text.ts](text.ts) submits closed equalities about `from_text`
  via [claims.ts](../../from-text/claims.ts). The rule's prediction,
  experiment hypothesis or rc2 answer supplies just the right hand side.
  The driver uses 60,000 moves per statement, or 120,000 for words,
  phrases and floats. It counts a claim only
  after AnTT accepts the whole module without holes. Look for
  `claim_File<slug>` in RunFile*.antt, Book.antt or Published.antt.
  The optional Three arithmetic example requires integer addition and
  display, absent in the phrases library. Only that library omits the
  example. The stage search
  (32 million steps) only helps diagnose failures. CONJECTURES_ONLY=1
  skips it on repeat checks. A checker limit (50 million steps) or an
  unproved conjecture supplies no output.
* **Replay.** Lower with rc2 and run the definition on the resulting
  program with a five million move budget. Read the normal form instead
  of comparing against an answer embedded in the export. The previous
  round's rc2 images and normal forms are reusable for unchanged files
  under the same definition. The driver rebuilds them on a fresh run.
* **Direct.** Run rc2 and the recursion and machine engines in separate
  processes. rc1 is a version control outside the five columns.
  A refusal is never a match. Compare stdout bytes and the ending,
  including the exception type before any host diagnostic. A table
  cell suppresses one final newline. See EVAL_WORK/sights.json for the
  full observations. A bold row has different completed observations.
  Seed labels mark successes obtained with a different partial Base.
  A theorem under one such snapshot makes no claim about another.

## Draw

The frozen main table had only the previous thirty. The lot therefore
comes from two **proposed** extensions. The seed is in commit aebf5df91.
Before reading the examples we excluded old and duplicate slugs and
programs, kept TOPICS (46 + 47 entries), and used GNU shuf without
replacement. The separate FINDS appendix is outside the pool. The draw
uses bytes from SHA-256 of the seed and successive counters. Repeat it
in a checkout containing those three commits.

```sh
cd docs/frontier/rfc02/rules/third
nice -n 19 bun draw.ts | cmp lot.txt -
```

[entries.json](entries.json) preserves the selected examples in lot order.
[variations.ts](variations.ts) gives three more programs per example.
[focus.ts](focus.ts), [params.ts](params.ts), [methods.ts](methods.ts),
[iterators.ts](iterators.ts) and [positions.ts](positions.ts) are
follow-ups, excluded from the sample counts.

## What decides a source result

References in this section are to the Julia 1.14.0-rc1 source tree.
See [Forms](../../from-text/src/Forms.antt) for syntax and
[Translate](../../from-text/src/Translate.antt) for installation.

* Resolve `M.f` in the current world. Add a method to its existing
  callable. Leave any Main binding alone. The path here is one module
  name and one field. See manual/modules.md 65–72 and JuliaLowering
  src/desugaring.jl 2971–2995, 3062–3068.
* For a single typed local at method entry, save the right hand side.
  Read the declared type at each store. Convert and assert the result
  only if the value fails `isa`. Store that result and return the
  original input. Nested writes are outside this fragment. See
  manual/types.md 87–98 and JuliaLowering src/closure_conversion.jl
  93–121, 185–226.
* For an Int decimal literal exponent call
  `Base.literal_pow(^, x, Base.Val{p}())`. A variable exponent calls
  the ordinary operator. See JuliaLowering src/compat.jl 146–157.
  The added method form is limited to three anonymous formals of
  types `typeof(g)`, `P` and `C{n}` with a fresh static parameter
  unused by the body. It checks that `typeof` still means the builtin.
* For positional arguments before a semicolon, save the function and
  each positional value before building the keyword container. Save
  field values in order too. No positional splats in this rule.
  JuliaLowering test/functions.jl 117–127 and test/keywordargs.jl
  321–334 require left to right for calls. See also test/core.jl 2564–69
  on ordinary arguments with an earlier bare read and a later assignment,
  and JuliaLowering src/linear_ir.jl 158–175. The proposed mixed_arguments
  sentence extends this to bare reads. The manual's discussion of
  keyword defaults does not answer that question. JuliaLowering
  src/desugaring.jl 61, 638–639, 1769–1786 allows a bare read to move.
  Verne lower/specs/Lower.antt 320–321, 338, 377–381 does likewise.

Three practical limits of the fixed libraries mattered.

* An array probe read a vector that a later probe changed. When the
  exporter replayed the read, the answer changed and the methods were
  lost. The narrow library gives the read its own vector. The repeated
  index example then yields `([2], [3])`.
* The long pair of strings in datatype_method needs more than 60,000
  moves to show. A smaller library reduces dispatch cost enough to
  check the full equality. Adding methods can make a proof more
  expensive. The qualified_called control still stops because the
  definition cannot rule out an omitted conversion method.
* An empty broadcast can allocate with the compiler's estimated type
  after preprocessing (base/broadcast.jl 948–962). The estimates
  library probes allocation on nonempty inputs before and after
  preprocessing. The estimate comes from [the existing recorded
  answers](../../definition/tools/toy.jl) at lines 226–235. There is
  no derivation of compiler inference here. With `--compile=min` rc2
  also prints `Core.TypeEgal{Int64}`. See base/promotion.jl 537 for the
  freedom to change this estimate.
