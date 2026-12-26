# nat_fuzz: Nat's laws, fuzzed

`nat_fuzz` runs the laws of [`nat`](../README.md)'s operations, the properties of [`nat_testing`](../testing/README.md)'s `laws`,
for as long as it is given, with [`fuzz`](../../../rattle/fuzz/README.md). `bazel test` runs the same
properties on 500 cases each.

## Running it

```
bazel build //crates/math/nat/fuzz:nat_fuzz
bazel-bin/crates/math/nat/fuzz/nat_fuzz --list
bazel-bin/crates/math/nat/fuzz/nat_fuzz Divides Gcds --seconds 60 --seed 7
```

- **Keep what it finds** with `--corpus DIR`; the next run with the same directory replays it first.
- **Input:** the names of the laws to run (all 18 if none is named), and a budget for each. The
  [`fuzz` README](../../../rattle/fuzz/README.md#a-fuzz-binary) lists the options.
- **Output:** on standard error, a line for each law, and a report of each that fails.
- **Exit code:** 0 if every law held, 1 if one failed, 2 if the command line is wrong, or the corpus can't be
  read or written or has a damaged stream.

## How it is checked

- **Proved never to panic,** and memory safe.
- **What a run does** is `fuzz`'s, with its own proofs and tests. `main` is one macro call.
- **That a bug in a law is found,** shrunk, saved and replayed is tested in [`tests`](tests/README.md).
- **The laws** are tested by [`laws`](../laws/README.md), which also checks that a false law is found.
