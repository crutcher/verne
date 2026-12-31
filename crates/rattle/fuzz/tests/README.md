# fuzz_tests: fuzz's own tests

These are the tests of [`fuzz`](../README.md), which runs `check` properties for as long as they are
given. They live in a package of their own because they use [`expect`](../../expect/README.md), whose own tests
use `check`, which `fuzz` is built on ([PITFALLS](../../../../docs/PITFALLS.md)).

## What it checks

`fuzz`'s sessions, on small properties, against `fuzz::memory`, a host that collects their effects:

- **Finding:** a law that fails one time in a thousand is found, on the case that `check` finds it on.
- **The budget:** a run stops at its cases or its seconds, whichever comes first.
- **The status** (#1094): 0 when the property held and 1 when it failed; 2 when nothing ran (`--cases 0`), and
  2 with `can't read the clock` when the clock is lost at the start (a budget in seconds runs nothing) or
  later (a budget in cases runs every case), through `memory::run_losing_clock`.
- **Shrinking:** the find that is saved is the least failing case, and its file gives the regression.
- **The corpus:** a find is saved, the next run replays it first, and it passes once the property holds;
  a file that isn't a stream is reported; so is a case that the last run stopped in.
- **Guidance:** a combination of one in 10^9 is found in 200,000 cases with features, and not without, and
  a kept stream isn't kept again.
- **The real host:** `keeps_a_corpus_on_disk` runs it on the test's temporary directory: finds, `running`
  files that killed runs would have left, a damaged find, a corpus that can't be made, and one with a note and
  subdirectories beside its streams, which it doesn't read (#1095; `reads_only_the_files_it_uses` lists which
  names it reads).
- **Replaying one stream** (#2009): a find replays as it failed, with its report, the call that keeps it and
  status 1, whether from its file, its hex, or on disk through the real host; a property that holds is 0; a
  stream that isn't exactly a case is said to be; text with no stream, and a file that isn't there, are 2.
- **Pruning a corpus** (#2009): of a duplicated stream exactly the duplicate goes, a stream that two others
  cover goes, a find stays and covers, the shortest of equal reaches stays, the same corpus prunes the same
  way; a stale stream and a file that isn't a stream are reported, and removed only with `--delete`; and the
  real host removes exactly the duplicate on disk.
- **Stream files:** what `write` gives, `read` reads back (`stream_laws`), and edge cases by hand.
- **The command line:** `parse`, `read` (`--replay`'s target, from the command line or the corpus folder) and
  `decimal`, with what they refuse.

## Running it

```
bazel test //crates/rattle/fuzz/tests:fuzz_tests_test
```

The tests run on `testkit`'s runner, so a failure prints the line, what was expected and what was found.
`keeps_a_corpus_on_disk` touches files, which a runner's body can't, so it prints its own failure. The
reports of `RarelyFails` that it prints in a passing run are expected.

## How it is checked

- **Tests only.** The tests are `#[cfg(test)]` code; the crate has no specs of its own.
- **Mutation testing:** `bun tools/typescript/src/mutants.ts fuzz` runs these tests against each mutant of `fuzz`.
