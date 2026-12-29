# testfiles_tests: testfiles' own tests

These are the tests of [`testfiles`](../README.md): splitting text into lines, words and blocks, and
reading files that `rattle_files` embedded. They are written with [`expect`](../../expect/README.md)'s
`assert_that_panics!`, and read fixtures from [`data/`](data/BUILD.bazel), a `rattle_files` crate,
`testfiles_fixtures`, which needs a package of its own.

## What it checks

- **Splitters,** on literal texts, to the exact span: `lines` (an empty line, a last line with no
  `\n`, an empty text), `words` (spaces, tabs, `\r` and `\n` between words; only spaces), and
  `blocks` (blank lines before, between and after; one line with no `\n`).
- **Embedded files:** `nested/odd.name-1.bin`, whose bytes are a quote, a backslash, a newline, 0 and
  `0xff`, reads back exactly; `empty.txt` is empty; `FILES` has all three; `find` finds a file by its
  path, and gives `None` for a missing one. The name `NESTED_ODD_NAME_1_BIN` checks how a path becomes
  a constant's name.
- **A corpus read by blocks:** `cases.txt` is two blocks, the first of two lines.

## Running it

```
bazel test //crates/rattle/testfiles/tests:testfiles_tests_test
```

Each test aborts at its first failing `assert_that_panics!`, which prints the line, what was expected, and
the spans or bytes found.

## How it is checked

- **Tests only.** The tests are `#[cfg(test)]` code; the crate has no specs of its own.
- **Mutation testing:** `bun tools/typescript/src/mutants.ts testfiles` runs every test under `crates/rattle/testfiles`, these
  included, against each mutant of `testfiles`.
