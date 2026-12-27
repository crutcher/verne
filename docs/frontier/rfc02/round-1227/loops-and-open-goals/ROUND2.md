# When can Julia skip a call?

*Proved.* For **every Int64 pair and every caller** in the exported rc1 machine, we can replace Julia’s internal `Base._gcd` with a prediction. Put a value back into the caller or report that the program never ends. [Domain.antt](./domain/Domain.antt), `agrees`, proves both runs have exactly the same possible endings.

*Ran.* Julia optimizes `foreach(Base._gcd, (x,), (y,))` for arbitrary Int64s down to **`return nothing`**. This drops even calls that run forever in the definition.

## Two escapes

*Proved.* [Domain.antt](./domain/Domain.antt), `classify`. Write M for `typemin(Int64)`, H for `typemax(Int64)`. Take the first matching row. No direct call throws.

| Arguments | Direct call |
|---|---|
| `a == 0` | Returns the bits of the magnitude of b. This gives 0 for 0 and **M** for M. |
| `b == 0` | Never ends |
| `a == M` and b is H or −H | Returns **−1**. The mathematical gcd is 1. |
| `a == M` | Never ends |
| All other pairs | Returns the nonnegative mathematical gcd |

*Proved.* The two escapes follow from `top`. Shifting M right by 63 gives −1. Both H and −H become H on the right. Subtracting H gives M again. Next turn both operands are −1 and the difference is zero. Smaller odd parts leave the left word positive forever. Counting the two disjoint rows by hand gives (2⁶⁴ − 1) + (2⁶⁴ − 3) = **2⁶⁵ − 4** nonterminating pairs.

*Read.* The old proof tracks normal returns (`unknown-inputs/src/Return.antt:14–16`). *Proved.* [Live.antt](./domain/Live.antt) reuses its paths. If the calculation exhausts k loop visits, **no ending** has happened in k moves. Each visit costs at least one move. An ending persists. Exhaustion for every k rules out even a late throw. The hand proof reuses `BaseLoop.antt:80–96` for ordinary inputs.

## Trying to break it

*Ran.* [One command](./domain/README.md) checks the proof and runs [the comparisons](./domain/probe.jl) on Julia 1.14.0-rc1 and rc2.

```sh
nice -n 19 taskset -c 23 bun docs/frontier/rfc02/round-1227/loops-and-open-goals/domain/check.ts
```

*Ran.* I [froze the partition and its falsifiers](./domain/FALSIFIERS.md) first. A helper tried to break it without seeing my reasoning. I repeated the attack on a bounded copy of the installed loop. All 65,536 Int8 pairs, all 65,536 Int16 pairs starting with that type’s minimum, and 379² Int64 pairs near powers of two and the limits agreed. Of these, 508, 65,534 and 754 pairs respectively reached fixed points. A timeout fails the test.

*Ran.* Both versions gave these results for `foreach(f, (x,), (y,))`. I asked with types alone and never ran the unbounded call.

| f | Inferred termination of foreach | Instructions | Back edges |
|---|---|---:|---:|
| `Base._gcd` | Yes | 1 | 0 |
| Body copied without `:terminates_locally` | No | 54 | 1 |
| Public `gcd` | Yes | 92 | 1 |

*Read.* The proof assumes a trusted export and quiet moves on one thread (`unknown-inputs/src/Common.antt:38–43,73–75`, `BaseInner.antt:166–168`). The optimizer comparison is separate. Julia warns that a false termination promise permits undefined behaviour (`base/expr.jl:604–615,737–745`). Public `gcd` handles zeros and moves M out of first place or throws (`base/intfuncs.jl:53–64,80–95`). I found no public `gcd` failure.

## Build a check for each proposed deletion

*Read.* The helper’s `:terminates_locally` mark is open in `marks/out/1.14.0-rc2/TABLE.tsv:76`. Our compiled helper requires nonzero operands and a ≠ M (`base-compiled/src/lib.rt:30–34`, `specs/Binary.antt:40–41`). The first row and the two escapes give **2⁶⁴ + 2 returning pairs** outside that guard.

*Guess.* A verdict per method is too coarse. Require proof that **this caller** can drop a call. It must finish without visible effects or errors, and its result must be unused. Public `gcd` guards its call and needs the value. Tuple `foreach` (`base/tuple.jl:720`) discards the value and supplies no guard. Reject unconditional deletion with `(1,0)`. Return the remaining condition when a proof stops.
