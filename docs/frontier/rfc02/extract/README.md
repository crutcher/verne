# From Julia equations to proved Rattle

This experiment generates a library of primitive operations and their proofs.
It reads a subset of the AnTT source in [the definition](../definition/).
The Rattle contracts call the original definitions. The checker verifies
each generated implementation. The translator itself has no proof.

## Rebuild

On a fresh checkout, [check the definition](../definition/README.md) first. The reference comparison uses its ignored project file.

From the repository root on x86-64 Linux, with Bun, Bazel, the Rattle
toolchain and a writable scratch directory in `EVAL_WORK`, run

```sh
nice -n 19 bun docs/frontier/rfc02/extract/tools/check.ts
```

[The tool finder](../evaluator/find.ts) looks for the Rattle checkout beside
this repository. Set `RATTLE` if it lives elsewhere. The command rewrites
the generated files in place, builds the library and drivers, compares
results and returned states with the separate [evaluator](../evaluator/),
then times 13 selectors and seven helpers against [transcribe](../transcribe/).
The evaluator files go in `$EVAL_WORK/extract-check`. Add `--emit` to
regenerate without checking. To check existing code alone, run
`bazel build //docs/frontier/rfc02/extract`.

[The comparison](tools/reference.ts) builds the reference calls from job
names, input types and the primitive table. It shares the generated job
interface. The evaluator and the comparison are unproved. The state
printer handles the test fixture and flags other shapes.

## Call one operation

Use `extract::rows::{Job, run, Answer}`. First check that both operands
have the same primitive type, as in [two_values](../definition/src/Intrinsics.antt#L135).
For two bit values of that type,
pass `run(Job::on_add_int(t, a, b), &state)` a transcribed type and two
`Nat` payloads. This calls the typed integer operation. For the arithmetic
alone, `Job::add_int(width, a, b)` takes three `Nat`s. The corresponding
answers are `Answer::value` and `Answer::arithmetic`.

[coverage.tsv](coverage.tsv) gives the first source pattern, job names,
contract level, special hint or first obstacle, and handler entry for each name
with a row. A returned `Next::calls` asks the caller to run another function.
The class column comes from the definition. A selector applies a successful table
lookup. A `perform` equation covers the result and state for the particular
handler and pattern shown by its worker's contract. The caller must select
the right job and supply the context fields it uses. No worker changes
the heap. There is no general argument decoder or implementation of `move`.

## Extend

Start with [the generator](tools/generate.ts). Helpers are listed in
dependency order. [The lowerer](tools/lower.ts) matches constructors, borrows
inputs, moves vectors and emits recursion measures. [The dispatcher](tools/dispatch.ts)
applies the selected worker's equation. Edit the scripts and
`tools/invariants.in` to change `src/rows.rt`, `proofs/Dispatch.antt` and
`proofs/Invariants.antt`. Other library files are shared support and three
hand trials. [lot.tsv](lot.tsv) tracks a fixed sample from an older quotation,
less `Verbs.share`, `Verbs.stretched` and `TypeRows.sort_text`, which the
definition no longer has.
The first generator prelisted the initial successes as helpers.

The reader assumes the spelling and layout of these modules. Review the
generated contracts and table diff on an update. Recursion uses the host
stack. List construction can copy or move the entire tail at each step.
