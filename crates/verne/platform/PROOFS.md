# platform: proof ledger

What `platform` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `platform.reply` | the reference binding's reply to a request is `specs.reply`'s: each bound entry's, by name and signature, and a refusal otherwise | proved: `reply` | |
| `platform.laws` | the reference binding keeps the laws of `eval`'s trait `Foreign`: a computed pointer and an unbound name are refused, and a refusal leaves the binding's state as it was | proved: `reference-pointer` | |
| `platform.reference` | each bound entry answers as Julia 1.14.0-rc2 does on the reference platform | checked: `uname_is_linux`, `arch_is_x86_64`, `pagesize_is_4096`, `clk_tck_is_100`, `dsfmt_min_array_size_is_382` | |
| `platform.dsfmt_seed` | dSFMT-19937's seeding by one word is `specs/Dsfmt.antt`'s `init_gen_rand`, step for step | proved: `init_gen_rand` | |
| `platform.dsfmt_fill` | its fill with doubles in [1, 2) is `specs/Dsfmt.antt`'s `fill_close1_open2`, step for step | proved: `fill_close1_open2` | |
| `platform.dsfmt_reference` | both are libdSFMT 2.2.x's, as the reference Julia's Random calls it, bit for bit (69 seeds; rc2, and rc1 the same) | checked: `agrees_with_libdsfmt_on_many_seeds` | `platform.dsfmt_seed`, `platform.dsfmt_fill` |
| `platform.marks` | every function ends and never panics | proved: `marks` | |
