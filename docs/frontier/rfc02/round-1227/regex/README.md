# Regex on the RFC 02 machine

Run from the checkout root. Set `EVAL_WORK` to a fresh scratch directory,
`RATTLE` to the Rattle checkout and `ANTT` to its installed checker.
The default locations are those of RFC 02's evaluator.

```sh
nice -n 19 bun docs/frontier/rfc02/round-1227/regex/stage.ts
(cd "$EVAL_WORK/definition" && nice -n 19 timeout 115 "$ANTT" check --no-cache -j 2 --process-memory 4GiB src)
```

The script assembles a copy of the definition. It leaves the checkout
and the supplied matcher unchanged. It reads the matcher modules in
`given/regex` and generates their Unicode tables there in scratch.
`join.patch` exposes the parser's existing loop over decoded units,
uses short blocks for table lookups and connects Runtime to PCRE.
The blocks avoid a native String operation missing in the evaluator.
All modules live beside State so the image tools can copy by module name.

[STATE.md](STATE.md) describes the representation. The raw matcher
receives explicit lengths. Zero bytes are data. It returns exclusive
ends and zero-based starts. A missing group has two all-ones words.
The name table uses fixed-width entries ordered by name. Base reads this
memory just as it reads a C output vector. The grammar and limits are
those of [the earlier matcher](given/regex/README.md). This boundary
requires valid UTF-8 and the option words produced by Julia's flag
constructor. It stops on unsupported constructs, compiler modes, extra
match options, invalid Unicode starts and search exhaustion. It does
not reproduce compilation diagnostics, machine code, custom contexts,
arbitrary C misuse or the lifetime of freed memory.

## Export

`export.patch` updates the copy of the exporter for Julia rc2. It recognizes
Regex objects, their compiled handles and the thread-local PCRE workspace.
Only the pointer in the Regex and the pointers in that one workspace array
are rebuilt. The library in a PCRE ccall is resolved by symbol. Other live
addresses remain unexportable. No matcher result enters the code object.

The executable `rc2.ts` keeps the yardstick on the requested Julia profile
and caps each Julia call. Set `JULIA2` to override its local rc2 path.
The following exports one program exercising both creation paths.

```sh
mkdir -p "$EVAL_WORK/suite/project/src"
nice -n 19 docs/frontier/rfc02/round-1227/regex/rc2.ts -C x86-64 "$EVAL_WORK/definition/tools/export.jl" --batch \
    docs/frontier/rfc02/round-1227/regex/Smoke.jl "$EVAL_WORK/suite/project/src"
```

## Reproduce the comparisons

Use the installed AnTT and set `EVAL_BIN` to the existing RFC 02
`evaluator_unproved` executable. The evaluator interprets the standalone
print of the definition. Its answer is experimental evidence. Only
`antt check` checks proofs. Run each line from the checkout root.
Use the same scratch folder throughout.

```sh
export JULIA="$PWD/docs/frontier/rfc02/round-1227/regex/rc2.ts" DEFINITION="$EVAL_WORK/definition"
export PATIENCE=20000000 MOVES=20000000 NPROC=1 MEMO=1
nice -n 19 bun docs/frontier/rfc02/round-1227/regex/corpus.ts inputs /opt/verne-yardstick/images/all442
id=D0106
nice -n 19 timeout 290 python3 -B docs/frontier/rfc02/yardstick/yardstick.py export "$EVAL_WORK/docs" "$id"
nice -n 19 timeout 293 bun docs/frontier/rfc02/round-1227/regex/run.ts docs "$id" >"$EVAL_WORK/$id.log" 2>&1
echo "$?" >"$EVAL_WORK/$id.exit"
nice -n 19 bun docs/frontier/rfc02/round-1227/regex/corpus.ts replay "$id"
```

Repeat the export, evaluation, status and replay commands for each ID
printed by `inputs`. Export D0106
first. Its runner also supplies the template for the suite.
`PATIENCE` limits the exporter's interpreter. `MOVES` is the runner's
allowance. To stop after a shorter prefix set `BUDGET` on `run.ts`.
`LIMIT` caps evaluation time in seconds (default 255).
`MEMO=1` adds eight pure functions to the evaluator's memo table.
The functions, argument keys and marked code are in `run.ts`.
The comparison uses the report from the actual runner, including its
check of the ending and both streams. It also requires identical streams
from a separate rc2 process running the original example through
`yardstick/show_inputs.jl`. An unfinished execution with matching output
so far stays unfinished.

Export Smoke as above. The following generates 500 distinct inputs
(seed 924). Each call uses either a literal or a string constructor.
Every entry point starts with its own image state.

```sh
nice -n 19 bun docs/frontier/rfc02/round-1227/regex/random.ts
nice -n 19 docs/frontier/rfc02/round-1227/regex/rc2.ts -C x86-64 "$DEFINITION/tools/export.jl" --batch \
    "$EVAL_WORK/suite/Random.jl" "$EVAL_WORK/suite/project/src"
nice -n 19 timeout 293 bun docs/frontier/rfc02/round-1227/regex/run.ts suite Smoke
nice -n 19 timeout 293 bun docs/frontier/rfc02/round-1227/regex/run.ts suite Random 1
nice -n 19 bun docs/frontier/rfc02/round-1227/regex/corpus.ts replay Smoke Random1
nice -n 19 bun docs/frontier/rfc02/round-1227/regex/corpus.ts table
```

Repeat the Random run and replay for entries 2 through 10 before the
final table. Each call emits a tag for a miss, a match or a
`StringIndexError`. Matches include every capture's start, size and
bytes. The index error includes the index. `table` checks the framing
and refuses results from an earlier definition. It writes `results.tsv`
and `suite.tsv` in scratch. The scratch images and packs are disposable.

## Fresh proof checks

Run `nice -n 19 bun docs/frontier/rfc02/round-1227/regex/checks.ts setup` once after staging. Use
`nice -n 19 bun docs/frontier/rfc02/round-1227/regex/checks.ts PROJECT` for each of `definition`,
`small` and `arrays`. These use `check --no-cache` with a 114 second
limit and one worker by default. The optional environment variables
`JOBS` and `MEMORY` set the checker limits. The group roots import all
listed modules. `small` combines choosing, index, names, numbers, tasks,
stackless/basis, jump's interface, the redefine benchmark spec,
redefine, the four boot-load sources, the evaluator claim, Metered and
the handwritten same-state modules. `arrays` combines unknown-inputs,
plain-gpu and second-method's Observe. Each individual project also
has its own mount. Use the mount name in checks.ts, such as `unknown`.
Use `generate` then `generated` for the additional same-state proofs.

## Calls outside the subset

For the two examples starting with big numbers (D0368 and D0451),
use the same export command with `UNTIL_UNWRITTEN=1` in a fresh folder.
The new exporter recognizes the PCRE, GMP and MPFR library operands
of a foreign call. As in `c_pointer`, the symbol identifies the C routine.
The loader object is not needed for that call. This makes it possible
to report the actual unsupported operation. Seven named PCRE rows now
have an entry in the staged table. A prefix image supplies just enough
code to reach the first missing row. It is useful only if the definition
itself stops there. Run the two images with the ordinary runner.

```sh
P="$EVAL_WORK/partial"
mkdir -p "$P/in"
cp "$EVAL_WORK"/docs/in/{D0368,D0451}.in "$P/in/"
id=D0368
UNTIL_UNWRITTEN=1 nice -n 19 timeout 290 python3 -B docs/frontier/rfc02/yardstick/yardstick.py export "$P" "$id"
cp "$P"/project/src/{"${id}Image","Run$id"}.antt "$EVAL_WORK/docs/project/src/"
nice -n 19 timeout 293 bun docs/frontier/rfc02/round-1227/regex/run.ts docs "$id" >"$EVAL_WORK/$id.log" 2>&1
echo "$?" >"$EVAL_WORK/$id.exit"
nice -n 19 bun docs/frontier/rfc02/round-1227/regex/corpus.ts replay "$id"
```

Use `Outside.jl` in the Smoke export command for the two refusal tests.
Run `nice -n 19 timeout 293 bun docs/frontier/rfc02/round-1227/regex/run.ts suite Outside 1` and
repeat with entry 2. Check the named reason and the absence of output.

The five projects `part0` through `part4` partition the 216 imports of
`arrays` in source order. Each is a separate fresh check. The roots
contain only imports, so the counts of admitted declarations in those
roots are zero. Check the dependency elaboration counts and exit codes.
Use `cat "$EVAL_WORK"/checks/part?/src/All.antt | cmp - "$EVAL_WORK"/checks/arrays/src/All.antt`
to verify coverage.

## Which C global stopped D0227

A separate copy can print the symbol in the unsupported case of
`Memory.peek`. This changes only the diagnostic. Keep its results separate
from the measured definition. Compare the stop location by move number.

```sh
W=$EVAL_WORK
mkdir -p "$W/trace/docs/project/src" "$W/trace/definition"
cp -R "$W"/definition/{src,antt-project.json} "$W/trace/definition"
cp "$W"/docs/project/src/{RunD0227,D0227Image}.antt "$W/trace/docs/project/src"
sed -i 's/Judge, bool, can/Judge, no_row, bool, can/;s/not_yet "the bytes of something in C"/no_row (name_of f)/' "$W/trace/definition/src/Memory.antt"
EVAL_WORK="$W/trace" MEMO= nice -n 19 timeout 215 bun docs/frontier/rfc02/round-1227/regex/run.ts docs D0227
```

## Additional dependent proofs

The fast-path proofs pin two historical images by their SHA-256 sums.
Recreate these fixtures using the revision named in
`fast-paths/README.md` and the Julia release required by that exporter.
Only the fixtures use rc1. The project mount points at the new definition.
Set `W=$EVAL_WORK`, `F=docs/frontier/rfc02` and `D=$F/definition` first.

```sh
mkdir -p "$W/checks/pin"
git archive 273dba3b1 "$D/tools" "$D/src" "$D/prelude" | tar x --strip-components=3 -C "$W/checks/pin"
for n in methods digits; do
    (cd "$F/fast-paths" && nice -n 19 timeout 258 "$HOME/.local/opt/julia-1.14.0-rc1/bin/julia" \
      -O1 --startup-file=no --threads=1 -C x86-64 "$W/checks/pin/definition/tools/export.jl" \
      --batch "$n.jl" "$W/checks")
done
sed -E -i 's#(-- the method detours, |^-- detours\(\) @ Main\.Export ).*/(definition/tools/export\.jl:[0-9]+)$#\1\2#' "$W"/checks/{Methods,Digits}Image.antt
pin=$PWD/$F/fast-paths/image.sha256
(cd "$W/checks" && sha256sum -c "$pin") && nice -n 19 bun docs/frontier/rfc02/round-1227/regex/checks.ts fast-mount
nice -n 19 bun docs/frontier/rfc02/round-1227/regex/checks.ts arith
JOBS=2 nice -n 19 bun docs/frontier/rfc02/round-1227/regex/checks.ts strings
```

The `generate` command adapts the copy of the same-state generator
in scratch. It registers the result type parameter, gives character
codes their primitive case, regenerates support predicates and selects
the proper bind operator. The generated statements mention even the
private names of the matcher. Their local mount exposes those names
by adding `pub` while preserving the types and bodies. The ordinary
handwritten check needs no visibility changes. The generated check
requires `Whole` in the final list of modules.

For the separate saved-state examples, setup joins the programs in
the order of `needs/run.ts`. Use the new exporter and rc2 for both.
`freeze` follows `needs/archive.ts` to print the states the proofs compare.

```sh
rc=$PWD/docs/frontier/rfc02/round-1227/regex/rc2.ts
printf 'abc\n%.0s' {1..128} >"$W/checks/input.txt"
for n in seven listen; do
    (cd "$W/checks" && nice -n 19 "$rc" -C x86-64 \
      "$W/definition/tools/export.jl" --batch "$n.jl" "$W/checks/needs/src" < input.txt)
done
nice -n 19 bun docs/frontier/rfc02/round-1227/regex/checks.ts needs
nice -n 19 timeout 270 bun docs/frontier/rfc02/round-1227/regex/checks.ts freeze
nice -n 19 bun docs/frontier/rfc02/round-1227/regex/checks.ts saved
```

## Reading the results

The time in `seconds` is evaluation time, excluding export, printing and
packing. A dash means a value is unavailable. Byte counts for the two
streams come from the answer and the fresh rc2 run in that order.
The table distinguishes a named stop, a prefix ending at the runner's
move budget (`too long`) and an evaluator timeout (`no answer`).
The evaluator emits no answer on a timeout. Only the Julia byte counts
are available. The command above records the error in `$EVAL_WORK/ID.log`.
Keep a separate scratch folder to reproduce a different budget. A new
attempt in the same folder moves the previous answer aside.

To repeat an individual run set `BUDGET` and `LIMIT` from its
`budget` and `limit_s` columns. For `memo` equal to 1 set `MEMO=1`.
For zero unset it. The earliest request metadata was transcribed from
the runner and invocation. The script now records these fields itself.
The definition checksum is the first twelve digits from the evaluator's
`definition.ts`. It covers the AnTT sources. The first 50 full images
and the search suite used the exporter patch at 3f09245e8. The final
patch narrows the loader rule to C targets and includes the two math
libraries. It was used for the GMP prefixes and the Outside tests.

A precompiled object must have a pointer consistent with its text and
options when exported. The image cannot recover a past pattern after
a direct field mutation. A search expects Base's thread workspace to be
initialized. An empty slot would send Base to its separate JIT stack
and context constructors. Those rows are still missing. A literal is
checked at first use. The parser can report the unsupported constructs
it recognizes. No general agreement theorem with PCRE2 is implied.

For a queue, `$EVAL_WORK/caps.json` can lower the budgets of individual
entries. Its keys are program IDs and its values are positive integers.
The table shows the resulting allowance. There is no need for this file
when repeating the runs one at a time from that table. The outer command
lasts up to 293 seconds including packing. Its exit code 124 distinguishes
that limit from the evaluator's own timer.

The fast string group can be expensive. A time limit means the group
was not checked to completion. The extra generated proof in melt-proof
also needs the absent `one-evaluator` projects (its check.ts, lines 22–27).
No Rattle builds are part of these checks.

For the long examples I lowered some ceilings as the wall times became
clear. The final groups had 20 programs at 20 million moves, eight
at one million, eight at 500,000 and sixteen at 250,000. For D0410,
D0186, D0447 and D0448 the first run had no extra memo entries and timed
out at 255 seconds. D0653, D0655, D0656 and D0225 timed out with those entries
enabled too. The last two retries had shorter time limits near hand-in.
The table reports the last attempt. The two GMP programs
had prefix images. D0041 and D0043 finished exporting their images but
the wrapper had timed out, so they used the standard zero-argument
runner with the image name substituted.

For the same-state proof the handwritten sources were checked before
generation. The generated project was staged as `retry2` during
development. The commands above reproduce it under `generated`. The
generator source in a fresh setup was compared with the copy used in
that check. The following compares the checker's proof mount with the
one used for the programs. All differences disappear after removing
visibility annotations.

```sh
for f in "$W"/definition/src/*.antt; do
    other="$W/checks/visible/src/${f##*/}"
    cmp <(sed -E 's/\bpub //g' "$f") <(sed -E 's/\bpub //g' "$other") || exit 1
done
```

## Twenty million moves

Use the same environment and scratch folder as the 52 comparisons above.
The input is their checked standalone terms, per-program requests, lowered
wrappers, exported images, runners and rc2 captures. Keep the scratch folder
at its original location because the wrappers refer to it. On this machine
the evaluator is in the neighbouring plan-images worktree.

```sh
export RATTLE="/opt/rattle"
export EVAL_BIN="$PWD/../plan-images/bazel-bin/docs/frontier/rfc02/evaluator/evaluator_unproved"
nice -n 19 bun docs/frontier/rfc02/round-1227/regex/repeat.ts > "$EVAL_WORK/repeat.tsv"
```

This creates a separate run directory. It launches eight evaluators at a
time, then gathers Julia profiles and times the recorded searches. It
prints the table to stdout and the totals to stderr. The run has no
overall time limit unless UNTIL is set to a UTC timestamp. The original
deadline run used 2026-12-27T23:48:50Z. A repeat can take much longer.
Each evaluator gets 90-second turns, retaining its state between turns.
Only the numeral in the call to play changes. The packer checks there is
a single occurrence. The report reader checks the original 20 million
runner, the ending, both streams and the saved independent rc2 streams.
A move count is present only when the evaluator returned a report.
Round 1 rows are copied from results.tsv. For round 2, active_s excludes
waiting between turns and includes waiting for CPU during a turn.

To repeat parts on the original scratch files, use these commands.
The first skips completed reports. The second skips completed traces.
The last only reads results. Send its stdout to a fresh file.

```sh
nice -n 19 bun docs/frontier/rfc02/round-1227/regex/full.ts run > "$EVAL_WORK/round2/log"
nice -n 19 bun docs/frontier/rfc02/round-1227/regex/profiles.ts
nice -n 19 bun docs/frontier/rfc02/round-1227/regex/subjects.ts
nice -n 19 bun docs/frontier/rfc02/round-1227/regex/round2.ts
```

The fields from image_toy_steps through name_test_steps describe a separate
run on the exporter's toy interpreter. The first two show the count in
the exported image and the actual replay count. The remaining fields
count calls and inclusive statements of make_typealias, inclusive
statements of alignment and show_method_candidates, statements with
regex.jl or Base.PCRE on the stack and calls to pcre2_match_8.
biggest_of_three compares just the three named Julia routines. patterns
counts each of the real, complex and rational alignment patterns
(rc2 base/show.jl lines 3213–3231) and the path separator. name_test_steps
counts the two predicates discussed in PROPOSALS.md. prior_prefix_moves
records a matched prefix at the earlier, smaller budget only. The original
image counts for the 12 completed first-round cases allow calibration
against every completed run. The script prints the range of ratios of
definition moves to image steps on those with a right verdict. Intervals
for recursive calls with the same name count once. Costs for different
names may overlap. The driver checks the top-level count, both rc2
streams, normal return and the number of recorded inputs. No toy step
is entered as a definition move. Programs can share warmed Julia literals
within a batch. The two following labels run one wrapper twice and save
the two traces separately. Compare the compile and jit_compile rows.

```sh
nice -n 19 timeout 112 docs/frontier/rfc02/round-1227/regex/rc2.ts -C x86-64 docs/frontier/rfc02/round-1227/regex/stacks.jl D0489.cold D0489.warm
```

The replay of the searches runs the evaluator on AnTT calls to compile
and search. It parses twice per query as the handler does for match-data
creation and search. Set SINGLE_PARSE=1 to time one parse. It checks that every query is accepted and every successful
result has a full vector, including missing groups. It checks for an
empty vector on no match. This isolates cost. It does not check span
contents, initial literal setup, or time reading and writing the Julia heap.
It runs three
times and takes the execution field in the evaluator's T record.

The proof is in a separate project to keep the fingerprint of the
original definition unchanged. Check both with the warm cache, then
without it. The flag never clears the cache.

```sh
nice -n 19 bun docs/frontier/rfc02/round-1227/regex/proof.ts
nice -n 19 bun docs/frontier/rfc02/round-1227/regex/proof.ts --no-cache
```
