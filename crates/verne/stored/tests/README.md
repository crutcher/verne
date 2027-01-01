# stored_tests: stored's tests

These are the tests of [`stored`](../README.md), the process that Base's source leaves as bytes. They live in a package of their own
(#3266) so that they are proved on `stored`'s contracts alone ([docs/CRATES.md](../../../../docs/CRATES.md), "Tests").

## What it checks

- **The readers,** on bytes written by hand: a number in one byte and in nine, a text, a truth value, and bytes that end too soon.
- **The process,** beside the one that running Base's source leaves: as many method entries, bodies and events. That the two are equal
  is a theorem of `stored`, so this test is for the compiled program.

## Running it

```
bazel test //crates/verne/stored/tests:stored_tests_test
```

A failure prints the test's name and the `expect` log: each failed check's value and what was expected.

## How it is checked

- **Tests only.** The tests are `#[cfg(test)]` code, proved on `stored`'s contracts; the package has no specs of its own but its limits
  (`specs/Allows.antt`).
