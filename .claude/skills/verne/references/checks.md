# Checks beyond the build: reject fixtures, difftest, laws, mutants

Read this when a layer needs more than `bazel build` and its tests: a false claim to keep, a
comparison with Julia, a law, or a mutation run. The build loop itself is in the skill's core.

- **A false claim about a law or lemma in pure AnTT can be kept as a reject case** (#843), with
  nothing in the tree edited or reverted: `fixtures/reject/NAME.antt` in the crate states the claim
  under a header (`-- expect: reject [Kind] name`, then `-- why:`, which is required), with a twin in
  `fixtures/accept/` that passes by the same proof. Copy a pair from `crates/rattle/facts/fixtures`;
  `bun tools/typescript/src/law_fixtures.ts CRATE` checks them in seconds, and presubmit runs every
  crate's. The kind to expect is the one that the runner prints, once you have checked that it is for
  the reason you give.
- **Compare with Julia** where there is a driver: `bun tools/typescript/src/difftest.ts CRATE --fuzz 20000
  --seed N --no-build`, and hand-picked edges through the driver and `julia -e`. Every Julia process,
  the oracle's included, goes under `tools/shell/probe.sh --mem 1G`.
- **A law** goes in the crate's `laws` package: `check` and `expect`, with `note!` and
  `verify_that_why!`. Break it once to see it fail readably.
- **Mutation runs:** `bun tools/typescript/src/mutants.ts CRATE --all`; list equivalent survivors, with why, in
  `tests/mutants/CRATE.txt`. A big crate (syntax, types, lower, lexer, eval) is recorded a file at a
  time: `mutants.ts CRATE --file F.rt --all --record` writes `tests/mutants/CRATE/F.txt`, stamped with
  the commit, and each new survivor with the why `UNREAD` to replace; `--coverage` shows what's left.
