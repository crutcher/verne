# fuzz: check's properties, run for as long as they are given

`fuzz` runs [`check`](../check) properties until a budget of time or cases is spent, where a test runs a few
hundred cases. A fuzz binary names its properties with `fuzz_targets!`, and each is a target of its
own. [`nat_fuzz`](../../math/nat/fuzz) is the first: the laws of `Nat`.

**Use it when** a property already holds in `bazel test`, and is worth minutes or hours more: rare
carries, long inputs, combinations that a few hundred cases don't reach.

**Not for** the check that runs on every change: that is `check` in a `rattle_test`, with a fixed seed.
Nor for comparing with a reference implementation, which is a differential test.

## A fuzz binary

The properties are public unit structs in a library, a testing subcrate such as `nat_testing` (docs/CRATES.md), so
that a test and a fuzz binary share them:

```rust
use fuzz::fuzz_targets;
use nat_testing::laws::{AddsBack, Distributes};

#[never_panics]
#[unconfined]
fn main() -> u8 {
    fuzz_targets!(AddsBack, Distributes)
}
```

```
bazel build //crates/math/nat/fuzz:nat_fuzz
bazel-bin/crates/math/nat/fuzz/nat_fuzz AddsBack --seconds 60 --seed 7
```

| Argument | What it does |
|---|---|
| `TARGET...` | The properties to run, by their structs' names. With none, every one, in turn. |
| `--seconds N`, `--cases N` | Each target's budget: it stops at whichever comes first. With neither, 10 seconds. |
| `--seed N` | Where the cases are drawn from, 1 if it isn't given. |
| `--from N` | The first case's number, 0 if it isn't given. `--seed S --from K --cases 1` runs one case again. Leave out `--corpus` then: with kept streams, the case may be made from one of them instead. |
| `--corpus DIR` | Keeps each target's corpus in `DIR/TARGET/`, which is made if it isn't there. |
| `--list` | Names the targets, and runs none. |
| `--replay FILE` | Runs the stream in `FILE` once through one target, reports it, and runs nothing else ([Replaying one stream](#replaying-one-stream)). |
| `--replay-stream HEX` | The same, for a stream given as its choices in hex, `0x0,0x1f`. |
| `--prune` | With `--corpus`, prunes each target's corpus, and runs no case ([Pruning a corpus](#pruning-a-corpus)). |
| `--delete` | With `--prune`, removes the files that don't decode to a case too. |

It reports to standard error. The exit status is 0 if every target held, 1 if one failed, and 2 if the
command line is wrong, a corpus can't be read or written, or a `find-*` or `new-*` file in it holds no
stream (the rest of that corpus still runs). A target also ends with 2 (#1094):

- **if the clock can't be read,** at the start or later, with the line `TARGET: can't read the clock`. A
  budget in seconds then ends at once, as if the time were up, and one in cases still runs every case; the
  last line gives the time as unknown.
- **if it ran nothing:** no new case and no stream of its corpus, as `--cases 0` with no corpus, or an empty
  one, gives. Its last line says `nothing ran`. A target that the command line doesn't name isn't run, and
  has no status of its own.

## The corpus

With `--corpus DIR`, a target keeps streams of choices in `DIR/TARGET/`, a text file each, and replays
all of them before any new case, whatever the budget:

| File | What it holds |
|---|---|
| `find-HASH` | A stream that failed, with the report as comments above it. |
| `new-HASH` | A stream that reached something new. |
| `running` | The case under way. It is removed at the end, so one that is there means that the last run was killed, or ran out of stack or memory. The next run reports it, and moves it to `stopped-HASH`. If it gives a command line, use that without `--corpus`. |
| `stopped-HASH` | How to run a case that a run stopped in. It isn't replayed, since it would stop the next run too. |

If a kept stream fails, the target ends after the corpus, and no new case runs. A find that passes again
stays, as a regression. Any other entry is left alone, and not even read, so notes, files that can't be
read and subdirectories can lie beside the streams (#1095). A stream file
is `//` comments and then `&[0x0, 0x1f]`, which is also what `check_kept` takes. `HASH` is that of
what the file holds, so the same stream, or the same stopped case, is kept once.

The last line of a run says how many streams of the corpus it replayed, also when there were none, so
that a mistyped `DIR` shows.

## Replaying one stream

`--replay FILE` runs one kept stream through its target once, as the corpus replays it, and reports it
as a find is reported: its choices, the `check_kept_pure` call that keeps it if it fails, and what the
property says of the case. `--replay-stream HEX` does the same for a stream given on the command line,
its choices as a stream file's list holds them (`0x0,0x1f`). A case made from a kept stream can't be
rerun by `--seed` and `--from`; this reruns it, or any stream saved from a run.

```
bazel-bin/crates/math/nat/fuzz/nat_fuzz --replay corpus/AddsBack/find-3f2a9c01d4e8b765
bazel-bin/crates/math/nat/fuzz/nat_fuzz AddsBack --replay-stream 0x0,0x1,0x1
```

- **The target** is the one named, or with none named, the one whose corpus folder holds the file
  (`DIR/TARGET/…`). Naming two, or giving both kinds of stream, is an error.
- **The exit status** is the verdict: 0 if the property holds, 1 if it fails, and 2 if the file can't be
  read or holds no stream. Nothing is saved, and the corpus isn't read.
- **A stream that isn't exactly a case** is said to be: when the property draws more choices than the
  stream holds (the rest are 0), fewer, or one above its bound (cut to it). That is what a kept stream
  does once its generators change.

## Pruning a corpus

`--corpus DIR --prune` replays each target's `find-*` and `new-*` streams, as a run does, and removes the
`new-*` streams that the others make needless: one is removed if every feature it reaches is reached by
another stream that stays. The longer streams are looked at first, so of streams that reach the same
features the shortest stays (and of equal ones, the first by name). A find is never removed as needless:
only, with `--delete`, when it no longer decodes to a case.

```
bazel-bin/crates/math/nat/fuzz/nat_fuzz --corpus corpus --prune
bazel-bin/crates/math/nat/fuzz/nat_fuzz AddsBack --corpus corpus --prune --delete
```

- **A file that doesn't decode to a case** is reported, and removed only with `--delete`: one that holds
  no stream, or whose stream isn't exactly a case any more (see `--replay`), as old streams become once
  their generators change. It counts for no feature.
- **A stream that fails** is reported and stays; `--replay` shows it.
- **Deterministic:** the same corpus prunes to the same files. `running`, `stopped-*` and other files aren't
  touched.
- **The exit status:** 1 if a stream fails, else 2 if a file that holds no stream is left, the corpus
  can't be read, or a file can't be removed, else 0.

## A find

A failing case is shrunk with `check`'s shrinker, and saved. Shrinking isn't in the budget, so a line says
when it begins. A run that is stopped before it ends saves no find, but leaves the case in `running` if
there is a corpus. The report is `check`'s own (`check::shrunk_report`), so a find reads as a failing
`check` does: the shrunk choices, the stream to keep as a regression test, and what the property says of
the shrunk case:

```
property AddsBack fails (seed 7, case 31): shrinking its 58 choices
property AddsBack fails (seed 7, case 31)
  shrunk choices: 0 0 0 1 1 1 0
  to keep it, in its test's runner body: check_kept_pure(b"AddsBack", &AddsBack, &[&[0x0, 0x0, 0x0, 0x1, 0x1, 0x1, 0x0]], log);
  a = 0, b = 1
```

## Guidance

Random cases rarely line up several unlikely things. A property can say how far a case got, with
`Choices::feature`, and the run then keeps what gets further:

```rust
for token in tokenize(&source) {
    c.feature(b"kind", code(token.kind) as u64);
}
c.feature(b"depth", tree.depth());
```

- **What is new** is a pair of label and value that no case of the run or of its corpus reached. A
  target's last line says how many it saw in all (`, 103 features seen`), so a property that reports one
  label (the lexer's token kinds, #1716) shows how many of its values a run reached. The stream
  of a case that passes and reaches one is kept, as `new-HASH` if there is a corpus.
- **What is kept is built on.** Once there are kept streams, half the cases are made from them: one is cut
  short and goes on at random, has a choice changed, loses or repeats a block, or gets another's end.
- **A property that reports nothing** runs on fresh cases only, unless its corpus has finds that pass now:
  cases are made from those too.

Report values that come in tens or hundreds (a kind, a depth, a length's number of bits), not a number
that is new each time, or everything is kept. There is no coverage instrumentation: the property chooses
what counts.

## Modules

| Module | What it holds |
|---|---|
| the crate root | `fuzz_targets!`, a binary's whole `main`. |
| `options` | The command line: `parse`, `Options`, and `Budget`, whose `is_spent` is proved to be `specs.spent`; `read` gives also the `Mode`, to run or to replay one stream from a `Source`. |
| `mutate` | New streams from kept ones, in one of five ways. |
| `stream` | The text of a kept stream: `write`, `read` and its file `name`. |
| `session` | One target's run, with no I/O: `next` gives a case, `run` runs it, and what to do about it comes back as `Effect`s. `replay` is `--replay`'s, one stream and its report, and `prune` is `--prune`'s. |
| `host` | The I/O: it reads the arguments, the clock and the corpus, and performs the effects. |
| `memory` | A second host, for tests: a corpus as a list, a clock of a millisecond a case (`run_losing_clock`: one that fails from a given reading on), and all that was said and saved given back, with the exit status. |

## Semantics

- **A run is a `check` run, only longer.** Case K of seed S is `check`'s case K of seed S, so a test
  with that seed and more than K cases draws it too. A case made from a kept stream is the exception, and
  its report says so.
- **A failure ends its target,** since a longer run would mostly find the same bug again. The other
  targets still run.
- **The budget is checked between cases.** Every case ends, since a property is total, but a long one isn't
  cut short, and shrinking a find isn't counted.

## How it is checked

- **Proofs:** nothing in it panics, and it is total but for the two hosts. That includes running a case,
  since `check`'s properties are total. The build proves that `options` and `session` do no I/O, and that
  `Budget::is_spent` says exactly when a budget is spent. That a session stops then is tested, not proved.
- **By inspection:** `host`, which reads the arguments, the clock and the corpus, runs the session's loop,
  performs its effects, and keeps `running` itself ([ADR 0002, case 0004](../../../adr/0002-prove-to-a-proxy-at-the-boundary/0004-fuzz-binary.md)).
- **Tests:** `crates/rattle/fuzz/tests`, in a package of its own because it uses `expect`: sessions run
  against the host in `memory`, and one test runs the real host on a directory.
  [`nat_fuzz_tests`](../../math/nat/fuzz/tests) keeps a copy of a law of `Nat` with a bug in it, a standing
  fixture, and follows the bug through finding, shrinking, saving and replaying.

## Pitfalls

- **What the proofs leave can still end the whole run:** a stack overflow, or no memory. (A property can't
  panic, since `check` is `#![never_panics]`.) The fuzzer can't catch one, shrink it, or go on. With
  `--corpus`, `running` names the case.
- **One run at a time per target and corpus:** two would share `running`. Give each its own directory,
  and copy the `find-*` and `new-*` files together afterwards.
- **A stream means something else once its generators change.** An old corpus still runs, but may no
  longer reach what it was kept for. A regression that must stay goes in a test, by its values.
- **`bazel run` changes the working directory.** Build the binary, and run it from `bazel-bin`.
