# tests: what checks Verne from outside its crates

The test data and test programs that aren't a crate's own unit tests. Each folder with a README is
linked; for the rest, the row says what reads it.

| Folder | What it holds | What reads it |
|---|---|---|
| [conformance/](conformance/README.md) | Julia programs and sources with what the reference Julia gives for each: the lexer's tokens, the parser's trees, a run's output and errors | Its test packages, under `bazel test //...` and presubmit |
| [driver/](driver/README.md) | `driver` and `driver/outcome`: the proved IO and number text the drivers share | The drivers below, and `eval`'s and `lower`'s |
| [drivers/](drivers/README.md) | The number crates' drivers for differential testing (`nat`, `bigint`, `bigfloat`, `unicode`) | `tools/typescript/src/difftest.ts` |
| `difftest/` | One folder per crate the differential tests run on (`nat`, `bigfloat`, `ast`, `syntax`, `lower`, `eval`, `base`, `types`, `cli`), each holding `regressions.txt`: cases that once failed or must keep working, run before the generated ones | `tools/typescript/src/difftest.ts NAME` (`--save` adds a shrunk failure) |
| [difftest/bigint/](difftest/bigint/README.md) | The fixed decimal BigInt corpus for signs and internal whitespace (#4052) | `tools/typescript/src/bigint_parse_check.ts` |
| `mutants/` | Each crate's known surviving mutants, each with why it means the same as the original: `NAME.txt` for a whole crate, or `NAME/FILE.txt` per source file (#1710) | `tools/typescript/src/mutants.ts` (and `tools/typescript/lib/mutants.ts`, which writes the records) |
| [effects/](effects/README.md) | What rc2's `Base` claims of its effects, 198 places, and which claims are false (#3920) | `tools/typescript/src/effect_marks.test.ts` |
| [refusals/](refusals/README.md) | The refusal codes (#2544): `registry.tsv`, each site where Verne refuses a program and the issue that would lift it | `tools/typescript/src/refusals.ts` (presubmit's refusal check) and `cited.ts` |
| `typehash/` | Recorded runs of `tools/julia/typehash_probe.jl` under rc2: each module's build id, and `objectid` and `hash` of types (#1610) | `tools/typescript/src/typehash_model.ts` and its test |
| [bench/](bench/README.md) | Programs to time under `verne` and Julia | Its README's commands |
