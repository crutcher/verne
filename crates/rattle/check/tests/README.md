# check_tests: check's own tests

These are the tests of [`check`](../README.md), the property-based tester. They check that shrinking
reaches the least failing case, through each generator and combinator, and that a failure is
reported. They live in a package of their own because they use [`expect`](../../expect/README.md),
whose own tests use `check`: test dependencies are built with the library, so the two would be a
build cycle ([PITFALLS](../../../../docs/PITFALLS.md)).

## What it checks

`check`'s runner and generators, on small properties built to fail at a known least case:

- **Shrinking a word:** a property that fails from 1000 on shrinks to the stream `[1000]`.
- **Shrinking bytes:** one that fails on a `0xff` byte shrinks to one byte, `0xff`.
- **Past a random draw:** with 20 seeds, `edgy_u64` shrinks from a word drawn at random to its edge
  value, though that changes what each later choice means.
- **Combinators:** a `vec_of` list shrinks to its one least failing item; `edgy` finds its top edge
  and its least power of two; `pick`, `one_of` and a pair shrink to their least failing value.
- **Continuing:** `Choices::continuing` gives the choices given, then what its seed draws.
- **Features:** each pair of label and value is a feature of its own, and reporting one draws nothing.
- **Passing:** a property that holds is never falsified.
- **Reporting:** `check` records a failure, and `check_kept` replays kept cases and records just the
  one that fails.

## Running it

```
bazel test //crates/rattle/check/tests:check_tests_test
```

The shrinking tests use `assert_that_panics!`, so a failure prints the line, what was expected, and the
stream that shrinking reached. `reports_a_failure` and `replays_kept_cases` mean their property to
fail: the report they print in a passing run is expected, and each test fails only when the failure
it expects (exactly one, for kept cases) isn't recorded.

## How it is checked

- **Tests only.** The tests are `#[cfg(test)]` code; the crate has no specs of its own.
- **Mutation testing:** `bun tools/typescript/src/mutants.ts check` runs every test under `crates/rattle/check`, these
  included, against each mutant of `check`.
