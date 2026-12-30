# rattle: generic Rattle tooling

The crates any Rattle project could use: the testing stack and its matchers, test files and corpora,
the shared lemmas, and how values show themselves in failures. The group's rule (#770): no Julia or
Verne specifics, and no dependency on a later group (math, util, verne). `tools/typescript/src/group_check.ts`
checks both; the breaks still listed in `tools/typescript/src/group_check_exceptions.txt` name the layer of
#778 that removes each.

| Crate | What it gives |
|---|---|
| [prove](prove) | Unwrapping that the caller proves: `prove_ok` (on a `Result` or an `Option`) and `prove_err`, safe, whose `requires` makes every call site show the variant, in any environment. |
| [testkit](testkit) | What a proved test needs: the test runner (`Env::check`, a body that can't print or panic, its checks in a `Log`), a linear failure recorder (`Recorder`) and a seeded generator (`Rng`). It re-exports `show`'s `Text` and `report`. |
| [check](check) | Property-based testing: a test case is a stream of choices that generators draw from, and failures shrink by shrinking the stream. Generators are values (`Gen`, with `words`, `edgy`, `pick`, `one_of`, `vec_of` and tuples), and promise what they give. |
| [fuzz](fuzz) | `check` properties run for as long as they are given: a binary names its properties with `fuzz_targets!`, and takes a budget, a seed and a directory that keeps what it finds. A property can guide it by reporting features. |
| [expect](expect) | Matchers for tests, googletest-style: `verify_that_pure!` and `expect_that_pure!` (for a runner's body), `verify_that_why!` (for `check` properties), `expect_that_io!` and `assert_that_panics!` (older tests), over comparisons, combinators, containers, text, `Option`/`Result`, tuples and fields. Each matcher's result is proved to be its spec, and a failure says what was expected and found. |
| [testfiles](testfiles) | Reading files in tests: `rattle_files` (`bazel/files.bzl`) embeds files as a crate of byte constants (Rattle has no `include_bytes!`), and `testfiles` splits them into lines, words and blocks, as spans proved to lie in the text, and finds files by path. `rattle_files` itself is in `bazel/files.bzl`. |
| [corpus](corpus) | One runner for conformance corpora: pairs of a source and what it should give, checked by a `Checker`, with known differences that must still differ, and a summary. |
| [facts](facts) | General AnTT facts that crates share: lists, ℕ (powers, gcd, division, ratios) and bits (counting ones, logic), and binary64 floats (`Floats`: what `odd` builds, a pattern's fields); comparison traits from one total order (`Order`); strictly increasing maps (`Mono`). Imported as `Rattle.facts.specs.Lemmas.*`. |
| [show](show) | How values read in diagnostics: `Text` (a message built in pieces), `report` (to standard error), and `Show`, which any crate implements for its own types. Its base 2–62 digit alphabet is GMP's (`mpz_get_str`). And the byte helpers every crate needs (`bytes`, #1769): `same`, and the ASCII classes `is_digit`, `is_letter`, `is_word`. |
| [bench](bench) | Benchmarks, criterion-style: times a `Suite` of functions, reports each one's median with an interval around it and the run's own noise, and says which differences from a saved report are real. The statistics are proved, with no clock in them. |
