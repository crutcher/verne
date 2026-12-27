# Proposals, in order

## Preserve the last result when running documentation examples

**Ran** — D0598 asks for `logrange(10, 4000, length=3)`, then checks
`ans[2] ≈ sqrt(10 * 4000)`. In the yardstick, rc2 tries to index
`nothing`. Save the first value as `r` and use `r[2]` and the same
check prints `true`. Run `bash docs/frontier/rfc02/round-1227/regex/ans.sh` for both inputs.
D0599 also indexes `ans`. D0041 calls `vec(ans)`. These are the three
most expensive error displays in the [profiles](./round2.tsv).

**Read** — [The reference driver](../../yardstick/show_inputs.jl#L3)
displays a local result without updating `ans`. So does the lowered
wrapper in `docs/lowered/D0598.jl` lines 9–18 in scratch. Agreement
between the two can hide a different question from the example's.

**Guess** — First compare these three with rc2's interactive driver,
including silent inputs and errors. If the examples are meant to model
the REPL, update both drivers together and re-export under new IDs.
Keep the old cases to test error rendering. Stop if the reference REPL
also loses the value or the intended contract is explicitly script mode.

## Avoid promoting zero on every name in a module

**Read** — Julia 1.14.0-rc2's `base/show.jl` lines 685–696 searches
module names for type aliases. Two tests in `base/runtime_internals.jl`
lines 227 and 529–530 compare a C integer with a machine-sized zero.

**Ran** — [This probe](./width.jl) calls the same C functions on
every defined public name of Base. It compares the original predicates,
versions with a `Cint` zero, and native Julia. On 1,255 names, the
answers agree for both predicates. Each fell from 140,560 to 22,590
statements on the exporter's interpreter. Run
`nice -n 19 docs/frontier/rfc02/round-1227/regex/rc2.ts -C x86-64 docs/frontier/rfc02/round-1227/regex/width.jl`.
The [37 profiles](./round2.tsv) contain 314,750 such predicate
calls, each costing 112 statements.

**Guess** — A change to Julia could save about 29.6 million of 147
million interpreter statements at 94 saved per call. We lack a native
speed measurement and evidence for redefined comparisons. First try
a Julia patch with typed zero and test deprecated names, imported names
and changing worlds. Drop the patch if behavior changes or normal Julia
already eliminates the cost. For the present images, an evaluator
shortcut would separately have to preserve the original moves, state
and dispatch. Do not substitute the shorter Julia program in a verdict.

## Keep progress when a long evaluation loses its time slot

**Read** — [The evaluator](../../evaluator/src/main.rt#L427)
can save and resume the plain mode. Our memoized runs return a report
only when done. Suspending one worker per program keeps its whole heap
resident and loses all work when the session ends.

**Guess** — First make a resumable memoized run of D0104. At a Julia
move boundary, save the state, budget, host index and streams, then
resume with empty caches. Record the image and definition fingerprints.
Compare the entire report against uninterrupted evaluation after stops
before and after a foreign call. Reject the design on any difference,
or if restoring costs more than replaying a slice.
