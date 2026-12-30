# bigint_fuzz: proof ledger

What `bigint_fuzz` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `bigint_fuzz.marks` | the binary never panics; every function but `main` (`#[partial]`, it runs for its budget) ends | proved: `marks` | `bigint_testing.marks` |
| `bigint_fuzz.finds` | a false law of `BigInt` is found, shrunk to its least case, saved and replayed, and `check_kept_pure` keeps it | checked: `finds_shrinks_saves_and_replays_a_planted_bug`, `check_kept_replays_the_find` | `fuzz.finds`, `fuzz.shrinks`, `fuzz.replays` |
