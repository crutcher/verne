# What kept 37 Julia displays running?

**Ran** — Eight more programs matched rc2 exactly. D0598 exposed a new stop.
The remaining 28 were still running at cutoff. **None reported exhausting
20 million moves.** All 694 recorded searches together took under a second in
each isolated replay.

## The 52 programs

**Ran** — [One row per program](./round2.tsv) gives exact definition
moves where available. The first round settled 15 cases. I started the
other 37 on the same definition `9014b2623946`, eight at a time, with
20,000,000 moves apiece. The workers shared a six-core quota in 90-second
turns. I stopped at 23:48:50 UTC for hand-in. Unfinished programs got
270.01–360.11 active seconds each, excluding pauses.

| Verdict | Earlier 15 | New 37 | All |
|---|---:|---:|---:|
| Right ending and both streams | 12 | 8 | 20 |
| Other missing operations | 3 | 1 | 4 |
| Different | 0 | 0 | 0 |
| Spent 20 million moves | 0 | 0 | 0 |
| Wall cutoff, no report | 0 | 28 | 28 |

**Ran** — I used the unproved evaluator, checked the ending against
the exported runner and compared output with the saved independent
Julia 1.14.0-rc2 streams. Of the 28 open cases, 22 had matched an
earlier prefix. The earlier stops were GMP twice and `jl_options`.

**Ran** — D0598 matched through `ERROR: ` and stopped at move 1,459,499.
**Read** — [Matching](../../definition/src/Matching.antt#L94) refuses a narrower `jl_matching_methods` query.
**Ran** — The yardstick tries to index `ans`, which is `nothing`.
[Saving the previous result](./ans.sh) makes that check print `true`.
The scored input is unchanged. Its candidate cost below belongs to the
full interpreter replay, beyond the definition’s stop. **Guess** —
D0041 and D0599 may hit the same obstacle. Both also use `ans`.

## Where to look in each program

**Ran** — I counted statements while each named routine was on the
exporter's Julia interpreter stack. All 37 runs returned normally with
both streams identical to rc2. The table gives all three counts per
program and names the largest. They are inclusive and can overlap.
On the 20 completed examples, moves came to 97.5–99.7% of the image's
interpreter count. Stack shares are estimates of where the moves go.

**Ran** — Among the three routines, the largest cost for 20 unresolved cases was
alias lookup. Alignment led in six and method candidates in two.
My initial prediction was too broad. Alias lookup took a majority in only 17 of 37.

| Largest measured routine | Unresolved programs |
|---|---|
| Alias lookup | D0031 D0032 D0053 D0054 D0074 D0089 D0090 D0091 D0099 D0103 D0105 D0185 D0370 D0443 D0532 D0657 D0658 D0677 D0679 D0754 |
| Alignment | D0043 D0445 D0489 D0551 D0595 D0806 |
| Method candidates | D0041 D0599 |

| Routine | Largest in | Inclusive statements across all 37 |
|---|---:|---:|
| `make_typealias` | 26 programs | 58,261,661 |
| `alignment` | 8 programs | 34,571,767 |
| `show_method_candidates` | 3 programs | 26,281,609 |

**Ran** — D0489 searches once for the matrix alias (467,497 statements)
and aligns 25 cells twice (1,509,623 statements in alignment, 50 matcher
calls). D0041 spends 3,883,018 in `fixup_stdlib_path` alone. D0598 and
D0599 each call `show_signature_function` 414 times. The candidate list
costs 9,680,191 in each. Across 147,028,312 statements only 5,296,452
had even a Julia regex wrapper or PCRE frame on the stack.

**Ran** — Eight statement totals reproduced the exporter exactly.
The rest came within 1,856. In a controlled repeat of D0489, 928
statements disappeared on the second call, all in `compile`. The 50
queries and the output stayed identical. I kept the raw counts.

## Would a faster matcher help?

**Read** — The runner charges one move per call of `move`
(`RunD0104.antt` lines 71–81). A foreign call goes through
[Step](../../definition/src/Step.antt#L120) and
[the PCRE handler](./src/PCRE.antt#L240) inside that move.
The matcher's own million-step limit is internal.

**Proved** — [Replacement](./src/Replacement.antt) shows that a
pointwise equal search preserves the remaining moves, both streams
and final state in any unchanged context returning the runner's tuple.
This includes refusals. It also applies the [actual equality](./src/PCRE.antt#L142)
between our search loop and its predecessor. Both the definition and
this proof passed `nice -n 19 bun docs/frontier/rfc02/round-1227/regex/proof.ts --no-cache`.

**Ran** — [Replaying](./subjects.ts) all four patterns on the
actual bytes, offsets and options (116 distinct queries) took 0.824, 0.700
and 0.636 seconds. Each query parses twice, for allocation and
search. This excludes initial setup, Julia code, heap traffic and loading.

**Guess** — Little elapsed time is available there. Start with the binding
checks. **Ran** — [Comparing to a same-width zero](./width.jl) cut
each from 112 to 18 interpreter statements and preserved all 2,510
answers. See [Proposals](PROPOSALS.md) for the command and limits.

**Repeat** — With [the saved inputs and environment](./README.md#twenty-million-moves),
run `nice -n 19 bun docs/frontier/rfc02/round-1227/regex/repeat.ts`. This has no hand-in cutoff.
