# Repeating a measurement

Run from the repository root with Bun. Use the toolchain and scratch variables
in the one-evaluator README. Use a separate scratch folder for each experiment.
The scratch folder must be on local storage. Never put it in the checkout.

Obtain the inputs with the existing yardstick collector. The input script
uses the original conformance revision to keep script IDs stable. The small
Julia launcher preserves the yardstick's CPU flag and specifies one thread
and optimization level one for both the exporter and the reference runs.

```sh
W=$EVAL_WORK
D=docs/frontier/rfc02/one-evaluator
Y=$D/../yardstick/yardstick.py
export TMPDIR=$W PYTHONDONTWRITEBYTECODE=1
nice -n 19 python3 "$Y" collect "$W/raw"
nice -n 19 bun desk/own/inputs.ts
export JULIA=$PWD/desk/own/julia NPROC=3 JUDGE_ANYWAY=1
ids=C171,C053,C007,C071,C123,C145,C106,D0842,U002,C006
nice -n 19 python3 "$Y" export "$W" "$ids"
export IMAGES=$W/project/src
mkdir -p "$W/shared"
stage=port
nice -n 19 bun "$D/generate.ts" --no-cache >"$W/$stage.path"
P=$(cat "$W/$stage.path")
cp "bazel-bin/$D/observe/observe" "$W/$stage"
for id in $(echo "$ids" | tr , ' '); do
    nice -n 19 bun "$D/image.ts" "$id" --project "$P" >"$W/shared/$id"
done
nice -n 19 bun desk/own/time.ts "$stage"
nice -n 19 bun desk/own/labels.ts "$P"
nice -n 19 bun desk/own/counter.ts
cp "$W/counter/run" "$W/$stage-counter"
nice -n 19 bun desk/own/profile.ts "$stage"
```

Build the corresponding driver first. Each case runs through its end or
100 moves, whichever comes first. These prefixes have no host requests.
Timing uses the normal compiled driver and includes loading, views and
printing. The separate counter is an unproved instrument. It attributes
each instruction to the innermost quoted definition in the code tree,
including code in saved closures. Consecutive returns and the last tick
belong to the preceding instruction. The driver owns the outer code.
The script checks that removing labels recovers both original trees and
that the measured transcript equals the ordinary transcript byte for byte.
It writes a row even for an unused definition. Suffixes on names are from
the standalone core, including generated match helpers.

Use `cp "$W/counter/run" "$W/$stage-counter"` after compiling each
instrument. Keep the normal driver at `$W/$stage`. A stage is one set of
step and view programs and the corresponding two drivers. With these
in place, `nice -n 19 bun desk/own/repeat.ts timed 3 port nth get` times
three passes alternating forward and reverse. The tab-separated log in
`$W/timed` is append-only. It gives stage, pass, ID, moves, CPU seconds
(user plus system from GNU time) and elapsed seconds. The script compares
the full driver transcripts, including all intermediate views.

To isolate one addition in a group, remove the newest wrappers from
the two code trees. The first command checks exact recovery of the
previous stage. The second keeps just the first two additions.

```sh
nice -n 19 bun desk/own/ablate.ts get take strip 2
nice -n 19 bun desk/own/ablate.ts - take same 4
nice -n 19 bun desk/own/time.ts same
nice -n 19 bun desk/own/profile.ts same
```

These intermediate measurements use derived code trees. The full groups
have independently generated and checked equations. The instrumentation
and timing scripts are outside those proofs. The scratch checker
`nice -n 19 bun desk/own/check.ts Names` tests a single terms module.

## Whole programs

Use the same scratch area for the collector, exports and images. Save the
historical right set from the repaired table. The export command takes
all IDs by default. The direct comparison needs two untouched runs, made
by the existing rc1 command. For playback use the final build with its
wide literal reader. Keep the original `port.path` for encoding states.
The commands below assume both stages were saved as above. To use only
the final checkout, use the earlier example with `stage=give`. Then copy
`"$W/give.path"` to `"$W/port.path"` if that path is absent.
The state encoder is the same.

```sh
awk -F '\t' '$3=="right" && $4~/^[0-9]+$/ {print $1}' "$D/../yardstick/table-repaired.tsv" >"$W/right"
nice -n 19 python3 "$Y" export "$W"
nice -n 19 python3 "$Y" rc1 "$W"
nice -n 19 bazel build --jobs=1 //docs/frontier/rfc02/evaluator:evaluator_unproved
stage=give
nice -n 19 bun desk/own/prepare.ts
nice -n 19 bun desk/own/prepare.ts --states
nice -n 19 bun desk/own/compare.ts first
FUEL=100000000000 nice -n 19 bun desk/own/run.ts "$stage" batch 315 first.queue 0 1
nice -n 19 bun desk/own/compare.ts last batch
```

Preparation can run again as more exports arrive. The optional second
reference worker uses `--reverse` and a separate print directory. They
claim IDs by creating directories. Use one writer for states.
The state files here use the `port` project. All versions share its value
encoding. The reference script uses the unproved evaluator's printer,
packer, driver and judge. Its runner also returns the final sight and the
reply log. The proved driver starts again at the original state, checks
the position and answer of each consumed reply and reconstructs the
streams. No unproved result supplies a machine transition.

Each queue contains available states ordered by the unproved move count.
The optional last two arguments are a worker index and worker count. Use
disjoint subsets on overlapping waves. Put further attempts in separate
folders. Pass all the folders to the comparison script. It checks that completed attempts for the same ID agree on moves,
requests and the observation. It prefers the
first complete answer and otherwise shows the last attempt. The separate
runs table keeps all results. The last
argument before the queue is a timeout in seconds across playback.
The initial runs through batch3 and again1 set it per driver invocation.
A limit written as `@file` reads seconds from a scratch file before each run.
Workers on the same batch claim IDs by creating a directory. Creating a
file named `pause` in that batch stops them before taking another ID.
The limiting move count is a million. Each step and observation has two
billion ticks of fuel by default. Set `FUEL=100000000000` to repeat the
later runs. Results can slightly exceed a timeout for process startup,
shutdown and file I/O.

In the resulting table, `previous` is the historical classification and
`judge` is the fresh wrapped comparison. Try the union of both right sets.
`unproved`, `wrapped` and the two `rc1` columns name differing parts of
the observation. A dash means no comparison. Streams are byte strings.
For untouched Julia runs the yardstick stores stderr as decoded text.
Exclude the uncaught error diagnostic at the yardstick's load-error marker,
keeping warnings before it. The image can supply a missing exception name. Direct
Julia supplies the status and output. These checks cannot compare arbitrary
returned values or certify the exporter.

## Reading the tables

`stages.ts` takes names of completed timing logs in the scratch area.
For example, use `nice -n 19 bun desk/own/stages.ts timed` after timing
all stages in one file. The logs must contain three complete passes per
stage. It takes the median of three totals for each column and divides by
the fixed move count. In the family table it does this per program. Times
are microseconds per move. CPU precision on each process is limited by
GNU time's hundredths of a second. The older single elapsed pass is kept
in `before.json` for comparison.

The law column names an AnTT file under `terms/src` unless qualified.
A range counts inclusive source lines. Both line columns omit comments
and blanks. The first counts the local law, including imports and the
wrapper. It excludes the old quoted index and the shared trial rules.
The second counts the associated loop invariants. The machine model and
Rattle bodies have separate costs. The two prefix rows split the same
file at the new cut lemma. The machine cache law is separate from the
marker in `terms/src/Memo.antt`. Proof and timing deltas can interact.

With replay enabled, the counter charges a cache miss to the code executed
to find the first return. On a hit it counts the executed transitions.
The profile log also lists the number of hits and the extra logical fuel
spent on them. The driver enforces this fuel even on a hit.

To measure the cost of loading tables, use
`nice -n 19 bun desk/own/batch.ts sequence >"$W/batched.tsv"`.
Each process reads the tables once and executes five independent copies
of a request. Each copy has fresh fuel and starts with an empty cache.
The script checks all five against a separate run. Sum CPU seconds over
IDs for each pass and divide by the total moves in that pass.

## Comparing versions

Start at `243353335` for the port. Use the same state images throughout.
Build each version's driver and run its generator before moving on.
The stage names in the tables refer to the following changes. Parentheses
indicate a timing of part of the group. They use the wrapper removal
above or omit a marker in the generator. For the shared native on ground
types use `nice -n 19 bun desk/own/ablate.ts - ground free 21 2`.

| Stage or group | Commit |
|---|---|
| nth, get | `c0863ab7c`, `b75a7aa8e` |
| (signature, same) take, lazy | `a84bebfec`, `6c45f5549` |
| (namesonly) events, (typesonly) values | `f85415af4`, `fb811acc2` |
| join, locals, combo | `623eca038`, `a786920ff`, `f693cf80b` |
| (marks, contains, alike) shapes, another | `e1f59bb9c`, `7e2e90aac` |
| memo, cut, sift | `193c53cc1`, `afa18ebc0`, `9663f926d` |
| args, binders, children | `a63c16352`, `316467643`, `744075b21` |
| (lengths) cells, varargs, wide input | `3026d04e4`, `6ec452856`, `18b8939ad` |
| (used) exports, effect | `1eb614887`, `a28f89dc6` |
| orderkey, putmap | `a28f89dc6` through `55da26a89` |
| (free) ground, super | `05db0f654`, `c5935130d` |
| (below) standard, kinds | `2f7700e17`, `4568c613f` |
| atomic, seek | `335dd98b1`, `d2d1e3bcb` |
| table, sequence | `723c044d4`, `d31003a34` |
| ways | `b25eb5e83` |

For each timing with two or more stages the script requires identical
output for every input. For a stage timed by itself it compares passes.
To get the same set of 1,163 inputs, the collector and the restoration
script above must precede the whole-program commands. The launcher sets
`UNTIL_UNWRITTEN` on export outside the historical right set if the
right list exists. This is the yardstick's second pass. It allows an
image whose run stops at an unsupported operation. Successful images
from the ordinary first pass can be reused.

A row in `TIMINGS.tsv` is one process. To rebuild the summaries, copy its
data lines without the header to a single timing log. Keep the corresponding
`$W/stage.ticks` files. Use `nice -n 19 bun desk/own/stages.ts timed` with
the log at `$W/timed`. Rows in `TOP.tsv` show each ranking independently.
A fused tick goes to the instruction taking the transition. An operand
that needed no transition of its own has no separate charge.

For a second comparison of the declaration index, use the longer
prefixes below. All nine have a quiet host through the budget. The
first three passes compare exactly the same trees under the same fuel
rules. Only the implementation of the native scan changes.

```sh
PROGRAMS=C135,C151,D0241,D0438,D0509,D0822,D0018,U002,C091 PREFIX=650 \
    nice -n 19 bun desk/own/repeat.ts longer 3 seek table
```

`LONGER.tsv` has these rows with a header. The `seek` driver scans
declarations from the beginning for each method. The `table` driver indexes them
once at the start of a scan. Both check the same contract.

The original and the delayed alternatives were also timed together
with `nice -n 19 bun desk/own/repeat.ts paired-final 3 port ways`.
Those rows are in `PAIRED.tsv`. This controls for changes in machine
load better than the times taken as the stages were built.
`BATCH.tsv` includes both `sequence` and `ways`, using the same batch
command above with the corresponding stage name.

For `ways` the generator uses the existing `Later`, `laterE` and `nowE` laws
in the proof of the new fold. There is no separate handwritten AnTT lemma.
The main changes are in `gen/folds.ts` and `gen/quote.ts`. The fold proof
changes in the generated `src/Folds.antt` under the project printed by the
generator.

## Measuring inside the machine

At `0ae55d267` (stage `union`) the right fold replaces the recursive
construction of `Types.union_of`. Its two measure lines count in the
loop column. For a second view of cost, use the following commands with
that driver's step and view.

```sh
nice -n 19 bun desk/own/counter.ts --clock
nice -n 19 bun desk/own/native.ts union >"$W/union-clock"
PROGRAMS=C135,C151,D0241,D0438,D0509,D0822,D0018,U002,C091 PREFIX=650 \
    nice -n 19 bun desk/own/native.ts union >"$W/union-clock650"
```

These give `NATIVE.tsv` and `NATIVE_LONG.tsv`. The clock instrument is
an unproved copy. Each replay must give the plain driver's transcript.
It times just the call to the native, including declines. It also times
the enclosing driver calls, one per move and one per observation. Divide
the sum over native slots by the sum for `driver`. These elapsed times
include descheduling and instrument overhead. Use them only to distinguish
broad costs. In particular, a timer can cost more than a short call.

The comparison now extracts the exception name from a direct diagnostic
when it begins with a type ending in `Error` or `Exception`. For a plain
message the corresponding kind column in `ANSWERS.tsv` says `image`.
This table compares each eligible reference with the image and the two
untouched runs, even when the proved driver times out. A difference in
exception fields can change the judge's verdict even if the observed
type and streams match.

Stage `closed` is `e11b6febd`. Here `instant` recognizes two new cases,
a closed lambda and a closed literal. In the counter, an owner marker
on the operand must be skipped for this test as well as on ordinary
operands. The change in the proof of `closedE` counts one edited line.

## Final comparison

The last stage, `give` at `528616b32`, can return a closure as the result of
a native call. A new instruction in such a closure has no source label of
its own. It inherits the active owner in the counter. Only loaded code
has independent labels. The uninstrumented driver measures time.

Use the commands in the evaluator README to build, check and run the small
and writing examples. Use `--no-cache` on the generator. The four C053 runs
use the budgets and fuel there. For the table in the report, the left half
selects rows of `STAGES.tsv`. The right half uses `FAMILIES.tsv`. These
samples were taken during development. For the headline comparison put
the port and final build in the same sequence of passes.

```sh
nice -n 19 bun desk/own/repeat.ts together 3 port give
nice -n 19 bun desk/own/batch.ts give >"$W/batched-give.tsv"
PROGRAMS=C135,C151,D0241,D0438,D0509,D0822,D0018,U002,C091 PREFIX=650 \
    nice -n 19 bun desk/own/repeat.ts long-final 3 ways give
```

These give `TOGETHER.tsv`, the `give` rows of `BATCH.tsv` and
`LONG_FINAL.tsv`. Use the same two clock commands as for `union` with
`give` for `CALLS.tsv` and `CALLS_LONG.tsv`. A count of calls includes
the work done in cache misses. A native answer requires no retry.

The yardstick move sum in the report uses
`awk -F '\t' '$4~/^[0-9]+$/{n++;m+=$4}END{print n,m}' "$D/../yardstick/table-repaired.tsv"`.
One millisecond per move means 3,600,000 moves per core-hour. The sum
uses historical moves. The new images and definition can change them.

The following commands combine attempt folders in order. Use your own
batch names for a fresh run. The final command requires an answer and
an attempt for every eligible program. It verifies the reported end,
move count and agreement columns against the reference table.

```sh
nice -n 19 bun desk/own/compare.ts final batch1 again1 batch2 again2 batch3 sample \
    batch4 again3 third2 batch5 batch6 retry batch7 batch8 batch9 rawcheck batch10 finish
nice -n 19 bun desk/own/summary.ts final --save
```

`CORPUS.tsv` includes the programs outside the two right sets.
`UNFINISHED.tsv` lists only selected programs that never completed.
`RUNS.tsv` includes the initial reader rejection on a wide natural in
C091, C063's first timeout and D0534's two interruptions. All three
finished on retry. A signal at the limit or the player's own deadline
counts as a timeout. A signal before the limit is an error. A missing
view counts as incomplete. An interrupted process can give no last move
count. In that case the moves column comes from the unproved run.
The unproved runner uses `careful` from `definition/tools/running.py`. This
can stop on a missing method. The proved driver always uses `ours`.

The two direct references are the raw stdout byte list, UTF-8 decoded
stderr and status in `rc1/ID.json`. No replacement character occurs in this
set. Five pairs differ between runs, all outside both right sets. To list
the counts and those IDs, run the following from the same scratch setup.

```sh
nice -n 19 jq -r '[length,.[0]==.[1],any(.[]; .err|contains("�"))]|@tsv' "$W"/rc1/*.json | sort | uniq -c
nice -n 19 jq -r 'select(.[0]!=.[1]) | input_filename | split("/")[-1]' "$W"/rc1/*.json
```

The diagnostic rule follows `yardstick/yardstick.py` lines 533–540.
The wrapper's exception comparison can see fields in
`definition/tools/running.py` lines 150–154. The observation hides those
fields in `definition/src/Meaning.antt` lines 55–59. D0109 prints `Any[]`
where direct rc1 prints `Union{Missing, Int64}[]`. U005 prints an extra
line containing `checked`. To read their bytes, use
`nice -n 19 jq -c '.[0].out|implode' "$W/rc1/D0109.json"` and
`nice -n 19 jq -r .out "$W/answers/D0109.json"` (hex), then repeat for U005.

C018 starts with `#3` in both evaluators and `#1` directly. D0308 ends
with `WeakRef("another string")` in both evaluators and `WeakRef(nothing)`
directly. Inspect these with the same two commands, using C018 and D0308.
The full comparison treats any differing byte as significant, including
fresh closure numbers.

The runs use multiple checked builds. Each queue starts with shorter
programs by move count. Refill the queue from the remaining cases when
more states arrive. `rawcheck` gives C018 and D0308 extra time because
their two references already differed. In the last batch the remaining
time is divided among waiting programs. A timeout censors the observation.
It establishes no lower bound on the definition's own work.

Run `nice -n 19 bun desk/own/native_costs.ts` for the proof lines and calls
by native opcode in `NATIVES.tsv`. It joins the final call counts with
the relevant stage rows. The extra singleton test (`kinds`) is charged
to `otherMethod`, including its use by the shortlist. Building the bit
vector once per scan (`table`) is charged to `shortlist`. The free-variable
test is shared by two functions. All its proof lines count once.
The native subtotal excludes replay, instruction fusion, variable
access and delayed histories. Stage totals count the change to line 182
of `terms/src/Sound.antt` again in `closed`.

The last three retries, in `finish`, use extra time on D0323, D0889
and D0934. These had relatively short reference times among the remaining
timeouts. `RUNS.tsv` records the limit and observed elapsed time for each
attempt. The longest programs tend to time out. Compare completed moves
with the total unproved moves over eligible rows to assess coverage.
Only the `give` rows use the final code. Every other completed row used
an earlier build of the same theorem.
