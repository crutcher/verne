# bigint_testing: proof ledger

What `bigint_testing` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `bigint_testing.marks` | every function, and every law, ends and never panics | proved: `marks` | |
| `bigint_testing.ints` | `ints()` draws as documented: zero, a negative zero as zero, and a limb's edge value | checked: `replayed_choices_draw_as_documented` | |
