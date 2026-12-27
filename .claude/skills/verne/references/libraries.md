# Where to look before you write anything

Read this before writing a helper, a lemma, a test harness or a probe: most needs already have a
library or a tool. Start with `bun tools/typescript/src/where.ts NAME` for any name you know.

| Need | Look in |
|---|---|
| Where a name is defined, its contract, specs, goal names and the proofs answering them; a spec's users; a refusal code's row and sites; a builtin's row and handlers | `bun tools/typescript/src/where.ts NAME` (`--kind`, `--crate`): before any grep for a definition |
| A lemma about ℕ, bits, lists, ratios or binary64 | `bun tools/typescript/src/lemmas.ts WORDS` (or `--name`), then `crates/rattle/facts` |
| Whether a helper's name is taken in its crate | `bun tools/typescript/src/lemmas.ts --symbols CRATE WORD` (src, specs, lemmas, proofs: `.rt` items and private names too) |
| Widths, IEEE rounding of integers | `crates/math/nat/lemmas` (`Widths`, `Ieee`) |
| Numbers of any size | `crates/math/nat`, `crates/math/bigint` (READMEs list each contract) |
| New code that threads state through a recursion or loop, a spec that stops with an error, reads a context or appends output; a loop or fold in a monad | `crates/rattle/facts`' Haskell-style stack (`State`, `Lens`, `Reader`, `Writer`, `Control`, `Zoo`): plan the classes before writing the Rattle functions, define the spec as them and cite their laws ([strategies/reach-for-the-class-hierarchy.md](../../../../strategies/reach-for-the-class-hierarchy.md)) |
| Showing a value in a failure | `crates/rattle/show` (`Show`, `Text`) |
| Property tests | `crates/rattle/check` (`Gen`: `words`, `edgy`, `pick`, `one_of`, `vec_of`, tuples; `check_kept`) |
| A proved unwrap (no panic, the caller shows the variant) | `crates/rattle/prove`: `x.prove_ok()` on a `Result` or `Option`, `x.prove_err()` |
| Matchers | `crates/rattle/expect` (`verify_that_pure!`, `expect_that_pure!`, `verify_that_why!`, `note!`, `eq`, `some`, `elements_are!`; each check's suffix names its environment: `_pure`, `_why`, `_io`, `_panics`; `prove_that!`/`prove_true!` are proved at build, in any environment) |
| Generated `Nat`s | `crates/math/nat/testing` (`nats()`, `shifts()`) |
| Generated Julia programs (M4, M5) | `crates/verne/lower/testing` (`program`, `statement`, `expr`) |
| How long a function takes, or whether a change made it faster | `crates/rattle/bench` (`Suite`, `repeat`, `main_of`); `crates/math/nat/bench` is an example |
| Files in a test | `bazel/files.bzl`'s `rattle_files`, and `crates/rattle/testfiles` (`lines`, `words`, `blocks`, `find`) |
| A corpus checked against Julia | `crates/rattle/corpus` (`run`, a `Checker`, known differences) |
| Every library | `crates/README.md` and its groups' READMEs; every tool, `tools/README.md` |
| Julia's behaviour, for a probe | `tools/shell/julia_probe.sh` (the reference Julia, from anywhere) |
| What Julia lowers a program to, or its lowering error | `tools/shell/lower_probe.sh FILE...` or `-e CODE` (JuliaLowering, by the scope oracle's path) |
| A type gained a constructor, and answers by branch broke | `bun tools/typescript/src/split_default.ts` |
| What a new crate needs (README sections, tests, limits, checks) | `docs/CRATES.md`, checked by `tools/typescript/src/crate_docs.ts`, `crate_tests.ts`, `limits.ts` and `copies.ts` |

A utility that existed but wasn't found is a defect: file it with the `findability` label.
