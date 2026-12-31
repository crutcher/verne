# Did my change to the definition break or repair anything?

`count.ts` answers that in minutes. It takes Julia programs, runs each on a definition of Julia (`../definition`, or a changed copy), and says for
each whether it ends and writes as in Julia 1.14.0-rc1. Then it compares with an earlier answer, and names what changed.

The definition is written for a proof checker, AnTT, and the checker can run it: for the 76,771 moves of C001 a proof of the run takes 3.9 s and
0.9 GB, and `antt nf`, which also prints the answer, 32 s and 2.5 GB. The evaluator in this folder loads the same checked definition as data, and needs 1.9 s for them. **It is unproved.** It has given the checker's own answer, to the
last byte and move, for all 1,163 programs of the yardstick that have one, on the definition of 2026-12-26 before its 17 repairs. What it says is a good reason to look. A claim still needs the checker.

## What it needs

- [Bun](https://bun.sh), and Linux.
- Rattle's checkout beside the main checkout of this repository, and its AnTT. They are found as `../definition/check.sh` finds them.
  `RATTLE` and `ANTT` say otherwise.
- The evaluator, built once: `bazel build //docs/frontier/rfc02/evaluator:evaluator_unproved`. `EVAL_BIN` names another.
- For `programs` only: Julia 1.14.0-rc1 (in `~/.local/opt/julia-1.14.0-rc1`, or where `JULIA` says) and Python 3.

## The commands

The current definition needs [method evidence](../definition/README.md#checking-a-method-choice)
in each image and a runner that checks it. Re-export old scripts with
`programs` and `--keep`. With this definition `images` reports a runner
that predates the guard as `not wrapped`. To repeat a historical run,
pass its own definition and images together.

From the root of the repository. `Y` is a folder with images and the checker's answers, such as the yardstick's `corrected/`. **These files aren't in the checkout,** so on a fresh one only the `programs` commands below work. They run your program in Julia too, so give them only what you trust.

```sh
E=docs/frontier/rfc02/evaluator
bun $E/count.ts --help

# The first time: is all well here? The definition that the stored answers were made with, against these answers. Nothing may differ.
bun $E/count.ts images $Y/images --definition $Y/definition --against $Y/said

# Before a change, and after it. The definition is the one beside this folder if nothing is said.
bun $E/count.ts images $Y/images --out /tmp/before
bun $E/count.ts images $Y/images --against /tmp/before

# A few programs only, while the change is in the making
bun $E/count.ts images $Y/images --only 'C00.,D0385' --against /tmp/before

# Julia programs that have no image yet: functions t001(), t002(), ... in a file, whole scripts, or a folder of scripts
bun $E/count.ts programs docs/frontier/rfc02/definition/tools/programs/many_rows.jl
bun $E/count.ts programs my-scripts/ --keep
```

An image is a program with the part of `Base` that it reaches, as data on the shapes of `State.antt`. If a change alters these shapes, or
the exporter, the old images no longer fit: AnTT refuses them, and the count says so for each. Export them anew then, with `programs`.
`images DIR` takes any folder with `XImage.antt` and `RunX.antt`, so also the `project/src` of `compare.py` or `yardstick.py`.
A program is run from a copy of the definition, so go on editing while it counts.
Each answer is written to `rows.jsonl` in `--out DIR` as soon as it is known. If a count was stopped, the same command with `--resume` goes on: it keeps
the answers of the same definition and the same images, those without an answer included.

`--against` takes a `table.tsv` (the yardstick's, or one of an earlier count), a folder with the checker's answers (`ID.json`), or the folder of
an earlier count. A table has only the verdicts and the moves. The other two have every byte and the whole ending, and all of it is compared.

**Programs are found there by name, not by number.** `C001`, `C002`, … are given in the order of collection, so they shift when a test is added to this
repository: of the 233 conformance programs of the yardstick only 13 have the same number in today's checkout. The names come from the `names.json` in
the folder of images or beside it, and from the table, or from the `names.json` beside the answers. The count lists the programs that have another
number there, and those that aren't there. If one side has no names, it compares by number and says so.

`--replace DIR` takes a second folder of images, whose programs replace those of the same number in the first. If a number has another name there, or no
image in the first folder, nothing is run. To compare the archived images with the earlier table, use

```sh
bun $E/count.ts images $Y/images --replace $Y/../corrected-x86-64/images --against docs/frontier/rfc02/yardstick/table-repaired.tsv
```

On 2026-12-27 the image check alone gave 716 matches. Of these, 707 also pass the [direct comparison](../yardstick/LOG.md#checking-the-original-scripts).

## Direct runs

For whole scripts, `programs` runs the original twice. For `images`,
put the two records in `rc1/ID.json` beside `images/` or `project/`,
or give `--rc1 DIR`. An explicit directory replaces automatic lookup.
Otherwise `--replace` also gives priority to that collection's direct
records, even if only the reference was refreshed. Keep IDs aligned
with the image collection. The driver checks names where available.

Each direct file is a JSON array of two records from `yardstick.py rc1`.
The process status and both byte streams must agree. For an uncaught
exception the image checks the exception and the direct run must exit
with status one. The comparison skips Julia's own LoadError diagnostic
and stack trace. It retains warnings and output from hooks. For a stop
both stream prefixes must fit the same run. A missing reference, a
timeout or lossy old stderr cannot establish agreement. A stop or a
failed image check still carries its reason in that case.

A successful image check alone is useful for regression testing, including
files of individual functions that have no standalone script reference.
The image result is in the first field of the report in `answers/ID.json`.
The count does not certify file contents, stream interleaving, or any
other effect invisible to the two streams and the ending.

## What comes back

For example, with `ltb` changed to `leb` in the line `test slt_int` of `Bits.antt`, the 181 programs `C...` against the count before (shortened):

```
definition 557180053c6e, /tmp/broken/src
181 programs, 4 at once (the caller's CPU quota)
181 programs in 40 s: 142 stops, 29 right, 10 differs, 1 skipped
against /tmp/before, which ran definition 61476e538b5a: 35 the same, 12 better, 128 worse, 6 with another number of moves, ...
worse, 128:
  C162 run/struct_constructors: right -> stops (gave_up: "this image has no method for the call, and rc1 may have one"), 403496 -> 1575 moves
  ...
```

The first line says which definition it ran: the start of the sha256 of its modules, one after another by name, without the examples, as in the yardstick's log,
and the commit if it is in a checkout. Each count copies the definition and prints it anew, so an old copy is never used.

- `table.tsv`: a line for each program: id, name, verdict, moves, reason. The columns are those of `../yardstick/table.tsv`.
- `answers/ID.json`: `out` is the whole answer as the checker prints it, `stdout` and `stderr` are what the program wrote. `yardstick.py table` can read them as `said/`.
- `changes.tsv` with `--against`, and `summary.txt`, which has what was on the screen.

| Verdict | |
|---|---|
| `right` | It ends as in rc1, and writes the same bytes to both streams |
| `stops` | The definition stops, and says what it doesn't cover. What was written till then is right |
| `too long` | Not over after 1,000,000 moves |
| `differs` | It ends or writes otherwise: a mistake of the definition, or something that is so on purpose (`../definition/DECISIONS.md`) |
| `no answer` | The evaluator gave none: over `--limit`, or AnTT refuses the image. It says nothing about Julia |
| `not wrapped` | `programs` only: the exporter made no image, and says why |
| `chance` | The direct runs disagree |
| `not compared` | The image agrees but there are no usable independent runs |
| `skipped` | Known to have no answer. Only `run/many_methods` (`C105` in the saved yardstick), where the checker gave up after 41 minutes with 34 GB. `--only C105` runs it all the same. It's known by its name, so without a `names.json` it isn't skipped |

*Better* and *worse* go by this order: `right`, `stops`, `too long`, `differs`, `no answer`. Stopping honestly is better than a wrong answer.
So a program that was wrong at its end and now stops at its start counts as better, and that's what the 12 above are. Look at the moves too.

The older yardstick tables group deliberate differences as `on purpose`. The driver treats them as unchanged when it gets an answer.

The exit status is 0 if all is well, 1 if something is worse or has no answer, and 2 if nothing could be run, such as when the definition doesn't check.
**Only what a program uses is checked,** not the proofs. For these there is `../definition/check.sh`.

## How long it takes

Measured on a machine with 32 virtual cores that others used too:

| What | How many at once | Time |
|---|---|---|
| All 1,163 images, a definition that AnTT hasn't seen | 12 | 7 min 30 s |
| The same on the definition of 2026-12-27 | 20 | 7 min 30 s |
| The same after a change of one row, or once more | 12 | 6 min |
| The same once more, with a quota of 4 cores and 14 GB | 4 | 16 min |
| The 181 images `C...` after a change of one row | 4 | 40 s |
| The same with a quota of 2 cores and 6 GB | 2 | 2 min |
| Nine images (`--only C00.`) | 9 | 11 s |
| `many_rows.jl`, 284 functions | 8 | 84 s, of which 33 s are the export |
| Four functions and four scripts, with a quota of 2 cores and 6 GB | 2 | 36 s, of which 32 s are the export |

`--only` picks from what was exported, so `programs` exports all of its files in any case.

**Memory:** one batch takes up to 0.6 GB. Most of it is for `antt print`: 0.52 GB at most for eight images, over all 147 batches, and AnTT stops at 2 GB. The evaluator needs some 0.14 GB.
The count with 4 at once never had more than 2.5 GB, and the one with an export and 2 at once 1.2 GB. So 2 GB for each leaves room.

If nothing is said, it runs 12 programs at once, or fewer: one for each core of the caller's CPU quota at most, and one for each 2 GB that the caller may still take.
It reads both from its own control group and all above it, so it fits in a systemd scope or a container as it is, and it says what decided.
`--cores 6` runs six, and `--cores 4-15` uses these cores. The limit of memory holds in any case, but one program always runs. All runs at the lowest priority. Between counts it keeps AnTT's checked files in `~/.cache/verne-evaluator/antt` (6.3 GB after ten counts of four definitions; delete it as you like),
and the results in `~/.cache/verne-evaluator/counts/` if there is no `--out`. `EVAL_WORK` names another folder than `~/.cache/verne-evaluator`.

## How it works

| File | |
|---|---|
| `count.ts` | Collects the programs, deals them out, and compares |
| `prove.ts`, `theorem/Claim.antt` | A theorem for each program: see below. `Claim.antt` has the judge, the host and what is claimed |
| `programs.ts` | Lets `compare.py` and `yardstick.py` make the images |
| `batch.ts` | Eight programs, one after another: print, pack, evaluate, judge |
| `core.ts` | Lets AnTT check and print a batch, so that the definition is printed once for all of them |
| `pack.ts` | From the printed core terms to the numbers that the evaluator reads |
| `answer.ts` | From the evaluator's answer, or the checker's, to a verdict |
| `find.ts` | Where AnTT, Julia and the evaluator are |
| `limits.ts` | The CPUs and the memory that the caller may use |
| `definition.ts` | Copies a definition, and says which one it is |
| `src/` | The evaluator, in Rattle |
| `run.ts`, `prepare.ts`, `evaluate.ts`, `nf.ts`, `check.ts`, `profile.ts`, `stats.ts`, `tests/` | For work on the evaluator itself, see below |

## A theorem about a run

`prove.ts` turns a program into a theorem that `antt check` proves. The evaluator only guesses what to state, and a wrong guess is refused.

```sh
bun $E/prove.ts programs my-script.jl --out /tmp/mine                                     # one of your own
bun $E/prove.ts images $Y/images --only 'C00.' --out /tmp/c00                             # --answers DIR: stored guesses
```

`--out` gets `theorems/ThmID.antt` and `table.tsv`. A theorem of C001 reads, in the words of `Driven.antt` and `theorem/Claim.antt`:

```
pub ran : shows (drive ours host 76771 ([], first))
    ≡ (ended (fell (bytes "ErrorException")), bytes "Shape\nRound\nCount\nnothing\n2\n2\n3\n", bytes "")
```

From the program's first state, after 76,771 moves with this host, the run has ended with an uncaught `ErrorException`, and it has written these
bytes to streams 1 and 2. **It does not say** that Julia does the same. The image was made from rc1 by an exporter that nobody has proved.
It is one run, with fixed inputs. The judge of types stops where the image lacks a method. Of the end it says what a host sees, not the exception's
fields; nor how the two streams interleave. It trusts AnTT, with its native numbers and strings.

**Cost,** for all 705 programs that matched their images on that definition (40.6 million moves): all are theorems, 86 minutes of CPU, 18 minutes on 16 cores. The median
takes 3.3 s and 0.5 GB, the largest (D0441, 598 thousand moves) 99 s and 16 GB. A check is not cut in pieces, so memory grows with the moves.

# Working on the evaluator itself

The binary has no Julia definitions compiled into it. The pack contains the program and the numbers it needs to
evaluate it. A separate JSON dictionary lets the driver put names back. Give it trusted standalone prints of closed data computations.

`run.ts` runs a few programs one at a time, and has the switches. It needs a folder with a project, such as the one that `count.ts --keep` leaves.

```sh
bun $E/count.ts images $Y/images --only C006,D0559 --keep --out /tmp/c006
export EVAL_SAMPLE=/tmp/c006/work EVAL_WORK=/tmp/run     # another EVAL_SAMPLE or definition: all in it is made anew
bun $E/run.ts C006                      # --nf: compares with `antt nf` too. --plain: without the hints. --off=NAME: without one
```

If the folder has a `sample.tsv` (id, name, verdict, moves, reason), `--sample` runs all of it and compares, `--ten` runs ten
chosen programs against `antt nf --whole`, and `stats.ts` sums up. Everything stays under `EVAL_WORK`: prints in `core/`, packs in `marked/`.

Each invocation of the binary runs on one CPU (`EVAL_CPU`, default 0) with
a 20-minute timeout. `--pack-only` stops after preparing the inputs.
`--pack` forces repacking. A sample run replaces its own `rows.jsonl`
and saves the complete constructor trees as `ID.wire`. An unexpected row
fails the run. Add `--resume` to a suite command after an interruption to
skip the completed prefix. Keep the same inputs, binary and flags. Set
`EVAL_LABEL` to keep different runs apart. `stats.ts` checks both sets of
rows and compares the trees, excluding timing. Pass `fast-sample` to see
only that summary, or give two or more `LABEL-sample` directory names.

**Read** `src/parts.rt:1–60`, `src/main.rt:248–253,381–418`. Slow plain runs
pause at the first collection after 900 seconds. The driver writes the live
heap, globals, stack and registers to a temporary file and starts a fresh
worker on the same CPU. Set `--part=1` with `--plain` to exercise this path
on C006. The driver sums evaluation time including saves, sums load time
including restores and takes the largest worker RSS. The JSON gives the
number of parts and the time spent saving. A stopped driver must restart
the current program.

**Read** `answer.ts` from `Said` on, `nf.ts:7–32`. Subtract the returned remainder
from the actual budget. Compare bytes with the image, then check the sample
verdict, reason and moves. For four manual labels the driver also
reports the observation before relabeling. Use `--nf` on a single ID or
`--ten` on the ten chosen programs. These compare all five fields against
`antt nf --whole`, including every byte. Short and qualified constructor
names can agree. The driver caches the checker's output within this snapshot.

**Delayed fields.** A constructor's fields are worked out at once, except the last field of the constructors in
`lazyLast` (`pack.ts`), today just `julia.Choice.way`. A question about types answers with a chain of ways, of which the caller
mostly wants the first. Worked out in full, the chain takes exponential time: `operators-6` and `iterators-15` filled the heap,
where the checker needed seconds. If a new definition returns such a chain, its constructor belongs in that list.

The other delay is internal to the evaluator. AnTT generates a `D.below` table for structural recursion on a data
type `D`. Computing every hypothesis can expand a shared tree exponentially even for a function that follows only
one edge. Opcode 12 saves each numeric field of that table as its term and lexical environment. Projection forces
the selected field and shares its value, like an argument. In pure total terms the projection equation picks that
same field with that same substitution. No Julia statement runs in the evaluator itself. Its effects are data
in the resulting state. Ordinary records and final results stay strict. Rebuild the evaluator before using new packs.
The `sparse` stress test checks both a shared tree and distinct branches against `antt nf`.

## Inspect and test

```sh
W=$EVAL_WORK; B=bazel-bin/$E/evaluator_unproved
bun "$E/run.ts" C006 --off=julia.Lists.nth
bun "$E/check.ts" "$W/marked/C006" "$B"
bun "$E/profile.ts" "$W/marked/C006" "$B" --plain
bun "$E/run.ts" D0559 --pack-only
bun "$E/profile.ts" "$W/marked/D0559" "$B"
bun "$E/tests/check.ts"              # small terms that are hard on such a machine, against `antt nf`
```

**Read** `check.ts:1–22`, `profile.ts:1–34`, `src/profile.rt:1–66`.
Each switch can be omitted independently. The switch test checks all
together, each alone and each omitted against plain evaluation.
The profile counts code visits by originating definition. It separately
counts loop iterations between each saturated global lambda entry and return.
These inclusive counts include forcing arguments and can overlap, even within
one definition. A recursive total can exceed 100%. Profile runs are separate
from benchmarks.

## Pack and evaluate other closed terms

For a standalone print, use a fully qualified root name.

```sh
bun "$E/pack.ts" "$W/stress/deep.core" stress.Stress.deep "$W/deep.pack"
"$B" "$W/deep.pack" --plain
```

**Read** `pack.ts:215–353,439–566`, `src/main.rt:46–91,195–246,357–418`.
The input consists of little-endian 32-bit words. The first seven are
format 706263, root, global count, constructor count, and the three
constructor numbers for comparison. The tables of global expression
references and constructor descriptor offsets follow. Code addresses
are absolute word positions. The top two bits of an expression reference
select code, small natural, global or local, in that order. Local zero
denotes the latest binder. Constructor descriptors give a tag across a
mutual group, field count and, for records, field IDs.

A branch supplies its body and a vector of bindings. A binding gives a field
in its low byte. The upper bits are zero for a field or one plus the number
of arguments before the recursive result for an induction hypothesis.
All ones omits an unused binding. A flag identifies tables returning only
lambdas. In that case the recursive function can hold the table, lexical
environment and subterm directly. Applying it constructs the branch bindings.
This avoids retaining a chain of forced closures.

The result is a preorder traversal. `N` introduces decimal digits.
`C` introduces a constructor number, space and arity. The last line
starts with `T`, then load nanoseconds, evaluation nanoseconds, collections
and words copied. Load includes reading the pack and setting up the machine.
Evaluation includes building the image and the entire strict result.
Writing and interpreting the traversal happen afterwards.

## Why the switches should preserve results

**Read** `pack.ts:231–247,509–534`, `src/cache.rt:26–157` and
`src/heap.rt:106–154`. **Guess** for equivalence. The direct lookup follows
the three equations of `nth` in `../definition/src/Lists.antt`. `pack.ts` compares their
printed text, and packs a changed `nth` like everything else, without the lookup. The other
seven hints memoize saturated pure applications. They force the arguments
for the key, which can do extra work. Each key uses the packed body
position and **all** arguments. I compares identity or an immediate value.
T compares the exact preorder encoding of a small constructor tree.
Unsupported trees bypass the cache. Hash equality alone never gives a hit.
A change of heap addresses preserves identity comparisons because the collector
moves the stored references too. Changing an input or evicting an entry leads
to ordinary evaluation.

| Name | Rule in argument order |
|---|---|
| `julia.Lists.nth` | Skip the erased type. At zero return the head in some. Otherwise drop one cell and decrement. At the end return none. |
| `julia.Choice.choose` | I I T |
| `julia.Written.written_ty` | I I T |
| `julia.Types.super_of` | I T |
| `julia.Lists.upto` | I I I |
| `julia.Globals.resolve` | I I I T |
| `julia.Types.same_ty` | T T |
| `julia.Rivals.guarded_choice` | I I I I I T |

**Read** `src/numbers.rt:7–113`, `src/heap.rt:142–155`. Limits include
finite vectors, an explicit heap growth ceiling and a bound on powers.
The reader covers the observed printer dialect. It erases type syntax,
motives and scalar proofs and has no general proof classifier. Neither the
reader nor the binary validates arbitrary input. Crash or exhaustion is
possible. The output format expects first-order data. Running out of
resources is a tool failure and gives no Julia verdict.
