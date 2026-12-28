# platform: proof ledger

What `platform` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `platform.reply` | the reference binding's reply to a request is `specs.reply`'s: each bound entry's, by name and signature, and a refusal otherwise | proved: `reply` | |
| `platform.laws` | the reference binding keeps the laws of `eval`'s trait `Foreign`: a computed pointer and an unbound name are refused, and a refusal leaves the binding's state as it was | proved: `reference-pointer` | |
| `platform.reference` | each bound entry answers as Julia 1.14.0-rc2 does on the reference platform | checked: `uname_is_linux`, `arch_is_x86_64`, `pagesize_is_4096`, `clk_tck_is_100`, `dsfmt_min_array_size_is_382` | |
| `platform.marks` | every function ends and never panics | proved: `marks` | |
