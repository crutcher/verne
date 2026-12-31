# 0005: Tests run in named environments, and climb toward proof

- **Status:** Accepted, 2026-12-23
- **Decided by:** the maintainer
- **Builds on:** [0003](../0003-build-our-own-surface/README.md), [0004](../0004-strongest-marks/README.md)

## Context

A Rattle `#[test]` may run forever, do any I/O and panic, so the proofs covered what a test calls but
not the test. Checks were `assert!`, which prints nothing when it fails, or `expect`'s macros, whose
names didn't say whether they print, abort, or only record. Proving a test's claims at build, where
the code's contracts allow, turns the test into a theorem.

## Decision

- **New tests run on `testkit`'s runner** ([0003/0001](../0003-build-our-own-surface/0001-test-environment.md)):
  `Env::new().check(|log: &mut Log, rng: &mut Rng| -> Result<(), Failure> total_if { ⊤ } { … }).finish()`.
  The body can't print, and in a
  `#![never_panics]` crate can't panic; with `total_if { ⊤ }` it can't loop. `Log::finish` is the one
  host that prints ([0002/0002](../0002-prove-to-a-proxy-at-the-boundary/0002-test-host.md)).
- **Each check is named for its environment,** with googletest-rust's verbs and a qualifier, and is
  typed to it, so a check used in the wrong environment fails the build: `_pure` (total, never panics,
  no I/O: `verify_that_pure!`, `expect_that_pure!`, `verify_true_pure!`, `expect_true_pure!`), `_why`
  (pure, into a `Text`, for `check`'s properties: `verify_that_why!`), `_io` (prints through a
  `Recorder`: `expect_that_io!`, `expect_true_io!`), `_panics` (aborts: `assert_that_panics!`); the
  `_fails_` family (`verify_fails_pure!`, `expect_fails_pure!`, `expect_fails_io!`, `assert_fails_panics!`,
  `prove_fails!`) checks that a failure happens. `expect`'s README has the full list. No form
  is bare. A macro whose forms give different guarantees gets one name per form; it is never
  overloaded by arity.
- **`prove_that!` and `prove_true!`** are proved at build where they're written, and do nothing at run
  time, so one unqualified form fits every environment.
- **Tests climb toward proof** (#977), as far as their claims and the code's contracts allow: bare
  `assert!` → `assert_that_panics!`/`expect_that_io!` → the runner's `_pure` checks →
  `prove_that!`/`prove_true!`. A claim that won't prove points at a contract the code under test should
  have; add it, or leave the check a rung lower and say why.

## Consequences

- `tools/typescript/src/check_names.ts`, in presubmit, keeps a bare check name out of docs and sources.
- The tightening review records the count of checks by rung, per crate.
- Test helpers that `assert!` become `Result`-returning helpers, shared per crate (as `types`'
  testing subcrate, `crates/verne/types/testing`).
- Not adopted: a `ProvedBody` trait (a struct and impl per proved test); `prove_*!` gives the same
  guarantee per check. Rattle can't yet ask a generic's closure to be total (#959), so a body says
  `total_if { ⊤ }` itself.
