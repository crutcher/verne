# How the 30 methods were melted, checked and counted

[README.md](README.md) has the question, the answer and its limits. Paths and commands
are relative to this folder.

## Run a file

Run here with Bun, GNU timeout, Bazel with the repository toolchain,
a Rattle checkout and Julia 1.14.0-rc1. Set `EVAL_WORK` to an absolute
scratch directory. Set `JULIA`, `RATTLE` and `ANTT` to absolute paths
for the executable, checkout and proof checker if the repository
defaults do not fit. Use the generated Core term in `TERM_DIR/step`.
Initialise the definition project with
`../definition/check.sh --version`, then set
`export TERM_DIR="$(JOBS=1 nice -n 19 bun ../one-evaluator/generate.ts)/work"`.

Only use trusted Julia files. [The exporter](export.ts) copies the file
to scratch, appends calls and executes it repeatedly to find callees.
Use a plain function name in Main, with one or more Int64 arguments.
Keep names like `t001` and `x001` free for the probes. Relative includes,
interactive input, missing methods and functions outside the exporter's
subset can prevent export. Calls with side effects can have them more
than once.

```sh
nice -n 19 bun checked.ts method demo.jl f
nice -n 19 bun checked.ts method demo.jl triangular
```

Substitute your file and method name. Append the arity if it differs
from one. Each command builds the checker, exports, selects the body
by dispatch in Core, compiles once, checks and tests. After a successful
build, set `BUILT=1` to reuse that binary while the checker is unchanged.
Each method has ten minutes including export, excluding the shared build.

The JSON includes the path of the accepted wire file in scratch.
It holds the step, program and certificate together. The command
replaces the file for the same name. A nonzero exit means the graph
did not qualify or a tool failed. A partial graph can still have a
certificate. To inspect just the verdict use the binary below. Only
use files written by [the matching printer](input.ts).

```sh
bench=../../../../bazel-bin/docs/frontier/rfc02/melt-proof/checker/bench/bench
nice -n 19 "$bench" < "$EVAL_WORK/f.wire"
```

## Reproduce the tables

```sh
nice -n 19 bun checked.ts tables
```

The command reads the committed draws and runs one method at a time.
Supply group names after `tables` to select `controls`, `old`, `fresh`
or `blind`. It writes one JSON object per row to `GROUP.jsonl` under
`EVAL_WORK`, replacing the selected groups. To reuse prepared entries
set `STARTS` to the file that `../melt/prepare.ts` prints, and `IMAGES`
to the folder that `../melt/images.ts` prints.
To reproduce the table text without executing any methods, use
`nice -n 19 bun checked.ts tables --read DIR` with the saved rows.
For the rows kept here the comparison is

```sh
nice -n 19 bun checked.ts tables --read rows | cmp - TABLES.md
```

[The sampler](../melt/draw.ts) uses the same strata, source headers,
dispatch witnesses and hash order as [the earlier experiment](../melt).
It removes every witness of all sixty prior headers after excluding
the ten controls. It uses seed `20261227/melt-proved`. Some exported
helpers are in Main. This is a sample of exported methods, not a
frequency estimate for arbitrary Julia code. To check the third list
independently, set `IMAGES` to the folder of all twenty images and run

```sh
nice -n 19 bun ../melt/pool.ts > "$EVAL_WORK/pool"
nice -n 19 bun ../melt/draw.ts "$EVAL_WORK/pool" blind | cmp - ../melt/blind.tsv
```

## Scoring

* **Melt** requires at least one return or throw handoff. All arms
  must avoid an explicit early exit, a stopped definition or a host request.
  Even an unsampled arm can disqualify the graph. The only discarded
  branch is the impossible fourth outcome of a three-way comparison.
  Entry, every compiled state and the final handoff must pass on
  every sample with both an empty and a suspended caller stack.
  A failed runtime guard loses that sample. Guard success on other
  inputs is unknown.
  Reads of marked code or definition tables during execution fail it.
* **Wire** gives the checker verdict even on incomplete graphs.
  **Accept** requires both Melt and Wire. **Half** requires acceptance
  and a handoff on at least half the inputs. It follows from the strict
  melt rule. **Normal** additionally requires ordinary returns on at
  least half, the earlier experiment's second score. An escaping throw
  that a caller catches is still a throw. Count each input only once.
* A handoff stops **before** the move that delivers a result or
  propagates an exception to the unknown caller. [The runner](run.ts)
  executes the emitted graph. [The trial](trial.ts) compares its
  entire state with direct Core execution at every jump and checks
  that the next Core move exits this invocation. It never counts a
  return after fallback. Progress testing ends at the boundary.
* Controls use the first 32 [control inputs](../melt/samples.ts), with
  independent result checks. The first draw keeps its [old inputs](../melt/measure.ts).
  The other draws and user files use the [eight later inputs](../melt/inputs.ts).
  The limits are 2,000 moves per input (10,000 for controls), 2,048
  blocks, 32 forks per block and ten million visits per reduction path.
  First stops use block discovery order and zero arm first. A timeout
  or crash stays in the denominator.
* **Cert B** counts the added wire bytes, including new shared rows,
  digit counts and separators. Block premises belong to the program.
  The certificate includes the evidence for every incoming jump.
  **Emit s** includes specialisation and wire printing. **Check s**
  includes starting the checker and reading the entire file. **Wall s**
  includes worker startup, loading, dispatch and tests too. Shared
  builds and image preparation are outside these times.
* The raw rows use zero-based `index`. There `accepted` is **Wire**,
  `first` is empty for a melt and `sampleStop` records the first
  dynamic stop when one occurred. The table reports the static stop
  first. `checked` counts jumps compared in both caller contexts.
  The table numbers rows from one, like the draw files.

## What is checked

[The design](../melt-proof/DESIGN.md) gives the theorems. [The checker](../melt-proof/checker/)
proves exact prefixes from block states whose premises hold. A block
can leave immediately. A pass gives no lower bound on the number of
moves, no timing guarantee and no proof of Julia source export, entry
binding, file decoding or the TypeScript runner.

[The emitter](emit.ts) uses the earlier liveness analysis to hide
dead slots behind registers. A jump must still supply the original
value. It binds vector headers and storage by lookup premises at
entry. Every incoming edge to a later block has to justify all its
premises. A `verify` instruction checks a shortcut against a proposed
result before using its shape. The instruction leaves the block state
unchanged if the answer differs. This permits typed cell loads,
physical lengths, lookup after allocation and reloads of possible
aliases after a write.

For writes, the first read gives an index. On the next lookup the
emitter exposes a prefix through that cell and checks it against the
heap. The original list update reduces on this prefix. The suffix
stays in a register. To fit the fork budget the binder limits affected
stores to twelve physical cells, including spare capacity. **Bound**
marks such rows. The guard still checks the actual spine. Read-only
stores have no such capacity limit. With all images prepared, run
`nice -n 19 timeout -k 2s 598s bun stores.ts` for shared backing
stores, including the last supported cell and over-capacity declines.

The script reduces conversions and list operations through Core.
It has no extra rewrite for unbounded repetition, bit counting or
integer-to-float rounding. These operations can exhaust the fork or
block limit. No shortcut from the wide experiment is assumed correct.
