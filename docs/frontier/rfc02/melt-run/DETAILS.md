# How it works, and how each number was made

[README.md](README.md) has the question, the answer and its limits.

A compiled Rattle interpreter runs [two Julia programs](program.jl).
One calls `s` with 1 through 24 and writes a letter every fourth call.
The other uses all eight word functions, including a throw into a
waiting caller. A [third program](change.jl) replaces `s` between calls.
The same interpreter can run without shortcuts, with just `s`, or with all eight.

## Repeat the experiment

Use Linux x86-64, Bun, Bazel, Julia 1.14.0-rc1 and the Rattle toolchain
described in [melt-rattle](../melt-rattle/DETAILS.md). Set `EVAL_WORK`
to a scratch directory. Set `RATTLE`, `ANTT`, and `JULIA` to absolute
paths if the defaults in [run.sh](run.sh) don't fit. From the repository root run

```sh
nice -n 19 docs/frontier/rfc02/melt-run/run.sh
```

The local Git object `cf148c7f598e0d1be55e5b7473835673c63d2b7a`
on `rfc02/engines-fast` supplies one-evaluator and **its matching
definition**. The newer definition here has changes to the event and
input representations. The script uses `git archive` in a fresh scratch
directory. It leaves the checkout alone. It needs no saved images, terms,
graphs or binaries. It prints the scratch path first.

The script exports the Julia methods again, generates the interpreter
terms, checks each graph, generates and proves the kernels, and links
the runner. Inspect the files under
`build/docs/frontier/rfc02/melt-rattle` in scratch. For instance,
`sum/src/lib.rt` ends with `exit`, `enter` and `attempt`.
`sum/specs/Lib.antt` gives their meaning. The input for the native
runner is `job` followed by a request. To replay just the loop checks,
set `w` to the printed directory and run

```sh
p=docs/frontier/rfc02/melt-rattle/runner
cat "$w/job" "$w/loop.stops" | nice -n 19 "$w/build/bazel-bin/$p/runner"
```

Each `done` record gives moves, moves covered by shortcuts, returned
integer and byte count. Exactly those bytes follow. A `hit` gives the row
index in [the method list](../melt-rattle/examples.ts), move offset,
moves covered, frame world, method origin (image or allocated) and guard
visits. A `miss` omits the count of moves covered and the visits.

A request starts with the case number (0 growing, 1 together, 2 change)
and a mode. Modes 1 and 6 take a count and that many budgets. All other
public modes run to completion.

| Mode | Action |
|---|---|
| 0 | Trace the fast calls |
| 1, 6 | Compare every requested stop with all methods, or just `s` |
| 2, 3, 7 | Time plain execution, all methods, or just `s` |
| 4 | Profile steps of the growing loop |
| 5 | Time successful guards on the calls in `together` |

In `times.jsonl`, `i` is the case number. Each native sample is a duration
in nanoseconds. The median array is in mode order 2, 3, 7 where applicable.
A guard number indexes the method list. Profile values are pairs of
event count and total nanoseconds.

## Why a call can return to the interpreter

The old printer assumes an empty stack below the callee. That graph can
perform the final return. [stage.ts](stage.ts) gives the suspended stack
its own register and stops specialization before the first access to it.
Every jump must keep the allocation count, heap and stack. The interpreter
resumes before a return or throw would inspect the caller. The loop in
`s` takes 24 moves per trip. With enough budget, the graph covers `24n + 13`
moves on the positive arguments here. A short budget can leave the graph
at any block. If the next jump costs more than is left, the interpreter
spends the balance one move at a time.

[connect.ts](connect.ts) reads each checked wire file. Paths to register
leaves give candidate words and trees. The function type and pc select
a candidate row. Neither choice needs to be right for safety.
[gate](gate/src/lib.rt) checks the complete build equation from
[Enter.opens](../melt-proof/src/Enter.antt). In particular, the method
body, frame world, definitions, waiting status and all unmentioned cells
have to match. A word outside 64 bits, a closure pattern, or a closed
comparison that runs out of depth can lose a hit.

[pack.ts](pack.ts) interns the initial states and the constants of every
graph in one table. The loader creates a single reference-counted object
per row. On each full test hit [measure.rt](runner/src/measure.rt)
requires physical identity of the definitions. It counts visits by
walking the successful comparison, stopping on equal addresses. This
count includes fresh cells such as the list of empty SSA slots. The
loader script also prints the minimum for each pattern assuming every
fixed subtree is shared. Both counts exclude
candidate reads, which the separate time of `enter` includes.

On exit the label selects the exact register width. The generated
`materialized` proof checks the switch against `rebuild` on **all**
tuples, including out-of-range labels. The Rattle function `restore`
reuses constants and saved values and builds the pairs that contain
registers. Each `attempt` has the contract `Safe`. On success, given a
checked graph for the watched step, the count fits the budget and the
whole result is reached through that many calm moves.
[Prefix.antt](Prefix.antt) specializes that contract to the definition.
It assumes that the initial value encodes the current Julia state and
that the checker accepted exactly the loaded graph for those terms.
No ending or request is crossed.

## Checks and limits

* [Cases.antt](Cases.antt) boots both exported calls. The image also
  declares the definition's `define_method` builtin. As in
  [redefine](../redefine), a short hand-lowered top-level frame supplies
  a CodeInfo, calls the builtin and executes `latestworld`. The old row
  must hit before the change and decline the second call to the same
  singleton function. Any change in the definition table can invalidate a
  row. There is no recompilation or selective invalidation.
* [Answers.antt](Answers.antt) evaluates the definition directly.
  [check.ts](check.ts) also compares the two native modes to Julia.
  These cases have one thread. The host supplies quiet input or answers
  a single-byte write to stdout. It appends the byte on acknowledgement.
  A pending write at a budget boundary has yet to contribute that byte.
* [The runner](runner/src/main.rt) records two independent executions.
  The plain one supplies a reference at every move. The fast one checks
  each boundary it visits and records its own prefix. Each budget starts
  at zero and reruns every shortcut with the actual remaining budget.
  It shares ordinary moves and views with the fast run only while the
  entire state and output length agree at the same move offset. A shorter
  jump, even one of zero moves, ends sharing. The interpreter runs the
  remaining steps. The interpreter keeps its proved memo table between
  budgets. Both full runs start with it empty. At each stop, state, move
  count, view and every byte are compared with the plain run without a hash.
* [budgets.ts](budgets.ts) tries 0 through 5,000 and then 200 distinct
  seeded draws above 5,000. It fills in the gaps through termination
  plus one. Both versions of the growing loop have 11,843 budgets.
  The shorter programs also cover every budget through one past the end.
* [time.ts](time.ts) times separate runs without trace reuse. It rotates
  the native order over three samples (`SAMPLES` overrides). It discards
  interrupted groups at one-minute load 20 or higher. `times.jsonl`
  contains raw samples and the sampled load range. [time.jl](time.jl)
  warms Julia first. Both timers include the caller and output into
  memory. Julia uses an IOBuffer. The exported code follows the exporter's
  file stream methods down to the write request. Neither timer includes
  process startup, compilation, loading, comparison or final OS output.
  The profile groups ordinary steps by the statement waiting in `growing`,
  including callees. It also times views and attempts separately.

Trust the pinned definition as a model, Julia lowering, the exporter,
the hand translation, the normal form and wire readers, and the agreement
of checker data with the linked program and graph table. The host loop
is tested. Its selection of terms, input policy, byte decoding, tests and
clocks are outside the semantic proof. AnTT, its native extensions and
caches, Rattle, its libraries and the native compiler are trusted.
There is no theorem about arbitrary Julia text or host IO.
