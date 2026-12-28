# testkit_tests: testkit's own tests

These are the tests of [`testkit`](../README.md), the bottom of the testing stack (`Recorder` and
`Rng`). They live in a package of their own so that they can use [`expect`](../../expect/README.md),
which is built on `testkit`: as a test dependency of `testkit`, `expect` would be a build cycle
([PITFALLS](../../../../docs/PITFALLS.md)).

## What it checks

- **`Recorder`:** a recorder that records nothing finishes with 0.
- **`Rng`:** two generators with the same seed (7) give the same 100 numbers, and `below(10)` is
  always under 10.

That is all. `Recorder::fail`, and a recorder that finishes with 1, are checked through `check` in
[`check_tests`](../../check/tests/README.md) (`reports_a_failure`, `replays_kept_cases`).

## Running it

```
bazel test //crates/rattle/testkit/tests:testkit_tests_test
```

`records_nothing` fails with exit status 1 and no message. `is_reproducible` aborts at its first
failing `assert_that_panics!`, which prints the line, what was expected and the number found.

## How it is checked

- **Tests only.** The tests are `#[cfg(test)]` code; the crate has no specs of its own.
- **Mutation testing:** `bun tools/typescript/src/mutants.ts testkit` runs every test under `crates/rattle/testkit`, these
  included, against each mutant of `testkit`.
