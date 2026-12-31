# nat_fuzz_tests: a planted bug, followed through the fuzzer

This package tests [`fuzz`](../../../../rattle/fuzz/README.md) on [`nat`](../../README.md)'s laws, as
[`nat_fuzz`](../README.md) runs them. `fuzz`'s own tests can't: they may not depend on `nat`, a crate of a later
group.

## What it checks

One bug, planted in a copy of `laws`' `Distributes` (an addition that loses the carry between limbs):

- `fuzz` finds it, and shrinks it to `a = 1` and two words whose sum is just `2^64`;
- it saves that stream, and the next run replays it and fails before any new case;
- `--replay` of the saved stream reproduces it: it fails with status 1, reported as a find is (#2009);
- `check_kept_pure` fails on it as long as the bug is there, and passes once it is mended.

## Running it

```
bazel test //crates/math/nat/fuzz/tests:nat_fuzz_tests_test
```

The tests run on `testkit`'s runner, so a passing run prints nothing, and a failure prints the line, what
was expected and what was found.

## How it is checked

- **Tests only.** The crate has no specs of its own.
- **The check of the check:** with the bug mended, the same test sees the law hold.
