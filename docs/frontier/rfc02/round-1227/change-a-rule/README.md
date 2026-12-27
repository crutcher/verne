# Where checked arithmetic changes a run

From the repository root on the research machine, repeat the draw and both policy comparisons with

```sh
nice -n 19 taskset -c 8,13 bun docs/frontier/rfc02/round-1227/change-a-rule/repeat.ts
```

The command makes a fresh directory under `EVAL_WORK`. It prints its path first.
It runs the old rule and both proposals separately, then compares both tables with
[results](results). Each worker has a time limit. A slow batch gets another
chance one image at a time. To inspect a finished run, pass its path after
`--compare`. To run a few images, for example the arithmetic control and the
two reductions, use

```sh
nice -n 19 taskset -c 8 bun docs/frontier/rfc02/round-1227/change-a-rule/run.ts "$EVAL_WORK/small" C004 D0610
```

This needs the existing Bun, AnTT, Rattle libraries, and evaluator. The default
binary is the one in the neighbouring `plan-images/bazel-bin` worktree.
`EVAL_BIN` can name another. The baseline is in
`/opt/verne-yardstick/images/baseline`. Its original images are in
`/opt/verne-yardstick/images`, with replacements
from `corrected-x86-64/images`. The files under `corrected/in` are the inputs.
Nothing in those directories is changed. The saved answers are for the
exporter's wrappers. No installation, build or network access is needed.

## Reading the tables

* [images.tsv](results/images.tsv) is the draw in order. A dash means no
  selected loss. Other first moves count from one. A missing method or another gap means the
  definition stopped. Compare only the available prefix there. An equals
  sign means identical bytes on that stream. A byte offset counts from zero
  and is followed by old and new hex or EOF. The number after `uncaught#`
  names a type in the image.
* [losses.tsv](results/losses.tsv) lists **every loss on the old path**.
  Only the first applicable one predicts a fork. Later entries answer what
  would happen if earlier sites kept wrapping. Do not read them as a trace
  of the changed program. A frame gives the method, file, line and lowered
  instruction number. Line zero means there is no source line here.
  The two pairs describe the two successors of the same old state.
  Each gives the end tag (0 running, 1 uncaught, 2 other ending) and the
  number of exceptions being handled by the task. Different pairs witness
  different states. Equality of two such pairs would settle nothing.
* The JSON in the work directory includes both streams in hex, the raw
  ending, and each run's own events. An address in a raw ending is
  meaningful only within its heap. The comparison checks reproduced
  baseline endings, counts and streams, the first event in each replay,
  and the exact arithmetic of each reported loss using full integers.

## Checking the claims

```sh
(cd docs/frontier/rfc02/round-1227/change-a-rule && nice -n 19 taskset -c 8 timeout 110s antt check -j 1 --process-memory 4GiB --no-cache src)
nice -n 19 taskset -c 8 bun docs/frontier/rfc02/round-1227/change-a-rule/certify.ts C004 D0318
nice -n 19 taskset -c 8 bun docs/frontier/rfc02/round-1227/change-a-rule/certify.ts C167
nice -n 19 taskset -c 8 bun docs/frontier/rfc02/round-1227/change-a-rule/extra.ts
nice -n 19 taskset -c 8 bun docs/frontier/rfc02/round-1227/change-a-rule/observe.ts
```

`certify.ts` also takes any ID from the table. It writes an AnTT project
under the work directory. Look in its `src/RunID.antt` and `verdict`. The
table suggests move numbers. AnTT checks the claims directly on the
corresponding images. Large cases run one at a time and may hit the
114 second limit.

The checker sees the original image, its host and judge, and an initial
call from the saved runner. It imports the definitions from this checkout.
With `RAW` set to a run directory, the raw JSON supplies the same conjectures
before a table exists. A first move N leads to two declarations.

* `prefix_primitive` or `prefix_ordinary` proves equality of the state and
  host dialogue after any number of moves from zero to N − 1.
* `split_primitive` or `split_ordinary` proves that the states at N differ.
  It computes both successors in AnTT. A different end tag or count of
  caught exceptions witnesses inequality.

For an unchanged case, `safe` checks the old execution up to a real ending.
`every_policy` gives agreement for every filter on the detected overflows.
If only the ordinary rule stays clean, `for_operators` gives its agreement.
Both conclusions hold for every move count. The proof of a first split
makes no claim about later output. The checks use the normal AnTT cache
and the native extensions in [antt-project.json](antt-project.json).

To check all cases, one process per image, use

```sh
tail -n +2 docs/frontier/rfc02/round-1227/change-a-rule/results/images.tsv | cut -f1 | xargs -n1 nice -n 19 taskset -c 8 bun docs/frontier/rfc02/round-1227/change-a-rule/certify.ts
```

`extra.ts` exports [eight short controls](Extra.jl) together with Julia rc1
and checks [their claims](cases/Extra.antt). It prints the counts of moves
before five selected losses. Two controls compare the operator rule
with a filter that selects all signed overflows. The latter only serves
as a diagnostic. `observe.ts` tests Julia's experimental macro
in fresh rc1 and rc2 processes. The macro has its own scope, including unary
negation, and constructs its own messages.

## What the rule covers

[Change](src/Change.antt) checks a direct or deferred intrinsic call with
two ordinary bit values of the same built-in integer type after promotion.
It uses the overflow flags of the definition's checked arithmetic. The
operator version also requires a direct call from the matching Base operator
by module and method name. This is a rule on these images. It leaves unary
negation, shifts, custom types, symbolic addresses and conversions alone.
The new exception carries the fixed message `integer overflow`.

[Trial](src/Trial.antt) uses each runner's own host and judge.
[Prefix](src/Prefix.antt) reasons about a single thread with any answering
host, including one that remembers the whole exchange.
[Quick](src/Quick.antt) lets the checker use just a request count for
this particular kind of host. Its conclusion still refers to the full
exchange. The results concern executions from exported images. Neither
the exporter nor the fast evaluator is certified. A change in dispatch
may need methods the original program never reached.

## Following the six stops to a return

Use the path from the draw as `DRAW`. Use the path that `cover.ts` prints
as `COVER`. Keep them separate. Run each batch in order.

```sh
nice -n 19 taskset -c 8 timeout 270s bun docs/frontier/rfc02/round-1227/change-a-rule/cover.ts
nice -n 19 taskset -c 8 timeout 230s bun docs/frontier/rfc02/round-1227/change-a-rule/replay.ts "$COVER" "$DRAW" D0610 D0318 D0462
nice -n 19 taskset -c 8 timeout 230s bun docs/frontier/rfc02/round-1227/change-a-rule/replay.ts "$COVER" "$DRAW" D0302 D0288
nice -n 19 taskset -c 8 timeout 230s bun docs/frontier/rfc02/round-1227/change-a-rule/replay.ts "$COVER" "$DRAW" D0442
cmp "$COVER/covered.tsv" docs/frontier/rfc02/round-1227/change-a-rule/results/covered.tsv
```

The six documentation inputs share one fresh image. Two extra entry
points call the original error printer with an overflow and an undefined
variable. None of the six calls those entry points. The exporter can now
include methods for those errors. Replaying an ID repeats all three runs.
The last batch checks all six against the saved old answers and the earlier
first moves, operands, top sites, successor marks and available output
prefixes. [covered.tsv](results/covered.tsv) quotes output as JSON strings.
These runs use the new method table. The checks do not establish equality
of heaps across different images.
