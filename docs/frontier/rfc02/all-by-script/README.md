# A partial Julia interpreter generated from the checked core

This is a way to run the [definition](../definition) on a loaded image.
A worker can refuse any input. When it succeeds, its value, including any
change of state, equals the definition's own function applied to the models
of its arguments. A refusal discards the whole tentative move. The caller
can resume from the last successful state, even with another engine.

## What the guarantee covers

[The loop](src/lib.rt) takes a mutable handle to a state, a slice of
(thread, input) pairs and a budget. Its contract is the original
[Report](../stackless/basis/src/Prefix.antt). If the answer is `(n, reason)`,
then `n` is at most the budget and the final state equals `Meaning.run`
with `Choice.ours` on that prefix. Missing log entries are quiet moves on
thread zero. A run can report an ending, exhaustion of the budget, or
an uncovered move with no ending. In the last case it consumes no entry
for that move. An exception can be a completed result. A stopped result
of the definition itself also differs from an uncovered move.

The theorem starts at the model of the **in-memory state and log**.
[Run_booted](startup/src/lib.rt) also checks startup from a modelled image,
callee and arguments when it returns a state. With `--boot`, the driver
recovers those three inputs from a fixture. It removes the main task
object and uses the initial call. After boot it compares every word of
the new state with the fixture before invoking the loop. These are two
contracts. The driver connects the calls.

The state includes pending requests and any ending. It carries no
transcript of host writes. A host that services requests needs to see
them before it supplies the corresponding inputs. This loop has no host
service or separate waiting result.

The specification, its models, AnTT with its native extensions, Rattle's
proof translation, standard library contracts, compiler and runtime form
the trust boundary. This uses the project's normal proof caches and adds
no axioms. The generator may choose bad code. The generated contracts
and model declarations must still be inspected for the intended statement.
The exporter, Julia comparisons, evaluator, loaders, driver, timers and test
harnesses are outside the run proof. Use trusted local fixtures only.
This experiment checks no claim that the definition itself always agrees
with Julia. There is no theorem about launching a script, writing to a
terminal or surviving exhaustion of machine resources.

## Try it

Use the [repository toolchain](../../../../docs/TOOLCHAIN.md), Bun and
an x86-64 Linux host. Set `EVAL_WORK` to a writable scratch directory.
Run the following from this directory. The checked-in sources build
without running the generator.

```sh
nice -n 19 bazel build --jobs=3 //docs/frontier/rfc02/all-by-script/...
nice -n 19 ../../../../bazel-bin/docs/frontier/rfc02/all-by-script/heap/heap_check
nice -n 19 bun gen/print.ts
nice -n 19 bazel build --jobs=3 //docs/frontier/rfc02/evaluator:evaluator_unproved
nice -n 19 bun examples/collect.ts First Direct Words
nice -n 19 bun driver/check.ts --boot "$EVAL_WORK/programs/First.t001.json"
nice -n 19 bun driver/boundaries.ts
```

The play binary reads a fresh state on each invocation. The generator
sees no sample program. The [examples](examples/README.md) describe
the reference checks, the nine original scripts and the larger suite.
The driver expects a JSON fixture with `id`, `moves`, `state`, optional
`log` and `expected` (an optional ending). A log is a list of pairs.
[The codec](driver/wire.ts) uses constructor trees and decimal strings
for naturals. The expected ending and move count stay with the comparator.
Pass `--budget N` to override the default of one more than the reference
length. With one fixture, `--dump FILE` saves a new fixture with the
state and remaining log. Use a fresh file name. Resume without `--boot`.

## Regenerate

```sh
nice -n 19 bun gen/print.ts
nice -n 19 bun gen/data.ts
nice -n 19 bun digits/generate.ts
nice -n 19 bun gen/generate.ts
nice -n 19 bun driver/generate.ts
nice -n 19 bazel build --jobs=3 //docs/frontier/rfc02/all-by-script/...
```

* [Roots.antt](gen/Roots.antt) asks for `Step.move`, `Choice.ours`,
  `Run.booted` and public companions of mutual recursions. AnTT prints
  standalone core into scratch. The [same-state reader](../same-state/gen)
  resolves types, folds and constructor order. No source clause parser
  is involved.
* [data](gen/data.ts) gives shared, immutable trees a direct model. The
  only judge is `Choice.ours`. A recursive subtype query holds the
  patience and definitions of `Choice.ask`. The drop measures use
  [transcribe](../transcribe). The list heap has linear lookup. The
  [map workers](trees/src/lib.rt) specify `Maps.get` and `Maps.put`
  directly. [Storage](storage/src/lib.rt) checks cell reads, writes
  and allocation against `Verbs.perform`. The heap test checks that a new
  object starts without a published address.
  Publishing the same address twice spends space only once. Sharing through `Rc` leaves
  the model unchanged.
* [Terms](gen/terms.ts) specializes polymorphic calls, closed functions,
  captured variables and literals. A lifted function's name depends on
  its typed body, so adding an unrelated worker leaves it alone.
  [Mutual](gen/mutual.ts) turns history
  table projections into calls on smaller inputs. [Lower](gen/lower.ts)
  turns eliminators into matches and continuations into sequences of
  calls. It reduces known actions against the actual core of `perform`
  and uses the [bind and completion laws](storage/specs/Lib.antt) to sequence unknown
  results. The successful arm of each contract names the original
  function. A checked depth argument supplies a decreasing measure.
* The public primitive entries are `Calls_builtin` and `Calls_foreign`
  in [work](work/src/lib.rt) and `Intrinsics_intrinsic` in
  [numbers](numbers/src/lib.rt). Each accepts an arbitrary modelled
  list of values. It returns either no replacement or a pair of the
  definition's result and state. Argument recognition is inside the
  workers. [Digits](digits/generate.ts) reuses checked arithmetic from
  [extract](../extract). [Entries](entries.tsv) records which cases
  have generated branches, using the enumeration in the core.
* [Generation](gen/generate.ts) starts with the interpreter and heap
  roots. The lists there and in [dispatch](gen/dispatch.ts) select
  calls and constructor arms to try. [Other](gen/other.ts) also tries
  the remaining closed signatures, dropping workers over 160 lines,
  known proof failures and callers left with no success branch.
  These extra crates let us check pieces before their callers work.
* The [joined loop](../joined) also exercises the cases where a
  worker declines. Its traces led to inlining the continuation in
  `Choice.closing`, handling short bound lists in `Choice.joined`,
  following the mutual helpers in `TypeRows.field_made`, checking
  parameter names in `TypeRows.applied_later`, and preparing C arguments
  in `Step.c_arguments`. Each is still partial. For example, the short
  scan for a binder's own name can decline on a third parameter.
  The generator also handles some bit casts and contiguous byte reads
  for write requests. A completed worker still owes the same equality.

## Limits

[Coverage](coverage.tsv) counts each named Julia definition with an arrow
in its printed type once in the dependency closure of the three roots.
It lists constants separately and omits internal names containing `@`.
A function needs at least one generated worker containing a successful
return. Specializations count once. Inlining alone earns no credit.
The path column follows generated calls from `Step_move`, then
`Run_booted`. Separate workers can be called as library functions.
This is a syntactic count. It proves neither reachability on actual
images nor completeness on any input class.

The engine can refuse even an ordinary expression. Examples include
unsupported primitive and subtype cases, a missing continuation,
a word overflow and exhausting the worker depth of 2,048. Some actions
propagate only ordinary results. All represented naturals must fit in
64 bits. The integer adapters also bound widths. The time and space
costs of immutable lists, recursive calls and recursive destruction remain.
There is no indexed heap, stack bound for the host or external service
loop. The driver compares endings and move counts. The original script
checks also compare the complete final state, including heaps.
