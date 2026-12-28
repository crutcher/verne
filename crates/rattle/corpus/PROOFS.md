# corpus: proof ledger

What `corpus` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `corpus.run` | `run` checks each source against its expected file, and that the known differences differ | checked: `runs_as_julia_part_1` and `runs_as_julia_part_2` | |
| `corpus.marks` | every function ends and never panics, but those that state an exemption with its reason (`#[partial]` for a printer or a test, `panics_only_if` for an abort by design); a caller's proof uses both | proved: `marks` | |
