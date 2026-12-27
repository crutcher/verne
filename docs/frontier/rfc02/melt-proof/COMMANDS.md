# All the commands, for whoever works on this

[README.md](README.md) says what this is and has the short way to repeat it.
[DESIGN.md](DESIGN.md) states the theorems. The specialiser emits a
program and a certificate. The [checker](checker/README.md) checks every
block against Core. AnTT proves the rule once. A graph can stop at any
block. Its certificate proves the moves it reports. It gives no guarantee
of progress or of how much faster a graph will run.

## Check the library

Use Bun, the pinned AnTT and a Rattle checkout. Set `RATTLE` to the checkout,
`ANTT` to the checker and `EVAL_WORK` to a scratch directory. Run these
commands from this folder. The second command ignores the cache.

```sh
nice -n 19 bun check.ts
nice -n 19 bun check.ts check -j 2 --process-memory 8GiB --no-cache src
```

Nothing in [src](src) has a hole or an axiom.

## Check a method with Rattle

Use the shared `step` term and the entry states from
[the specialisation experiment](../melt/README.md). Set `TERM_DIR` to the
folder containing `step` and `STARTS` to the entry file. If the definition
project is already initialised, `JOBS=1 nice -n 19 bun ../melt/prepare.ts`
prints the path of a new entry file. Leave `TOP` and `OWN` unset for
unknown callers. Use absolute paths for the environment variables.

Build from the repository root with
`nice -n 19 bazel build //docs/frontier/rfc02/melt-proof/checker/bench`.
Then from this folder use the same specialiser as the AnTT experiment.

```sh
bench=../../../../bazel-bin/docs/frontier/rfc02/melt-proof/checker/bench/bench
nice -n 19 bun checker/input.ts gcds > "$EVAL_WORK/gcds.wire"
nice -n 19 "$bench" < "$EVAL_WORK/gcds.wire"
```

The answer is 1 for acceptance, 0 for rejection. A read error exits with
status 2. The driver measures one method, including the time to read the
shared instruction, value and tree tables. The generator prints byte
counts on standard error. The certificate adds tickets, plans and all
rows first needed by them, including any change in the table counts.
The byte counts include decimal digits, spaces and newlines.

## Check moves and pauses in one pass

```sh
export WATCHED="$(nice -n 19 bun watch.ts)"
TERM_DIR="$WATCHED" nice -n 19 bun checker/input.ts gcds > "$EVAL_WORK/gcds.wire"
nice -n 19 "$bench" < "$EVAL_WORK/gcds.wire"
OWN=/absolute/path/own/src nice -n 19 bun julia.ts
```

[watch.ts](watch.ts) writes the program of [Watch](src/Watch.antt), which
takes a step only if the state before it shows nothing to the host. The
checker and the emitter are the same as above. [julia.ts](julia.ts) checks
[the theorem for `move ours`](fast/Julia.antt), and that the program in
these files is the one that the theorem means. `OWN` is described below.

## Compare with a proof per method

```sh
COUNT_SHORTCUTS=1 COLD=1 nice -n 19 bun real.ts '*'
COUNT_SHORTCUTS=1 COLD=1 NATURAL=1 nice -n 19 bun real.ts '*'
BLOCK_LIMIT=11 NATURAL=1 nice -n 19 bun real.ts gcds
SYMBOL_SLOT=2 NATURAL=1 nice -n 19 bun real.ts two_boxes
```

* `COUNT_SHORTCUTS=1` counts just the shortcut proofs owed in emitted
  certificates. A plus is an answer and a minus is a refusal. Closed
  computations and facts supplied by a runtime scan are outside the count.
* `COLD=1` passes `--no-cache` to the timed graph check. The time includes
  its imports. Generation and the initial library check are outside it.
* `MEASURE=1` reports the starting one-minute load and peak resident
  memory on standard error. This uses GNU `/usr/bin/time`.
* `NATURAL=1` uses [Natural](src/Natural.antt) in place of each direct
  shortcut proof. For example, `N.give.1 e _ refl s` uses computation to
  check the symbolic answer. The lemma then gives the Core equation for
  arbitrary registers `s`. Projection `.2` handles a refusal. The default
  still uses `refl` directly. Both modes replay the full reduction.
* `BLOCK_LIMIT=11` specialises blocks 0 through 10. Further jump targets
  have explicit `leave` bodies. The certificate proves the resulting
  prefix. This keeps the example with append within the memory limit.
* `SYMBOL_SLOT=2` lets jumps pass the first text list tag of a nonempty
  symbol in the third slot of the top frame as a register. The entry stays
  fixed and the jump passes the original literal. This makes a text equality
  in `two_boxes` depend on an open tree. Core compares the characters and
  ignores this tag.

Each graph check has an 8 GiB process limit. `MELT_MEMORY` sets another. With `OWN` set,
even `raise_word` needs more than 8 GiB: it passed with 24 GiB. For the additional theorem about
`move ours`, set `OWN` as described in [real.ts](real.ts). The symbolic
tests may return no decision. They do not promise that every possible
specialisation will succeed.

With `VERDICT=1`, `real.ts` writes data and a call to `verdict`. It checks
the library and stops after emitting the methods. It reports UTF-8 bytes
for the extra declarations, including any new tree definitions. This
excludes the fixed imports and the expression that asks for the answer.
See the [runner](checker/runner/README.md) to profile this version.

## Join two methods

Use the step and entry states from [the experiment](../melt/README.md).
Set `TERM_DIR` to the directory with the shared `step` and `code`.

```sh
export STARTS="$(JOBS=1 nice -n 19 bun ../melt/prepare.ts)"
nice -n 19 bun real.ts --join '*' raise_word
```

The generated files stay in `$EVAL_WORK/melt-proof-real`. The proof in
`speed/src/Joined.antt` applies [together](src/Library.antt) to the two
certificates. Both methods use the same step and quiet input. The second
method starts at the length of the first. No dispatcher is added.

## Retain heap writes

```sh
nice -n 19 bun real.ts two_boxes
TOP=1 nice -n 19 bun emit.ts two_boxes > "$EVAL_WORK/Boxes.antt"
```

The first command checks a graph with unknown callers, input, heap and
allocation count. To also check the theorem for Julia's `move ours`, set
`OWN` to the generated module directory. For a fresh run of `prepare.ts`
this is `$(dirname "$STARTS")/../src`. The second command prints a graph
for a known empty caller stack and lists each block's instructions on stderr.

Run `nice -n 19 bun real.ts two_boxes per_round pairs` for all three examples.

The emitter keeps at most two rows for each new heap. It recognises child
references with a known root and a register for the allocation number.
At each jump it must prove the next block's lookups. The most recent follows
from [Store](src/Store.antt). [Writes](src/Writes.antt) preserves an older
one when an increment proves the slots distinct. If it lacks evidence it
can still scan the heap or leave. This changes neither the graph language
nor the checker.

Evidence as data (`VERDICT=1` and [input.ts](checker/input.ts)) has no form
for these proofs yet. There a graph carries no rows and leaves earlier.

## Certificate size

The printer gives equal register trees one name, even if jumps built
them separately. It inlines small expressions with just one parent.
It leaves the roots used in proofs and blocks as names. AnTT still checks
the generated program and every jump. The printer is outside the proof.

## The loop of the second pass

With `OWN` set, and `SINK` naming the folder of the second pass
([melt-sink](../melt-sink)):

```sh
FAST=1 nice -n 19 bun real.ts s
```

This makes the graph of `s` with blocks at the loop's head only
(`PATHS=1`) and called by nobody (`TOP=1`). [fast.ts](fast.ts) prints the
graph of melt-sink as a program of [Fast](src/Fast.antt).
[Loop](fast/Loop.antt) proves that the two agree on their registers, and
[Drive](fast/Drive.antt) that a driver with this loop gives the
definition's states, counts and pauses.

## Reading the proofs

[Equal](src/Equal.antt) gets structural decisions for codes, values and
trees from their fields. Its `entrance` is the older entry guard, which
[Enter](src/Enter.antt) replaces in the theorem. It copies candidate values from the
input, then checks the whole tree. For a matching input every write agrees
with the original registers, including writes to an alias.

[Store](src/Store.antt) proves lookup after a write. Even on a malformed
map, a replacement can only hide a searchable row if the lookup key
matches the inserted key.

[Rules](src/Rules.antt) checks one piece of evidence at a time.
`(evidence tickets).proves fs g w` derives a fact from `w` and compares it
with `g`. It accepts references to assumptions or checked tickets, identity,
transport through an alias, lookup after a write and a symbolic shortcut.
The soundness theorem needs `Ready tickets`. [Checker](src/Checker.antt)
establishes this by checking the tickets in order. It consumes a trace
for each move, checks all debts from the run and compares the result
against the destination with the jump arguments substituted. The last
two examples cover both the plain and the paired countdown.
