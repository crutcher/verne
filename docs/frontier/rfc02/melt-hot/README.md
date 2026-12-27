# Which Julia moves fit in a checked graph?

A move is one transition of the definition. The unit of this experiment is
all the moves of a whole program, including its driver, its calls into Base,
its host replies and its ending. Longer programs have more weight.

Start with [totals](results/totals.tsv), [the fifty](results/fifty.tsv)
and [the loops](results/loops.tsv). The other tables below separate what
a method costs from what compiling that method can cover.

## Repeat the count

From the root, set `EVAL_WORK` to a scratch folder on local storage and run

```sh
nice -n 19 docs/frontier/rfc02/melt-hot/run.sh
```

The command prints a fresh folder under `EVAL_WORK`. Results go in its
`tables/` folder. The histories need several gigabytes. The run fails if
the draw, historical move counts or frozen ranking change.
Repeated image exports can assign different object numbers. Compare
the tables. The intermediate image, graph and certificate bytes can vary.

This needs the history of this repository, Bun with zstd support, Python 3
for the existing yardstick, Julia 1.14.0-rc1 on Linux x86-64, Bazel,
Rattle and AnTT. Set `RATTLE` to the Rattle checkout and `ANTT` and
`JULIA` to absolute executable paths if the local defaults do not fit.
The command runs trusted historical Julia inputs. It builds in scratch,
leaving the yardstick and the current definition alone. Only use a checkout
where the historical revisions are available.

The graph generator works on the definition at `cf148c7f5`. This is the
revision used in the earlier whole-call experiment. The pinned
`one-evaluator/README.md` lists what the newer definition would need.
The scoring command uses the same definition for capture and replay.

## Programs and profiles

[The draw](draw.tsv) uses the recorded outcomes at
`39d40a7eb:desk/out/CORPUS.tsv`. We include all conformance programs from
the run and unsupported folders whose judge said right or differs.
This includes uncaught exceptions. A definition stop gives no whole
program. We omit stops and files without a result. The outside pool is
the 495 completed examples in the documentation of Julia's Base.
[The sampler](sample.ts) orders their IDs by SHA-256 of
`20261227/melt-hot/` followed by the ID. The first 30 join the profile.
The next 30 are reserved for testing. There are no replacements.

The yardstick collector supplies the examples. Conformance file names
come from its repaired table and file contents from `5d2c9b0e`.
The exporter uses rc1 with `-O1 --startup-file=no --threads=1 -C x86-64`.
We keep an image even where the exporter's own toy disagrees with Julia.
The historical outcomes determine inclusion. This experiment does not
establish agreement with Julia.

[Trace.antt](Trace.antt) takes the same `move ours` as the generated
Core term. The evaluator's test host answers requests. Its unproved
history writer saves a state per move, in pages of 8,192 transitions.
Each new page starts at the preceding page's final state. We check the
move total for every file against the historical ledger. The historical
yardstick used a more cautious judge for missing methods.

[The profiler](profile.ts) charges one move to the running frame before
the transition. The caller pays for pushing a frame. The callee pays for
returning. A move without a frame and a top-level thunk stay in the
denominator. The image's object numbers are local. Across files we group
by the exported signature including module, source file and line.
Local wrappers and methods allocated by the program keep the program ID.
A loop here is the interval from the target of a backward goto or
conditional branch through its last latch. Its count includes tests and
exits in that interval and excludes callees. Nested intervals overlap.
A revisit to the head from within the interval counts even on resuming a suspended statement.

The scratch folders `profile/` and `test/` each have `methods.tsv` in
rank order, `loops.tsv` with statement numbers, `edges.tsv` with call
counts, and `frames.tsv` by program. The test profile never selects a
method. The first profile fixes [the ranking](results/ranking.json),
including the three highest ranked methods that push a frame.
`test-fifty.tsv` and `test-loops.tsv` describe the second sample only.
All other tables use the original ranks on both samples.

## Measuring a graph

Each image has its own method table. In the first run, for each selected
method in that image we give the compiler at most two argument type tuples.
We choose the most frequent, breaking ties by first entry. This uses the whole
program's type frequencies, as in a profile-guided compilation.
The compiler sees only the first entry state per chosen tuple. A different
world, a different heap or another call of the same type can still miss.
We count those misses and all less frequent shapes against coverage.
The binder addresses the first task in the task list. The profiler
follows the running task even when another task is first. Moves with no
eligible call then count as `no entry` if still uncovered.

The baseline uses [specialise](../melt-proved/emit.ts) and the original
[wire writer](../melt-proved/input.ts). It knows `Bool`, `Char`, `Int64`,
`UInt64` and `Vector{Int64}`. Only a successful checker process
printing 1 qualifies. The entry matcher checks the reconstructed state
and all heap premises. Each successful jump of [the runner](../melt-proved/run.ts)
must reproduce the entire next recorded state. The driver ends a prefix
before a host reply, a failing guard or a handoff to an unknown caller.
A graph that immediately leaves can pass and earn zero moves.

The original compiler already follows calls. For each of the three
callers we also make and check a graph with a leave at the first nested
frame on each path. We keep the push, keep the same entry restrictions
and drop unreachable blocks. We measure the cut graph as the prefix of
the full run before its first nested block. It cannot resume on return.
Size means the sum of blocks over accepted pairs across the sample.

The runner measures every call independently. For the whole program it
takes a graph at a matching method entry whenever no earlier graph is
still running. It runs until the first move left uncovered. Only a fresh
entry can start another graph. Each move gets at most one credit, even
when both a caller and a callee could cover it.

## Three changes

1. [The new binder](wide.ts) handles arguments beyond the five original
   types. It guards type values, symbols and modules as constants.
   It gives each scalar payload a fresh register. It also visits fields of
   tuples and other immutable records, including packed variable arguments.
2. Heap references, memory references and pointers get registers too.
   For up to twelve heap lookups the binder records object types and the
   layout of small records. It follows one further level of references.
   Memory and string contents and lists above sixteen cells stay unknown.
   A method with an `enter` statement can also inspect the layout of the
   task object to save the current scope. The runner still checks all
   premises. The new graphs expand at most 160 blocks. Further blocks
   leave for the interpreter. The five old types still use `specialise`.
3. [The selector](entries.ts) keeps the original choices. It spends
   remaining slots, up to four in total, on frequent combinations of
   argument types and number of definition events. Different counts imply
   different definitions. An equal count never authorizes entry on its
   own. The graph still checks the full definitions. Neither the selector
   nor the binder uses method names.

## Reading the tables

Percentages use **all moves of the sample**. The first run is `before`.
The second is `after`. Compilation uses the same rules on the test images,
including their local type frequencies. It does not transfer compiled
graphs between images.

* [Totals](results/totals.tsv) and [programs](results/programs.tsv) split
  `hit` into moves in the fifty and moves reached beyond them through
  calls. The percentage in a program row uses that program's moves.
  `two_types` counts the same driver with only the original slots enabled.
  `tested_jumps` includes overlapping replays. The output columns count
  the union of stacks with a body named `print`, `println`, `show`,
  `showerror`, `write` or `unsafe_write`. We split moves in these methods
  from moves below them and report hits in their union.
* [Methods](results/hot.tsv) lists shapes selected, sent and accepted.
  A shape the compiler cannot express is never sent. `hit` charges
  covered moves to the executing method, whoever compiled them.
  `isolated` counts all moves covered with just that method's graphs,
  including callees. These figures cannot be added across methods.
  `entered`, `advanced` and `reported_handoffs` count independent calls
  which matched, took a jump or ended at a reported return or throw.
  [Stops](results/stops.tsv) gives the reason per call.
* Each `*-lost.tsv` partitions uncovered moves. Outside the fifty,
  there is no candidate for that frame. Inside, charge its own
  activation's first obstacle, even if a different graph ran briefly
  inside the call. An unsupported signature is charged to its first
  unknown argument. A nested entry can be busy if a parent was already
  running. A `return` can simply be the final handoff. The
  `*-causes.tsv` tables give the same breakdown by method.
* [Across calls](results/across.tsv) compares the cut and full graphs
  for each caller in isolation. `joint_cut` cuts only that caller with
  all other graphs still available. `joint_full` is the ordinary hit
  count. Both gains are in percentage points. Zero pairs means the
  compiler supplied no accepted graph for that comparison.

## Scope

The checker certifies the decoded graph for the supplied Core step.
We use the ordinary step and stop separately at requests. This does not
prove a whole driver or a coverage percentage. The image export, history
writer, [conversion](encode.ts) to Core values, wire format, correspondence
of checked and executed objects, state comparisons and counting scripts
are trusted. The [scorer](score.ts) compares each starting state with
AnTT. The [bridge check](bridge.ts) also checks a page of C006 transitions
with the Core interpreter. The program sample is limited to this
definition, its images and these two sources.
There is no measurement of speed.
