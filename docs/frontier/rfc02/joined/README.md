# Two interpreters for one Julia run

[Run](src/lib.rt) takes a loaded Julia state, a log, a move budget,
fuel per evaluator call, a program for the evaluator, a stretch and
an empty trace for the host. The [generated workers](../all-by-script)
try a move on immutable data. If they decline, the [evaluator](../one-evaluator)
gets the original state and the same log entry. Only a successful move
advances the log. At the end of a stretch of slow moves the loop tries
to return to the workers. A stretch of one tries after each move.
When the initial state is already a tree, call `resume`. The typed
entry calls that same loop with a typed cursor.

## What the contract says

For `step` satisfying [Step](codec/src/Tree.antt), the result of `run`
satisfies [Result](specs/Lib.antt). There is a state `t` with both of
these properties.

* The returned cursor has exactly the tree of `t`.
* [Report](../stackless/basis/src/Prefix.antt) holds for the original
  state, log, budget, `t` and the returned count and reason. In particular
  `t` is the definition's state after that many moves with `Choice.ours`.
  The log continues with quiet moves on thread zero.

A run ends at an ending, at the budget, or on an evaluator call that
returns no answer. In the last case the contract gives the exact call
on the next input that returned none. [Fuel.needs-more](slow/Fuel.antt)
shows that any successful retry on those inputs needs more fuel.
There is no guarantee a larger budget of fuel will suffice.
The evaluator's [power guard](../one-evaluator/arithmetic/laws/src/Lib.antt)
refuses an elementary exponent above 4,096. Its
[default translation](../one-evaluator/terms/src/Power.antt) splits an
exponent into two, raising this limit to 8,192.
An exception or a stop in the definition is an ending. Either takes
precedence over running out of budget.

[Step.stepOK](slow/Step.antt) supplies the premise for the actual code
tree `Finish.step`. Check this separately after generating that tree.
The linker derives the same tree for each value from the evaluator's
representation relation, including its compact tags and mutual recursion.
It identifies the two encodings with `Encode.encodeState` and
`Encode.encodeInput`. The premise is about the loaded program. Selecting
the right file and loading it are still the caller's responsibility.

[Schema](gen/schema.ts) follows concrete fields from `State` and `Input`
in the standalone print. [Tree](gen/tree.ts) assigns constructors their
tags and lays out records. [Bridge](gen/bridge.ts) emits total Rattle
functions with contracts for each concrete type. Success of the decoder
means that encoding its answer gives the original tree. [Unique](gen/unique.ts)
projects equal fields and discriminates tags to show that two states with
one tree are equal. A natural wider than 64 bits can prevent decoding.
The loop can keep moving on the tree in that case. The handback proof
only uses equality of trees. The induction in [more](specs/Lib.antt)
uses one successful move and `Prefix.advance`. It is independent of the
length of a stretch and the list of workers the generator knows.
For `resume`, the claim applies to each initial state whose encoding is
the starting tree. [From and Since](specs/Lib.antt) express this
condition for the final result and the loop invariant.

One cache holds the definitions of types and methods and their tree.
The [invariant](proofs/Invariants.antt) requires the pair to agree.
On the next trip, `Rc::ptr_eq` can establish that the table is unchanged
and the cached representation can be reused. If the table changed,
the converter checks or constructs the new table in full. No cache
of method answers is needed.

## Build and check

Use the [repository toolchain](../../../TOOLCHAIN.md) on x86-64 Linux.
Set `RATTLE` to its checkout, `ANTT` to its checker, `EVAL_WORK` to
an existing writable scratch directory, and `IMAGES` to the directory
with the corrected yardstick image and runner pairs. Run from the
repository root. The checked-in generated sources build directly.

```sh
D=docs/frontier/rfc02
J=$D/joined
export RATTLE ANTT EVAL_WORK IMAGES JOBS=1
nice -n 19 bazel build --jobs=2 //$D/all-by-script/... //$J/... //$D/evaluator:evaluator_unproved
nice -n 19 bun "$D/all-by-script/gen/print.ts"
P=$(nice -n 19 bun "$D/one-evaluator/generate.ts")
nice -n 19 bun "$J/slow/check.ts" "$P"
nice -n 19 bun "$J/driver/load.ts" "$P/work/step" "$EVAL_WORK/program.bin"
nice -n 19 bun --smol desk/own/corpus/prepare.ts --count 20
nice -n 19 bun "$J/driver/check.ts" --bridge --count 20
nice -n 19 bun "$J/driver/check.ts" --limit 15 --count 20
```

The [comparator](driver/check.ts) takes a limit in seconds per process.
It records successful and unsuccessful attempts in TSV files under
`$EVAL_WORK/runs`. Use a fresh `--output NAME` to repeat a trial.
With no count it selects every right answer in the manifest. It can
also take IDs. `--shard 0/4` selects the first of four disjoint groups.
It warns about missing fixtures and skips them. Verify that the tables
cover the entire selection. More on [repeating the measurements](../../../../desk/own/README.md).

The default fuel is 2,000,000,000 evaluator transitions per call.
The default budget is one move beyond the reference ending. Set
`--budget`, `--fuel` and `--stretch` to exercise shorter runs.
A typed image starts with a stretch of one. A wide image enters on
the tree with a stretch of 128. Use `--tree` with a `--full` fixture
to try that entry even on a small image. The [wire format](driver/tree.ts)
preserves arbitrary naturals in the state and ending. The log still
uses word-sized thread numbers and inputs. The round trip test
requires a typed image.

To regenerate the bridge after printing the core, run the following.
Repeat both proof checks after regeneration.

```sh
for f in gen/tree gen/unique gen/bridge driver/load
do
  nice -n 19 bun "$J/$f.ts"
done
```

## Limits of the experiment

The axiom and toolchain boundary is that of the two interpreters,
including their models, library contracts, native operations, proof
caches and compiler. The result starts at the in-memory state and log.
It assumes enough memory and stack. Recursive data, conversions, and
destruction can exhaust the host stack. Outside a cache hit, conversions
walk the entire tree, including repeated occurrences of shared data.

Use trusted local inputs. The driver and [fixture producer](../../../../desk/own/corpus/README.md)
are outside the theorem. A reference run generates the input log.
The host reads actual pending write requests on the moves that consume
answers. It checks both byte streams, reply indices, move count and the
whole ending against the reference fixtures. The comparison with rc1
is through the yardstick's visible outcome and bytes. The trace and
timings are measurements. Report makes no assertion about either.
