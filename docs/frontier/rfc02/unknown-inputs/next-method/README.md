# The next Base method

What does the next proved function of Julia's `Base` cost? We drew twenty
methods by lot and ran our scripts on them, with no line written for any
single one.

| | Theorem for all inputs | Compiled code with its proof |
|---|---:|---:|
| Scripts as they were, **measured blind** | **1 of 20** | **0 of 20** |
| After two general repairs, made with these twenty in view | 4 of 20 | 4 of 20 |

**Only the first row says anything about methods nobody has looked at.** The
repairs were chosen from the stops of these same twenty. No name or number
of the twenty is in the scripts, but which repairs were made, and which
argument types and exits they handle, follows from this draw. So 4 of 20
is no forecast for the next twenty. That takes a new draw with the scripts
as they are now: [the next draw](../blind-20) gave 4 of 20. The 0 of 20 has one plain cause: the compiler script then
took only methods defined in `Main` of its own image, so it could take none.

The four are `exp2(Int64)`, `getindex(Vector{Int64}, UInt64)`,
`isxdigit(Char)` and `>>>(Int64, Bool)`. The last is the one that needed
no repair for its theorem. None contains a loop. See [what the four
theorems assume](#what-the-four-theorems-assume). There are no new
installed interpreter rows. The proofs aren't kept here: `count.ts` writes
and checks them anew.

[The draw](lot.txt) fixes the twenty calls before either script sees them.
The first column is the rank in the full shuffle. To check it, put Julia
1.14.0-rc1 on PATH and run from here.

```sh
nice -n 19 bash draw.sh | diff -u lot.txt -
```

[draw.jl](draw.jl) is the script of the [earlier lots](earlier.txt), unchanged.
It uses String where this experiment calls for UInt64.
[draw.sh](draw.sh) makes that one substitution in the input pool.
It leaves the output pool and work test alone. Seed 20261227 gives 237
eligible methods. Skip all names in the previous 21 and repeated names.
These are the first twenty survivors. This samples work in optimized Julia.
The proof scripts use lowered code, which can contain many more calls.

## What counts

[probes.jl](probes.jl) checks the source location with Julia's `which`.
It makes six calls by argument type, pairing columns in order. A scalar
sentinel lets the exporter trace calls returning objects. On a normal
return the enclosing probe records zero. The
probes collect code. They never supply answers to a theorem. Keep the
call only if the exporter keeps every probe, as in `workflow.ts`.

Use an explicit source line, image and argument types in standalone
`flatten.ts`. A name hit in the catalogue could pick a different method
or bring a handwritten invariant. For example, this draw's `gcd` has one
vector argument. The installed binary adapter takes two integers.

[whole.ts](whole.ts) checks the same criterion on either pass. Every
leaf of the generated plain equation must produce a value. The script
constructs the witnesses and instantiates `measured` at zero loop fuel.
AnTT must check `Whole.whole`, which gives the caller's observation at
the computed move count. A loop with no fuel bound, a prefix, a proof
about only the probes and a successful code generation exit all fall
short. A code hit requires a compiled Rattle function with a checked
contract about the same call.

The statements concern this export at its final world, including its
recorded dispatch decisions. A missing method in an image can give a
spurious exception. Check the generated results against the intended
signature. This experiment cannot establish completeness of export or
equivalence to all runs of Julia.

## What the four theorems assume

* **The image.** Each theorem is about one exported image of Julia
  1.14.0-rc1 at its final world, for the argument types in the table. The
  exporter that writes the image is trusted, not proved. An image holds only
  the code that the six probes reached. Dispatch inside the image is part
  of the theorem (`selected`, by the definition's own choice).
* **The definition.** It's about our definition of Julia, not about
  `eval` on `main`, and not about rc1 itself.
* **A vector that exists.** `getindex` takes a caller's vector whose
  header and memory lie in the heap as `unknown.Arrays.Has` says: any
  length, any contents, any spare room, but the data starts at the first
  element of its memory. The other three take no object and assume nothing
  of the heap.
* **A throw stops before it's handled.** `getindex` out of bounds ends at
  the `BoundsError` with its vector and index, before any frame is left
  and before any `catch`. The other three never throw.
* **The code.** The compiled function `run` returns the result's bits and
  the number of moves. It's a whole call on its own: no pause in the
  middle, and no way yet for the interpreter to jump into it. The program
  around it that reads arguments and prints isn't covered.

## Repeat the measurement

From this directory, in a checkout with the research toolchain, run

```sh
nice -n 19 bun count.ts
```

Set `EVAL_WORK` to an existing scratch directory with several GB free.
Use Bun, GNU timeout, Julia 1.14.0-rc1, AnTT and the prebuilt Rattle
toolchain. The paths default to the research machine. Set `JULIA` and
`ANTT` to the two executables if needed. Set `RATTLE` to the Rattle
checkout if it is outside the project's sibling directory. See
[emit](../../emit/README.md) for the library and compiler paths.
Julia runs with `-O1 --startup-file=no --threads=1 -C x86-64`. This pins
the floating-point target as in [F60](../../register/findings.md).

The first line names the fresh directory. It contains
`before/results.tsv` and `after/results.tsv`, in draw order. Use
`--before` or `--after` to repeat just one pass. Each pass runs two
workers. Look under the rank for the exact commands, logs, generated
files and `result.json`. Times are summed elapsed seconds for the
commands, including export, selection, proof checks, compilation and
comparison where reached. The draw, probe generation and directory
copies are outside the timer. Each call gets 600 seconds per pass.
The timer can show a fraction more while the process exits. Machine
load and proof caches affect both time and which limit arrives first.

The two tables come from runs on the definition of 09f991a52. The second
pass was run again on the definition of e1afb6687, which repairs how methods
are chosen: the same four theorems and binaries, and the same sixteen stops.

The initial run used the original tools. For the only checked candidate
I ran `whole.ts` and checked `src/Whole.antt` separately. The 69.32 s for
rank 28 includes the extra 1.02 s. The repeat command does this
automatically. It uses the tools in their
original mode, without either new flag. Diagnostic text can be more
specific now. Before, `bun emit.ts --check -- NAME` looked for a unique
body in Main. The compiler stopped before any build. After, the driver
asks `emit.ts --call` to select from the private export. Only a complete
checked equation goes to the new compiler. A hit needs a Rattle verdict
for `binary/src/main.rt`, then agreement with rc1 on [check.jl](check.jl)'s
input sets. The proof covers the function `run` on all its inputs.
The sample comparison checks the executable's result bits or thrown
index and that the move count is positive. It does not check the exact
price. That equality comes from the contract.

In both passes `src/Candidate.antt` is the generated path proof.
`src/Whole.antt` removes its success premise. For a vector,
`unknown.Arrays.Has` relates the logical list to a header and storage
in the caller's heap. A throw means the state just before unwinding.
For a compiled hit, `binary/specs/Lib.antt` relates the output bits and
move count to that call. `binary/proofs/Lib.antt` applies this result to
the Rattle implementation. The new route emits standalone whole calls.
It adds no method to the installed stackless table and provides no
mid-call pause.

To check the previous library and the two interfaces, run

```sh
nice -n 19 bash check-old.sh
```

This rebuilds the installed sources in scratch and compares them with
the checkout. It checks the complete AnTT library without its cache,
regenerates the existing `f` equation, and compiles the existing
`at_index` through the new route. It checks the return and bounds
error with their prices. Neither command starts Bazel.

For an independent check of the winners, use the directory printed by
`count.ts` as `run` below. This rechecks the successful equations without
the AnTT cache. For each new theorem it also tries just the flag aimed
at its original stop, against the same export in a fresh directory.
These extra checks are outside the timing table.

```sh
nice -n 19 bash check-hits.sh "$run/before" "$run/after"
```

## What stopped

[Before](before.tsv) and [after](after.tsv) retain the individual
diagnostics, clipped to the first 240 characters. In the table below
`V` means `Vector{Int64}`. Each time covers both columns of its pass.

* **Main** means the installed compiler failed method selection.
  **Two vectors** is a limit in the new compiler. **Equation** means
  the input passed selection but the required theorem was missing.
* **Signature** means the script could not make this instance of the
  method. **Export** means the exporter could not represent a probe
  using rc1's lowerer. Rank 8 lost the second probe, even though five
  throws survived.
* **Path limit** means the search exceeded 240 queries or depth 120.
  **Time** is the ten-minute limit. **Step limit** is AnTT's default of
  50 million steps in one task during normalization. The initial run
  said only that AnTT could not follow the path. Replaying this query
  with `TRACE=1` showed the step limit.
* **Printer** means a normal form containing a stuck application or
  elimination reached the term writer. **Word expected** means the
  decoder saw a non-integer cell. **Allocation** means the heap proof
  could not combine a new object with an input vector. **Throw** means
  the generator could not express an exception it encountered. Such a
  path can be infeasible, or use a method missing from the export.

| Call | Before theorem | Code | s | Theorem stop | Code stop | After theorem | Code | s | Theorem stop | Code stop |
|---|---|---|---:|---|---|---|---|---:|---|---|
| `exp2(Int64)` | no | no | 21.94 | signature | Main | yes | yes | 90.71 | — | — |
| `gcd(V)` | no | no | 22.30 | signature | Main | no | no | 42.74 | throw | equation |
| `atan(Int64)` | no | no | 600.03 | time | Main | no | no | 94.57 | path limit | equation |
| `vect(Int64, Int64)` | no | no | 18.17 | signature | Main | no | no | 27.35 | word expected | equation |
| `cot(Int64)` | no | no | 37.82 | printer | Main | no | no | 53.41 | printer | equation |
| `getindex(V, UInt64)` | no | no | 21.53 | signature | Main | yes | yes | 80.99 | — | — |
| `permutedims(V, Int64)` | no | no | 26.80 | export | Main | no | no | 18.81 | export | export |
| `isxdigit(Char)` | no | no | 600.04 | time | Main | yes | yes | 224.42 | — | — |
| `asind(Int64)` | no | no | 39.73 | printer | Main | no | no | 59.50 | printer | equation |
| `any(V)` | no | no | 91.78 | allocation | Main | no | no | 35.30 | throw | equation |
| `∉(Int64, V)` | no | no | 520.92 | path limit | Main | no | no | 32.72 | throw | equation |
| `angle(Int64)` | no | no | 36.39 | printer | Main | no | no | 44.41 | printer | equation |
| `deleteat!(V, V)` | no | no | 81.63 | allocation | Main | no | no | 61.29 | allocation | two vectors |
| `reverse!(V)` | no | no | 434.18 | path limit | Main | no | no | 56.95 | throw | equation |
| `log(Int64, Int64)` | no | no | 33.57 | printer | Main | no | no | 80.14 | printer | equation |
| `max(V, V)` | no | no | 334.06 | path limit | Main | no | no | 71.71 | throw | two vectors |
| `unique!(Int64, V)` | no | no | 47.07 | throw | Main | no | no | 39.26 | throw | equation |
| `reverse(V)` | no | no | 84.73 | step limit | Main | no | no | 103.85 | step limit | equation |
| `invmod(Int64)` | no | no | 29.93 | throw | Main | no | no | 22.49 | throw | equation |
| `>>>(Int64, Bool)` | yes | no | 69.32 | — | Main | yes | yes | 75.70 | — | — |

## Where the two changes helped

Count first stops per route. A call can fail on both routes. Selection
stopped all 20 compiler requests and four theorem requests. Six other
theorem searches exhausted a resource. The next biggest group was the
term printer at four. The remaining stops were two allocations, two
exceptions and one incomplete export.

1. **Select the actual call in the export.** On the theorem side
   `--dispatch` builds argument values of the given types. The
   definition must choose the requested event. This handles abstract
   signatures, variable arity and unsigned words. On the code side
   `--call` reads the event and receiver in the same image. It compiles
   the result and cost trees from that proof to Rattle. This removes
   the dependency on a preinstalled row. All four signature failures
   got further. Two became theorems. All four whole equations compiled.
2. **Reduce the cost of exploring paths.** `--batch-tests` asks for
   up to eight successive tests at once. With both flags the search
   finds vector loops behind wrappers by inspecting the called method.
   This lets the generator reuse the existing loop rule. One of six
   resource stops became a theorem, three moved to throws and two
   still hit limits.
   In particular `atan` now reaches depth 121 in 17 queries. A loop
   cut still needs a sufficient invariant and a bound on fuel.

`check-hits.sh` confirmed that `--dispatch` alone sufficed for the
theorems for `exp2` and `getindex`. With just `--batch-tests` the
checker accepted `isxdigit` in 96 queries. The combined run also checks
the dispatch event. The input sets for ranks 1, 7, 9 and 28 gave 10,
24, 10 and 20 matching executable results, including thrown indices. The
times total 3,151.94 s before and 1,316.32 s after across two workers.
These totals include stopped calls and different work on each pass.
They do not measure a speedup of the emitted code.

## What to try next

* **Export the bodies of what a call can reach.** Six of the seven stops at
  a throw have this one cause. The exporter writes the methods that ran
  during the six probes. A helper that no probe entered is a name without a
  method in the image, so the definition ends in a `MethodError` that Julia
  doesn't raise. Five times the helper is `_throw_boundserror_indices`
  (ranks 2, 11, 12, 21 and 22, two methods in rc1), once the constructor
  `BoundsError` (rank 18, three methods). `getindex` escaped this only
  because one of its probes was out of bounds. The image lists the calls for
  which rc1 itself found no method (`without_method`), and the test
  runner of the definition stops at any other. These theorems don't look at
  that list. **So a `MethodError` in a theorem counts only if rc1 raises it
  too.** None of the four theorems has one. Of the older theorems only `LotAll`
  names a `MethodError`, for `all(1, [1])`, and rc1 raises the same one there.

  A trial afterwards, outside the count: two more probes in each of the six
  files, `Base._throw_boundserror_indices([1], 2)` and `BoundsError([1], 2)`.
  All six get past their stop. `unique!` gets a whole theorem.
  `reverse!` gets its path proof, and lacks a bound on its loop's fuel. The
  others stop at an allocation (`any`), at a test the script can't write
  (`∉`), at a mixed result (`max`), and `gcd` at the next missing
  constructor. A general repair has to find such helpers without being told.
* **Decode an exception that holds a reference.** One stop: rank 27 has a
  true `DomainError` whose message is a string in the heap.
* **Print compact terms for floating-point operations.** Four calls
  returning Float64 stop at nested eliminations and applications. Keep
  the arithmetic behind checked word operations. The existing compiler
  would still need to support those operations.

What stops the sixteen that have no theorem, first stop only:

| Obstacle | Methods |
|---|---:|
| The image lacks a method that raises the error | 6 |
| Floating-point terms that the script can't print | 4 |
| A new object, or a result that isn't a word (`vect`, `deleteat!`) | 2 |
| Limits: too many paths (`atan`), AnTT's step limit (`reverse`) | 2 |
| The exporter itself (`permutedims`) | 1 |
| An exception that holds a string (`invmod`) | 1 |

Clearing a first stop guarantees nothing: of the six in the trial above, one
became a theorem. None was tried for compiled code. The compiler returns
only an integer from a read-only vector, and ranks 18 and 22 return the
vector. This is a single draw, with repeated names removed. It gives no
success rate for Base as a whole.
