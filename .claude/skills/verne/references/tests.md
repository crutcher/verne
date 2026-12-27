# Writing tests here

Read this before writing or changing a test: the shape a test takes, and what the proof ladder can
see. [crates/rattle/expect/README.md](../../../../crates/rattle/expect/README.md) has the matchers.

- New tests: `Env::new().check(|log: &mut Log, rng: &mut Rng| -> Result<(), Failure> total_if { ⊤ } { … }).finish()`
  (the parameters typed). The body can't print, panic or loop (`check`'s `requires`); `check_partial`
  for one that can't yet be shown to end. Check with `verify_that_pure!(x, m)?` (ends the body; the
  spec is a fact after it) and `expect_that_pure!(log, x, m)` (goes on), as googletest-rust names
  them (#943).
- A library's tests that use `expect`, when `expect`'s tests use the library, live in a package of
  their own (`crates/rattle/check/tests`), or the build has a cycle.
- `Recorder` is linear: `finish` it on every path; read `failures()` first if you need the count.
- A test with `assert_that_panics!` declares `always io { ⊤ }` and `panics_only_if { ⊤ }`.
- **Up the ladder, a helper `fn` with no `ensures` is opaque to `prove_that!`/`prove_true!`:** a proof
  knows nothing about its result, so a claim about it is a goal the tactic can't close. A `macro_rules!`
  helper is transparent, because the proof sees what it expands to and the contracts of the calls in it
  (treeform's `leaf!`, `why!`, utf8's `first!`; #1714, #1718). `ladder.ts prove-up` tries every runner
  check, so make the helpers macros first. What the tactic can compute on literals is in
  docs/PITFALLS.md, "Macros and tests".
