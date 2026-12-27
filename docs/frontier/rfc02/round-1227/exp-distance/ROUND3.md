# One budget program, two checked exponentials

**The proof transfers inside this family. The old numbers fail.** I
chose `exp2` because it holds the table and arithmetic shape fixed while
changing the reduction, coefficients and target. Ten byte decodes could
leave the cost of the numerical proof unknown.

One correction for publication. **0.54 ulp applies on the ordinary
path.** [The first witness](./src/Witness.antt#L128) proves at
least 0.7501 subnormal units for Julia’s `exp` on one input.

## What now holds

*Proved* — In both [generated projects](./second/README.md),
`All.all_finite` covers every finite Float64 input and all 128 ways of
fusing seven multiply-adds. `Certificate.from_bytes` links the
[loaded exp2 methods](./second/src/Image.antt) on Julia 1.14.0-rc2
Linux x86-64 to one typed graph. The pinned method splits all seven
(352 bytes). The host fuses all seven (320 bytes).

| Checked upper bound | Ordinary, in ulps | Gradual, in units of 2⁻¹⁰⁷⁴ |
|---|---:|---:|
| 2ˣ | 0.53850 | 0.76925 |
| eˣ, budget recomputed | 0.53935 | 0.76968 |

For 2ˣ the ordinary interval is [−1022, 1024). Any binary64 spacing
u with 2ˣ ≤ 2⁵³u works. The gradual interval is (−1075, −1022).
At or below −1075 the result is +0 within half a unit. At or above
1024 it is +∞ and 2ˣ ≥ 2¹⁰²⁴.

*Ran* — Julia’s [accuracy grid](./second/grid.jl) passed 40,148
cases per target. Both peaks were below 0.519 in units of the rounded
reference’s spacing. *Read* — This grid starts at −1022
(`test/math.jl:427–443`), missing the entire gradual interval.

**The pinned method’s worst gradual error lies between 0.760673 and
0.76925 units.** *Proved* — At input bits `c08ff00b3c00164e`,
[the first rounding](./second/src/Double.antt) lands exactly on
a half-unit after scaling back. Rounding again gives `000ff07496509b90`.
The host returns the next float up, within 0.239327 units. I expected
all 128 choices to agree. Exactly the last multiply-add decides.

## The price of the second function

*Ran* — 2,009 of 2,295 proof lines carry over verbatim. Only 249 are
in wholly unchanged files. [Minimal diffs](./second/README.md)
count blanks and comments, excluding generated inputs, module lists
and an extra copy of the old decoder.

| Proof | Verbatim | Added or replaced |
|---|---:|---:|
| Arithmetic through typed result | 1,626 | 222 |
| Loaded bytes to typed graph | 383 | 64 |
| Challenges, counted separately | 0 | 153 |

*Ran* — The [105-line program](./second/budget.ts) reads typed
constants and packed words. It budgets reduction, polynomial error,
evaluation, table and correction. It searches integer brackets by
raising both ends to power 256. Row 13 sets the width. Both first
numerical proposals passed. *Proved* — For 2ˣ the relative bound
before final rounding is 4.274 × 10⁻¹⁸. Half a step plus 2⁵³ times
that bound gives the ordinary entry after rounding up.

*Proved* — A fresh critic’s [207/131072](./second/src/Miss.antt)
[reaches the polynomial unchanged](./second/src/Reach.antt).
Before evaluation rounding, 1 + P exceeds 2ˣ by at least 2.439 × 10⁻¹⁸.
The old 2.430 × 10⁻¹⁸ allowance cannot transfer. The old decoder
[stops](./second/src/Blocked.antt) too. I expected only zeroing
instructions to change. The host also needed three arithmetic forms
with different registers. Six new decoder lines cover both methods.

The [200-line adapter](./second/port.ts) includes hand-written
proof text. I supplied the reduction identity and polynomial strategy.
At −1022 the old argument needed room above the least normal. *Proved* —
[Clipping](./second/src/Clip.inc) a tiny undershoot to one in the
proof preserves the rounded bits and can only improve the error.

*Ran* — [A caller can observe different flags](./second/flags.jl)
after two returns of +∞. These are return-value theorems. Assume
faithful capture and instruction semantics, normal calling convention,
stack and runtime poll, nearest-even rounding, gradual underflow and
masked traps.

From `docs/frontier/rfc02/round-1227/exp-distance/second` run **`nice -n 19 taskset -c 17 bun run.ts --cold`**.
*Ran* — Fresh replay took 25.85 s. AnTT checked 302 declarations for
`exp2` in 10.45 s and 269 for `exp` in 10.74 s without cache or holes.
Omitting `--cold` gave 7.23 s overall, with 0.09 s to generate the
`exp2` proof and 1.40 s to check it.

*Guess* — [Build one theorem](PROPOSALS.md) that takes the search
results as data. Freeze it before attempting an unseen reduction.
