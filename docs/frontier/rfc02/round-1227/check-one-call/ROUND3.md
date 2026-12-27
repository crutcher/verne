# What can we accept without a new proof per caller?

**Ran.** The frozen draw had **20 callers**. Six whole signatures
passed, **zero** optimizations were proved wrong, and 14 signatures
remain open. Only one whole success accepts varying data. Three more
callers have checked shortcuts that can decline. The frozen word
checker got zero. It stopped at 18 inputs, refused its own integer
proposal for Boolean `isbits`, and exhausted the step budget on power.

**Proved.** The useful surprise is ticket 10. For a nonempty string
at index one with first byte below 192, including stray continuation
bytes, the guard reaches the **same complete caller state** in 25
moves as Julia's original in 707 or 728. Only the header and first byte
are needed. On other indices, empty strings or higher bytes it declines
with the caller intact (`Caller.antt`, lines 131–188). **Ran.** In
other tickets it hit three of nine nested calls, inside complex parsing
and padding. Neither enclosing caller passed.

## What was new by hand

**Read.** Numbers index `docs/frontier/rfc02/round-1227/check-one-call/round2/lot.tsv` frozen at
`307d31efe`. I selected the tickets for proof. The shared exporter
keeps Julia's type tags. The script generates the direct proofs
(`prove.jl` 13–37, 81–98).

| Tickets | Checked result and caller-specific work |
|---|---|
| 3 field names, 17 inequality | Julia's optimized returns. I listed their singleton type signatures. |
| 1 field count, 8 type join, 9 field types | Same singleton check. The script optimized a constant proposal from one run. |
| 12 isbits | Julia's return. I made the word symbolic in the generator. |
| 10 iteration | I wrote both guards, the read and branch proofs and the return to an unknown caller. |
| 14 length | I chose five bytes and four comparisons, then proved the source path and every guard exit. |
| 16 power | I fixed exponent 30, wrote the guard and proof including literal syntax. The script extracted seven multiplies. |
| 19 last match | Generated check only on the given pair. |

**Proved.** Generated `Decision.antt` checks six full and four fixed
returns with the old heap. `Retry.antt` checks fallback for 10, 14
and 16. **Ran.** No individual proofs for the other ten. Traces stopped
at 30,000 steps (2, 4, 6), I skipped host operations (5, 11, 15),
and the checker lacks result comparisons for strings (7, 20), an
exception (13) and an address (18).

## Two limits

**Ran.** No free second question. I added the supplied program and its
branch swap with negated input, outside the twenty. On rc1 and rc2,
minimal compilation followed the input in both. Normal compilation
gave constant true and constant false respectively. Each passed the
tracer on one input and failed on the other.

**Proved.** With the existing guard translator and an added Boolean
test, `round3/src/Identity.antt` accepts the direct optimization on
both inputs and shows a conflict on both after the swap. **Read.**
The image gives A and B the same type name despite distinct variables
(`definition/tools/export.jl` 185–200). A proof cannot restore lost identity.

**Read.** `Guard.branch` (43–65) already splits on a written Boolean.
It shares the case split. I still supplied the stopping points, tests,
heap reads and how each path finishes.

**Ran.** Repeat with `bash docs/frontier/rfc02/round-1227/check-one-call/round3/run.sh`.

**Guess.** Give Verne just the first-byte rule. Match the proved image
and method, check the index, header and byte, then use the proved return.
On a miss keep the original call. Never run the guard for a fixed 25
moves on the live stack. A miss can deliver `nothing` after three.
