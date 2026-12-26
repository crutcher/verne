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
historical right set from the repaired table. The other column is optional
for scheduling. Run the first command for every ID, or pass comma-separated
batches to the export command as above. The direct comparison needs two
untouched runs, made by the existing rc1 command.

```sh
nice -n 19 python3 "$Y" export "$W"
nice -n 19 python3 "$Y" rc1 "$W"
awk -F '\t' '$3=="right" && $4~/^[0-9]+$/ {print $1}' "$D/../yardstick/table-repaired.tsv" >"$W/right"
nice -n 19 bun desk/own/prepare.ts
nice -n 19 bun desk/own/prepare.ts --states
nice -n 19 bun desk/own/compare.ts first
nice -n 19 bun desk/own/run.ts "$stage" batch 120 first.queue 0 1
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
folders. Pass all the folders to the comparison script. It prefers the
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
keeping warnings before it. The image supplies the exception name. Direct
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
`nice -n 19 bun desk/own/batch.ts super >"$W/batched.tsv"`.
Each process reads the tables once and executes five independent copies
of a request. Each copy has fresh fuel and starts with an empty cache.
The script checks all five against a separate run. Sum CPU seconds over
IDs for each pass and divide by the total moves in that pass.
