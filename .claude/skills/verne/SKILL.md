---
name: verne
description: Supplements the rattle and antt skills for work in this repository (Verne, Julia's core in Rattle). Use with them for any .rt, .antt, proof, test or tooling work here - where the shared libraries and tools are, the patterns that work, and the corrections that cost a build cycle.
---

# Working in Verne

Read the `rattle` and `antt` skills first; this adds what is particular to this repository. Then
[AGENTS.md](../../../AGENTS.md) for the rules, and [docs/PITFALLS.md](../../../docs/PITFALLS.md) for
every mistake that has cost a cycle here. This page has the ones that cost most.

## Corrections to the general skills

- **Enum variants are bare in clauses:** `types.Below`, even when the enum is inside a module (its
  type is then `compare-Side`, but the variant is still `types.Below`).
- **`from` and `mod` lines go in a file's header**, above every declaration. In `proofs/Lib.antt` the
  header is the `ThisTarget` import, then `mod proofs ⦃this_target : ThisTarget⦄ where`, then the
  rest. Never append an import at the end of a file.
- **Implicit arguments are given by name:** `mul-div-mul_right {m = c} n k pos`.
- **A variable named after an imported constructor is a pattern** (`pos`, `zero`, `true`): call it
  `nz`, `none`.
- **Out-of-range casts and shifts are goals, not wraps**: `w as i64`, `1u64 << k` for `k ≥ 64`,
  `u128` sums. In tests, `checked_add`; for a minimum, `-MAX - 1`.
- **Another crate can't import a crate's `proofs/`.** Shared lemmas go in `lemmas/` (exported as
  `Rattle.CRATE.specs.Lemmas.*`, listed in `specs/Lemmas.antt`, with `pub mod Lemmas` in the header
  of `specs/Lib.antt`).
- **`×` is flat** (spill 030, 29 build cycles): `(a, b, c)` is one triple, projected `.0 .1 .2`,
  never nested pairs. A record of facts is the same.
- **Look a library name up before importing it** (spill 003): `bun tools/typescript/src/lemmas.ts --name NAME`.
  `native.Nat` mixes `mul_assoc` with `mul-pos`; constructors are `Some`/`None` in code and
  `some`/`none` in specs; `◌×◌` and `tt` are built in, so importing them is an error.
- **Generated names** (spill 027): a struct `Token` in module `token` is `token-Token` in
  `Rattle.CRATE.types`; a function `f` of module `m` is `m-f` in goal names (`m-f-returns-goal`), and
  its loop invariants are `m-f` in `proofs/Invariants.antt`; a spec helper that isn't `pub` can't be
  named from `crate.needs`. A wrong name in `record { zzz = ⊤; }` lists the real ones.

## Before you write anything

| Need | Look in |
|---|---|
| Where a name is defined, its contract, specs, goal names and the proofs answering them; a spec's users; a refusal code's row and sites; a builtin's row and handlers | `bun tools/typescript/src/where.ts NAME` (`--kind`, `--crate`): before any grep for a definition |
| A lemma about ℕ, bits, lists, ratios or binary64 | `bun tools/typescript/src/lemmas.ts WORDS` (or `--name`), then `crates/rattle/facts` |
| Whether a helper's name is taken in its crate | `bun tools/typescript/src/lemmas.ts --symbols CRATE WORD` (src, specs, lemmas, proofs: `.rt` items and private names too) |
| Widths, IEEE rounding of integers | `crates/math/nat/lemmas` (`Widths`, `Ieee`) |
| Numbers of any size | `crates/math/nat`, `crates/math/bigint` (READMEs list each contract) |
| New code that threads state through a recursion or loop, a spec that stops with an error, reads a context or appends output; a loop or fold in a monad | `crates/rattle/facts`' Haskell-style stack (`State`, `Lens`, `Reader`, `Writer`, `Control`, `Zoo`): plan the classes before writing the Rattle functions, define the spec as them and cite their laws ([strategies/reach-for-the-class-hierarchy.md](../../../strategies/reach-for-the-class-hierarchy.md)) |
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

## The loop, as it is done here

1. Spec in `specs/`, then code and contract. `tools/shell/quiet.sh bazel run //crates/GROUP/NAME:NAME.dev`
   (add `-- --only PREFIX`) after each edit: `quiet.sh` prints only errors, open goals, failures and
   `did NOT complete`, then a line with the full log's path (#2818). Run `bazel build`, `bazel test`,
   difftest and presubmit through it too.
2. When the output asks for imports ("add `from M use x`") or says a name is declared "further down",
   run `bun tools/typescript/src/fix_dev.ts //crates/GROUP/NAME:NAME` (`--only PREFIX` too): it adds the
   imports, moves each definition above its first use, and reruns until neither is left.
3. To learn a record's fields or a loop's name, give `record { zzz = ⊤; }`: the error lists them.
4. `tools/shell/quiet.sh bazel build //crates/GROUP/NAME` is the verdict: it shows any `did NOT complete`.
5. **A file left out of the build passes silently:** a new `proofs/NAME.antt` needs its `pub mod NAME`
   in `proofs/Lib.antt`. **Never** `git checkout FILE` to undo an experiment: it throws away
   uncommitted work (a hook, `tools/shell/guard_restore.sh`, refuses it over uncommitted changes).
   **A false claim about a law or lemma in pure AnTT can be kept as a reject case** (#843), with nothing in the
   tree edited or reverted: `fixtures/reject/NAME.antt` in the crate states the claim under a header
   (`-- expect: reject [Kind] name`, then `-- why:`, which is required), with a twin in `fixtures/accept/`
   that passes by the same proof. Copy a pair from `crates/rattle/facts/fixtures`; `bun
   tools/typescript/src/law_fixtures.ts CRATE` checks them in seconds, and presubmit runs every crate's. The
   kind to expect is the one that the runner prints, once you have checked that it is for the reason you give.
6. Compare with Julia where there is a driver: `bun tools/typescript/src/difftest.ts CRATE --fuzz 20000 --seed N
   --no-build`, and hand-picked edges through the driver and `julia -e`.
7. A law in the crate's `laws` package: `check` and `expect`, with `note!` and `verify_that_why!`. Break
   it once to see it fail readably.
8. Mutation runs: `tools/python/mutants.py CRATE --all`; list equivalent survivors, with why, in
   `tests/mutants/CRATE.txt`. A big crate (syntax, types, lower, lexer, eval) is recorded a file at a
   time: `mutants.py CRATE --file F.rt --all --record` writes `tests/mutants/CRATE/F.txt`, stamped with
   the commit, and each new survivor with the why `UNREAD` to replace; `--coverage` shows what's left.

## Proof patterns that work here

Which move to make next, given what a trial says, is in [strategies/](../../../strategies/README.md):
an index by signal, one page per strategy. Below are the idioms those moves use.


- **Answer by branch:** `elim known.if-x.branch [ | inl way ↦ .. | inr way ↦ .. ]`, with each arm's
  facts as `way.STEP.FIELD`.
- **Typed steps:** `let s : a ≡ b = grind (facts) in ..`. When `grind` can't see through a power or
  `limb_weight`, give the value as a typed fact.
- **One catch-all for the cases that are all alike:** AnTT checks a catch-all clause's body once for
  each case it covers. So a law over a pair or triple of an enum needs only its diagonal clauses, and
  then `f x y = refl` or `f x y z h k = absurd cc` (`crates/verne/base/proofs/Impls.antt`, #681). A spec
  that is `false` or `none` for all but one constructor ends in `f other = false`.
- **`equal_clones` fits a byte slice's `to_vec`/`clone`** (spill 039). A `Vec<Vec<u8>>`'s `to_vec`
  deep-clones, which is `AreClones`, not `Equal`: return a borrow instead of a copy.
- **A `split_first`/`split_at` result in a `match`** (spill 040): give `grind` the call's `ensures`
  fact and the arm's `in-Some.is`. Transporting `Gets` by `subst` needs its element type by hand.
- **Zero products:** split on the factor and use `mul-pos`; `grind` won't.
- **Bit patterns with large constants:** spell out the fields and `rw (sign, field, digits) refl`.
- **Write decisions without short circuits** (`|`, `&` on `bool`) when the contract states a formula.
- **A test-only crate whose test code needs invariants** puts that code outside `#[cfg(test)]`, so the
  proofs can name it (see `tests/conformance/lexer/check`).

## Tests

- A library's tests that use `expect`, when `expect`'s tests use the library, live in a package of
  their own (`crates/rattle/check/tests`), or the build has a cycle.
- `Recorder` is linear: `finish` it on every path; read `failures()` first if you need the count.
- New tests: `Env::new().check(|log: &mut Log, rng: &mut Rng| -> Result<(), Failure> total_if { ⊤ } { … }).finish()`
  (the parameters typed). The body
  can't print, panic or loop (`check`'s `requires`); `check_partial` for one that can't yet be shown to end. Check with `verify_that_pure!(x, m)?` (ends the body; the spec is a fact after it) and
  `expect_that_pure!(log, x, m)` (goes on), as googletest-rust names them (#943). See `crates/rattle/expect/README.md`.
- A test with `assert_that_panics!` declares `always io { ⊤ }` and `panics_only_if { ⊤ }`.
- **Up the ladder, a helper `fn` with no `ensures` is opaque to `prove_that!`/`prove_true!`:** a proof
  knows nothing about its result, so a claim about it is a goal the tactic can't close. A `macro_rules!`
  helper is transparent, because the proof sees what it expands to and the contracts of the calls in it
  (treeform's `leaf!`, `why!`, utf8's `first!`; #1714, #1718). `ladder.ts prove-up` tries every runner
  check, so make the helpers macros first. What the tactic can compute on literals is in
  docs/PITFALLS.md, "Macros and tests".

## Workflow

The whole cycle, with every per-event and periodic duty, is [docs/META_CYCLE.md](../../../docs/META_CYCLE.md).

- Issues are the plan. Start at the pinned entry issue, #246: the plan's epics, the process, and how
  to re-enter. File each new issue under the epic it serves. Recheck open issues periodically. Decisions for the maintainer go on issues
  with the `decision` label. Before each new cycle, check those issues for the maintainer's answers
  (`gh issue list --label decision --json number,comments`), and act on any answer at once.
- More than one step: a stack (`gh stack init`, `submit --auto --open`, `merge TOP --squash --yes`).
  Smoke-check the layers below (`tools/shell/presubmit.sh --smoke origin/main`) and run full
  `tools/shell/presubmit.sh` on the top. `git fetch --prune` first if `submit` reports stale info.
- **When a feature lands**, grep `tests/conformance/unsupported/` for programs that use it (spill
  022): one that Verne now runs fails the check until it moves to `run/` with Julia's output.
- **What Verne can't run yet** (spill 026): closures, keyword methods, and strings past literals: a
  string or `Char` prints, shows, interpolates, meets `==`, `===`, `*`, `string`, `repr`, `length`,
  indexing, `thisind`, `nextind`, `for`, `<` and `isequal` (#744), but any other operation on one
  (`'a' + 1`, `codeunit`, `"a" < 'b'`) is refused. Probe with numbers, tuples, ranges, string
  literals and `print`/`println` of those, or a probe stops at "not supported by verne yet".
- To stop a runaway process, `tools/shell/stop.sh NAME` (or `-f PATTERN`), never `pkill -f`, which
  kills the shell that runs it.
- Before committing, `tools/shell/presubmit.sh --static` (about ten seconds): the READMEs' baseline, ledgers,
  tools' tests, spec tools, ADR cases and generated files. Twelve full presubmits failed late on
  rules like these.
- Commit messages and PR bodies say what changed and how it was checked.
- When a mistake costs you a cycle, add it to `docs/PITFALLS.md`.

## Failure words

- **"ran out of room"** (exit 133) is a stack overflow: a larger `Value` or `Exception` variant, or a
  deep recursion on a test thread's 8 MB. Box the new variant's payload (docs/PITFALLS.md).
