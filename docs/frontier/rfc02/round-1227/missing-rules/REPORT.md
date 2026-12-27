# Five reasons to stop

**Ran.** Of 56 examples, **40 matched Julia 1.14.0-rc2, none gave a wrong
answer and 16 remain unfinished**. Twelve hit the time limit. These are
separate group measurements. They do not establish a new total for the suite.

| Reason | Stops before | Guess right | Right | Wrong | Stops after | What stopped them next | Tests right |
|---|---:|---:|---:|---:|---:|---|---:|
| `jl_module_public_p` | 12 | 8 | 12 | 0 | 0 | — | 16 / 20 |
| `ios_file` | 10 | 1 | 8 | 0 | 2 | `uv_cwd`, one timeout | 20 / 20 |
| `jl_lower` | 24 | 0 | 11 | 0 | 13 | 2 export failures, 11 timeouts | 20 / 20 |
| `jl_matching_methods` | 5 | 1 | 4 | 0 | 1 | Quantified signatures | 11 / 20 |
| `llvmcall` | 5 | 0 | 5 | 0 | 0 | — | 17 / 20 |
| **Total** | **56** | **10** | **40** | **0** | **16** | | **84 / 100** |

**Guess.** Estimates precede the runs in `3b587468b`. **Read.** Selection uses
the last reason in `docs/frontier/rfc02/round-1227/missing-rules/given/images.tsv:2–483`. Matching means “without
exactly one possible method”. These rules follow rc2.

- Public reads a binding flag independent of world. An implicit export can lack
  it (`src/module.c:197–201,1759–1777,1825–1837`). Refuse ambiguous entries.
- Ask the host to open with four flags. Return the same pointer on success
  (`base/iostream.jl:311–339`, `src/support/ios.c:969–1015`).
- Read the module's edition and ask the host to lower the generated body
  (`src/module.c:788–791`, `src/ast.c:1197–1226`, `base/expr.jl:1853–1881`).
- A fresh function’s two to seven disjoint concrete signatures stay newest
  first (`src/typemap.c:12,1616–1628,1649–1662`, `src/gf.c:6203–6241`).
- The four eight-lane bodies add, XOR, shift left by 17 or form binary64 bits
  from the high 53 bits. Two rotations use separate funnel shifts
  (`stdlib/Random/src/XoshiroSimd.jl:11–21,66–93,115–124`).

**Ran.** Use `nice -n 19` before each [command](./README.md).
`bash docs/frontier/rfc02/round-1227/missing-rules/prepare.sh` checked 60 modules and 6,854 declarations with
`antt check --no-cache -j 2 --process-memory 4GiB src`, no holes.
Use `bash docs/frontier/rfc02/round-1227/missing-rules/lower.sh ID` for Lower inputs, `bash docs/frontier/rfc02/round-1227/missing-rules/export.sh GROUP`,
`bun docs/frontier/rfc02/round-1227/missing-rules/run.ts GROUP ID` and `bun docs/frontier/rfc02/round-1227/missing-rules/bodies.ts` for the LLVM inventory.
For each usable image (32 saved rc1, 22 fresh rc2), the unproved evaluator
preceded the independent rc2 comparison. Files used a virtual host.
Lowering trusted rc2 transcripts for the same snapshot.

**Ran.** Export stopped on a `Regex` object in D0045 and different integers
in D0662 (**read**, uninitialized storage in `base/refpointer.jl:19–25,75`).
After 255 s timeouts, shorter runs confirmed 5–10 matching output bytes for
each of 11 lowering cases (`MOVES=200000`) and 10 for D0386 (`MOVES=100000`).
Of 100 new tests, 84 matched and 16 stopped. See [table.tsv](table.tsv).
