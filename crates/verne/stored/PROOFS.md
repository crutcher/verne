# stored: proof ledger

What `stored` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `stored.base-is` | the process that the stored bytes read back as is `BaseSource.base_process`, the process every program starts from: each part's bytes are read by the checker and are the part that `prelude_laws` has (#4424) | proved: `same` | `prelude_laws.base-is` |
| `stored.base-valid` | every value in the process that `base_process` returns is valid, as in `lower`'s (#4424) | proved: `base_process-returns-clause-sound` | `stored.base-is`, `lower.base-source-sys` |
| `stored.marks` | every function ends and never panics; a caller's proof uses both | proved: `marks` | |
