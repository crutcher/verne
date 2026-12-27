# Regex in the Julia definition

**Ran** — I ran all [52 examples](./results.tsv) on definition `9014b2623946`
and then independently on Julia 1.14.0-rc2.
[Replay commands](./README.md#reproduce-the-comparisons) and
`nice -n 19 bun docs/frontier/rfc02/round-1227/regex/corpus.ts table` gave the following results
with the unproved evaluator.

| Result | Programs |
|---|---:|
| Finished with the expected ending and both streams identical | 12 |
| Stopped on another missing operation | 3 |
| Output matched up to the move limit | 26 |
| Timed out without an answer | 11 |
| Observed differences | 0 |

**Ran** — D0368 and D0451 needed prefix images. Both reached GMP's
`__gmpz_init2` before matching, at moves 348 and 347. D0227 stopped on
a C read. A [diagnostic replay](./README.md#which-c-global-stopped-d0227)
named `jl_options` at the same move, 26,807.

**Guess before the change** — 47 right at 20 million moves. I expected
two math stops, a reflection stop and two long displays. **Ran** — Only
20 had that allowance. I capped the other 32 at 250,000 to a million
moves for time. The 37 incomplete runs leave the estimate unresolved.
A prefix can end before the first search.

**Ran** — [500 random searches](./suite.tsv) through Julia's `match`
agreed with fresh rc2 processes. Half used literals and half compiled at
runtime. The 301 hits agreed on match and capture bytes and offsets.
There were 192 misses and 7 matching `StringIndexError` indices.
Smoke covered names, keys, substrings and NUL. Outside refused a literal
backreference and a runtime POSIX class by name before printing.

**Proved** — [PCRE.raw_eq](./src/PCRE.antt#L142) equates the new loop with the
supplied raw search at every budget. [RegexChecks](./src/RegexChecks.antt)
checks 12 examples. [Cache-free checks](./README.md#fresh-proof-checks)
admitted 7,058 declarations in 73 modules without holes or new axioms.
The standalone groups listed there passed, including 9,540 same-state declarations
with private names exposed.

**Read** — Melt-proof lacks its `one-evaluator`
dependencies ([check.ts](../../melt-proof/check.ts#L22)).

**Read** — The [overlay](./stage.ts#L20) leaves State unchanged.
The [heap](./STATE.md) holds the fields and a snapshot of the pattern
and options. Base constructs substrings from raw byte spans. The
[subset] assumes valid
UTF-8, coherent literal fields and an initialized thread context.
There is no general PCRE2 equivalence proof.
