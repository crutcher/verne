# Six of twenty passed. Only one takes varying data.

**Ran.** The frozen draw yielded **six whole signatures, zero checked
counterexamples and 14 open callers**. Three open callers have checked
shortcuts with fallback. One more passed on one input. The original
checker refused its integer proposal for Boolean `isbits`, exhausted
its budget on power and could not read 18 inputs.

**Proved.** For `iterate(s, 1)`, take any nonempty string whose length
fits Int64 and whose first byte is below 192. Even a stray continuation byte works.
The guard reaches the **same complete caller state** in 25 moves as
the original in 707 or 728, for any caller and heap satisfying two
reads (`Caller.antt` 131–188). **Ran.** Six nested calls declined.
Three hit, one in complex parsing and two in padding. **Proved.**
`Corpus.antt` checks all nine argument snapshots. Both enclosing
programs remain open.

## What I supplied by hand

**Read.** Tickets index `docs/frontier/rfc02/round-1227/check-one-call/round2/lot.tsv` frozen at `307d31efe`.
I chose which to attempt. One generator preserves type tags and emits
direct proofs (`prove.jl` 11–37, 81–98).

| Ticket | Result and individual work |
|---|---|
| 3 field names, 17 inequality | Accepted Julia's returns. I listed singleton signatures. |
| 1 field count, 8 type join, 9 field types | Same list. Accepted constants proposed from one run. |
| 12 isbits | Accepted Julia's return. I made the Int64 input symbolic. |
| 10 iteration | I wrote two guards and proved reads, branches and return to any caller. |
| 14 length | I chose five bytes, required the first four below 192 and proved each exit. |
| 16 power | I fixed exponent 30 and proved the guard and literal syntax. The script extracted seven multiplies. |
| 19 last match | Generated proof for the sampled pair only. |

**Proved.** In one quiet image, `Decision.antt` checks returns and old
objects for six signatures and four fixed calls. `Retry.antt` checks
fallback for 10, 14 and 16. **Ran.** No individual proofs for the
other ten. Traces stopped at 30,000 steps (2, 4, 6). I skipped host
operations (5, 11, 15). Result checks lack strings (7, 20), exceptions
(13) and addresses (18).

## What comes for free?

**Ran.** The swap needs another check. Outside the draw, on rc1 and
rc2, `(p ? A : B).var === A.var` always returned true. Swapping arms
and negating the input always returned false. Each passed one trace.
With `--compile=min` both followed the input.

**Proved.** With an added Boolean test, `Identity.antt` accepts the
direct optimization on both inputs and finds disagreement on both
after the swap. **Read.** The exporter reuses A's type for B, losing
their distinct variables (`definition/tools/export.jl` 185–200).
The image always answers true.

**Ran.** Changing one byte at a time located four pairs of jumps.
**Proved.** Splitting on the Boolean written in both frames recovered
the five-byte length proof. AnTT inferred all four tests in generated
`Split.five`. I supplied the guard, shape, budgets, miss direction and
goal. `Retry` still uses the handwritten proof. For iteration, changing
0x81 to 0x61 separates source paths on move 605. No matching split
appears in the guard's 25 moves (`Probe.unpaired`).

**Ran.** `bash docs/frontier/rfc02/round-1227/check-one-call/round3/run.sh` passed without cache or holes.
For the original checker use `bash docs/frontier/rfc02/round-1227/check-one-call/round2/baseline.sh`.

**Guess.** Give Verne just the first-byte rule. **Proved.**
`Handoff.advance` checks index, header and byte for the matched call,
then returns the character and index two or takes one ordinary move.
A live caller could receive `nothing` just three moves into a 25-move
guard. **Guess.** Implement the image and method match first. Time
misses too.
