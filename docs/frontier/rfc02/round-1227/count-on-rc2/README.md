# A new count on Julia 1.14.0-rc2

## Draw before running

From the repository root, `nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/draw.ts` writes [draw.tsv](draw.tsv).
Seed `stops-count/1.14.0-rc2/2026-12-27`. Take the smallest SHA-256 digests of
the seed, a newline and the UTF-8 program name in each pool. Round the old
script share (224 of 1,163) to 39 scripts and take 161 documentation examples.

* F comes from tests/conformance/run and unsupported in this checkout.
  Exclude old script stems, even if moved or edited.
* DM comes from the supplied Julia source's doc/src/manual (rc1 text).
  The archive already used Base docstrings. These are further Julia
  documentation examples. Omit the six chapters listed in draw.ts on
  external processes, networks, foreign calls and concurrency. Use the
  yardstick prompt and continuation rule on Markdown. Join inputs by named
  session within a chapter, otherwise give the block its zero-based index.
  Keep prompt inputs only. Do not add setup code or expected output.
* Drop duplicates against **all 1,241** archived inputs and then within
  the pools, scripts first, in sorted file order. Compare after replacing
  the session separator with a newline and trimming outer whitespace.
  After ranking, also reject bodies that agree after dropping text from
  each # to end of line and removing all whitespace. This errs toward
  exclusion even inside strings. Keep the original ranks as IDs.
  The manifest also binds the untrimmed bytes. Fresh means outside that
  archive. An author's earlier exposure to an example cannot be ruled out.

The forecast is 955 of the original 1,163 (874 plus about four fifths of
the unfinished hundred) and 142 of 200 (34 scripts, 108 examples).
The latter includes hard cases with no screening for exportability.

## Rule fixed before execution

Take exactly the archived baseline IDs other than the skipped program.
Use Julia 1.14.0-rc2, `-O1 --startup-file=no --threads=1 -C x86-64`, for
the untouched reference. Run each twice in a clean directory. Scripts
run as files. Documentation runs as inputs through yardstick/show_inputs.jl.
The examples' displayed errors are stdout. No rewriting of the sources.
Use one fresh export and 20,000,000 moves per program. Keep all failures
in the denominator. Count only complete, matching answers.

Compare raw stdout and stderr against **both** untouched runs. Replace
known input and working paths (including home abbreviations and the
lowerer's program.jl) by common names. Keep warnings, whitespace, generated
names, addresses and numbers. Compare the exit status (low byte for
explicit exit), normal return vs uncaught exception and uncaught type.
For uncaught exceptions, discard only Julia's final LoadError diagnostic
and traceback after program stderr, as in yardstick.py lines 533–540.
Check the type against the diagnostic or an independent include of the
same file when necessary. Exception fields and shell diagnostics after
the end are outside this measure (definition/DECISIONS.md, decision 11).
The image's expectation is a cross-check. The untouched run decides.

List intentional differences and address-dependent output separately
with reasons. Neither counts, even on lucky matches. Other unstable
references cannot earn a match either. A stop is never a match. For
partial streams compare prefixes only. Timeouts, missing exports and
missing answers are distinct from stops by the definition.

## Repeat the measurement

Use this checkout, the original corrected yardstick and the earlier baseline
table for membership. The Julia source tree and those two folders can be
specified with JULIA_SOURCE, YARD and PRIOR (the folder holding baseline/).
The rc2 binary defaults to the official installation below the home directory.
Set RC2 for another installation of that release. Use a new, empty absolute
EVAL_WORK. Run from the repository root.

```sh
nice -n 19 bazel build --jobs=3 --override_module=rattle=/opt/rattle/rattle //docs/frontier/rfc02/evaluator:evaluator_unproved
nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/corpus.ts
nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/run.ts 14
```

The draw is rederived and checked. The dispatcher uses at most the given
number of workers. An optional last argument is an ISO UTC time after which
no new program starts. With no workers active, use the same command to
continue a cleanly stopped run. Never reuse a work folder for a different run.
Only run trusted programs. There is no sandbox.

The runner calls the existing yardstick exporter with one workspace per ID.
julia.sh gives lowering and export distinct current folders and selects the
same Julia profile for both. The four version checks and the image heading
are updated in a private tool copy. The definition sources stay untouched.
JUDGE_ANYWAY lets the evaluator judge images whose wrapped output is suspect.
The importer checks the runner dependencies with the usual AnTT cache.
measure.ts uses the unproved evaluator, with a 600 second limit for each
packed program. It saves a digest of the image, both streams in Base64,
the ending, moves and the wrapper comparison before removing the image.

Run `nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/score.ts` for a snapshot in EVAL_WORK.
Append `--publish` to write the two deliverable tables. Each row includes
the input SHA-256 and the result against the wrapped image for comparison.
An empty difference field for a partial run means no prefix mismatch was
seen if it yielded streams. A missing evaluation has no stream comparison.
For a script that returns status 1 the dispatcher also uses Base.include
in a clean folder to learn the exception type. The two file executions
still supply every compared byte. The final diagnostic starts at the last
LoadError marker. All DECISIONS and LOG references in the tables are
relative to docs/frontier/rfc02/definition and docs/frontier/rfc02.

The first ranking is in commit b73fb4405. Before any fresh input ran, a
second comparison found six renamed copies and one spacing change.
The removed ranks are F010, F017, F018, F020, F027, F039 and DM043.
They copy C128, C123, C124, C125, C127, C126 and D0883 respectively.
The next eligible ranks are F040 through F045 and DM162. The forecast,
seed and other 193 entries are unchanged. Run
`nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/duplicates.ts` after corpus.ts to list any
remaining overlaps under the stricter screen.

Follow score.ts with `nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/verify.ts` (same
`--publish` option). This checks both tables against their sources and
rechecks each success with byte buffers. It reports which matches need
path normalization, and which contain long hex literals for inspection.
It writes blockers.tsv and exceptions.tsv beside the tool when published.
The first lists every failure by reason, with a subset column for the
previously unjudged programs. The second lists address-dependent or
intentional differences only. Some messages in the underlying exporter
and runner still use the label rc1. The dispatcher checks the rc2 binary
and the reader checks the generated rc2 image heading.

For a timed run, a third argument after the script name (the second
UTC timestamp after the worker count) bounds export and evaluation
by a common hand-in time. GNU timeout stops the whole subprocess group.
A case cut short this way stays pending. The last part of this measurement
uses this option. The original dispatch window ends at 22:52 UTC.
To extend an already closed dispatch window while its last workers are
finishing, set DRAIN=1 on the next invocation only. It walks the same order
and holds one slot for each unfinished program in that earlier window.
An ordinary repeat needs only one invocation, without DRAIN.

## Dispatch history for the timed count

The initial dispatcher (961e9b039) ran `bun docs/frontier/rfc02/round-1227/count-on-rc2/run.ts 13` for isolated
exports. During this stage `bun docs/frontier/rfc02/round-1227/count-on-rc2/check.ts` checked the runner imports.
A check of the full evaluator copy had also tried the unrelated TwoThreads
example, which needs an image omitted from that copy. Each evaluator run
uses `bun --smol docs/frontier/rfc02/round-1227/count-on-rc2/measure.ts ID`. Five were started separately as
slots became available. Run all commands at nice level 19.

The following dispatches continued the same work folder. The first two
dispatchers stopped assigning work while their children finished. WAIT_FOR
reserves slots for children still running. No completed export or evaluator
answer was replaced. Rebuilding the input list in a separate staging folder
for 8d19495b1 changed only unstarted inputs. The second line below used
the list of still active IDs saved as drain.ids. The last two invocations start
after the preceding queue closes and wait for its unfinished cases.

```sh
WAIT_FOR=D0100,D0642 bun docs/frontier/rfc02/round-1227/count-on-rc2/run.ts 14 2026-12-27T22:52:00Z
WAIT_FOR=$(cat "$EVAL_WORK/drain.ids") bun docs/frontier/rfc02/round-1227/count-on-rc2/run.ts 14 2026-12-27T22:52:00Z
DRAIN=1 bun docs/frontier/rfc02/round-1227/count-on-rc2/run.ts 14 2026-12-27T23:00:00Z 2026-12-27T23:04:00Z
DRAIN=1 bun docs/frontier/rfc02/round-1227/count-on-rc2/run.ts 14 2026-12-27T23:03:45Z 2026-12-27T23:05:30Z
```

In the tables, a pending program never gets an assumed verdict. Check the
reason column for whether it started or has an image. The deadline and
the shared machine affect coverage, so do not extrapolate from finished
rows. The outstanding hundred went first, followed by the fresh draw and
then the remaining original programs, ordered within each group by input
digest. The reported original count is not a random subsample.

## Second round

Use `nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/replay.ts` from the root with EVAL_WORK pointing
to the measurement. This is the main experiment. Compare
`$EVAL_WORK/frozen/results.tsv` with [replay.tsv](replay.tsv).
Each case uses the saved thunks, then a temporary lowering tool without
a do block in Main, then that tool with a different serialization order.
It saves each CodeInfo as bytes before running the lowered expression.
Julia reads the bytes in a new process before the wrapper is built.
In the first two modes the loader just reads the original format.
All six inputs have no setup prefix. Empty stderr and exit zero are
required, and stdout is compared independently with the recorded
evaluator and both unmodified runs. This only tests native replay.
It does not rescore anything, change a definition or generate an image.

See [two separate effects on names](blind/README.md),
[stream and macro probes](streams/README.md) and
[parser and binding probes](world/README.md) for the smaller controls.
The successful protocol followed two unsuccessful variants on C018.
Executing the lowered expression backed by a shallow copy or executing
a serialized copy while saving the original after the run produced
method redefinition warnings. Deep copying instead lost statements.
The experiment tests when to capture the bytes. It does not establish
how Julia implements sharing within the serialized objects.

### Repeat and continue

`nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/replay.ts --new` repeats the closure experiment
without any saved jobs. Use the source checkout and corpus prerequisites
above, with EVAL_WORK set to a scratch folder. It runs each source twice
and builds all three sets of thunks. It compares all 18 output digests
and printed names with the saved results. In this mode the model column
uses the recorded digest. Without --new it reads the original references,
wrappers and raw evaluator bytes in EVAL_WORK.

`nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/round2.ts` reads the published tables and compares
them with f9f591656. It checks membership and input digests, and requires
every original row outside the two queues and the entire fresh table to
be unchanged. Add --snapshot to rescore and audit the local jobs under
EVAL_WORK or --publish to write and verify the tables in this branch.

The second round started with the following command. Timestamps are UTC.

```sh
nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/run.ts 6 2026-12-27T23:45:00Z 2026-12-27T23:47:20Z
```

To continue an interrupted measurement with all workers stopped, use
`nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/round2.ts --resume` in the same work folder.
It completes the first queue, saves the 43 timeout workspaces under
round2-archive and rebuilds their discarded images in six slots. It
allows 86,400 seconds per evaluation by default (JUDGE_SECONDS overrides
this). The move bound and scoring rule stay fixed. This is a long run.
It writes the resulting tables to the work folder unless --publish is
also given. A partial export is saved before starting it afresh. A completed
export with no answer goes straight to the evaluator.

The second round also used three extensions. They started at
23:45:01, 23:47:30 and 23:48:20 UTC after the respective dispatch windows closed.
A worker waiting for an earlier job holds its slot. The middle extension
uses at most five slots to leave room for one independent image test.

```sh
DRAIN=1 nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/run.ts 6 2026-12-27T23:47:25Z 2026-12-27T23:48:30Z
DRAIN=1 nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/run.ts 5 2026-12-27T23:48:18Z 2026-12-27T23:48:58Z
DRAIN=1 nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/run.ts 6 2026-12-27T23:48:49Z 2026-12-27T23:49:21Z
```

### Follow a repaired do block through the image

Use `nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/image.ts` after replay.ts in the original
work folder. F012 needs both changes to the lowerer. The experiment
reads the original two reference executions and generates a new image
from the frozen statements in a separate directory. Its wrapper decodes
the bytes before passing each statement to the usual thunk call. It
reuses the runner text, which reads the expected output from the new
image, then runs measure.ts on that image. Require an ordinary return,
no warnings and exact byte agreement with both references. Reject the
change on a new warning, a stop, an altered ending or any changed byte.
The script never writes a scored job or a published table.
