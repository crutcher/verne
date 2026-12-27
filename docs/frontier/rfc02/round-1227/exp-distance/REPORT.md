# How close is Julia’s Float64 exp?

**At most 0.54 ulp on the ordinary path and 0.77 subnormal units near
zero.** Two details matter. Julia’s own comment bounds the remainder
too tightly. And Julia can round twice near zero. One call on the
installed build missed by more than 0.75 units.

The shortcut is to show that the ordinary path rounds a number already
very close to eˣ. Leave all seven multiply-add choices open. Then check
one build separately. I extracted two functions from Julia 1.14.0-rc2,
one from typed code and one from loaded x86-64 instructions. AnTT proves
they agree when all seven sites split. The translations still need trust.

## What to publish

*Proved* — [All.antt](./src/All.antt), `all_finite` and `Result`.
Take any finite binary64 x, including either zero. Assume round to nearest
with ties to even, gradual underflow and no traps. Each `muladd` can
round once or round the product and sum separately. All 128 combinations
are covered. Endpoints are inclusive binary64 numbers.

| x | Guarantee for the extracted function |
|---|---|
| −708.3964185322641 through 709.782712893384 | Finite, within **0.54 ulp** of eˣ. Also the nearest float to a rational q with `abs(q − eˣ) ≤ 4.4 × 10⁻¹⁸ eˣ`. |
| −745.1332191019411 through −708.3964185322642 | Finite, absolute error at most **0.77 × 2⁻¹⁰⁷⁴**. |
| ≤ −745.1332191019412 | Returns +0. The exact value is at most 2⁻¹⁰⁷⁵. |
| ≥ 709.7827128933841 | Returns +∞. The exact value is at least 2¹⁰²⁴. |

*Proved* — `Range.antt` checks there are no gaps. An ulp is the spacing
at the **exact** result. `Ulp.antt` allows any u = 2ⁱ × 2⁻¹⁰⁷⁴ with
integer i ≥ 0 and eˣ ≤ 2⁵³u. The error before rounding costs at most
2⁵³ × 4.4 × 10⁻¹⁸ < 0.04 steps. Rounding adds at most half a step even
if q crosses a power of two. The boundary is a candidate on the rounding
grid with unlimited upper exponent. Finiteness ties this to binary64.
Near zero Julia first computes on a scale 2⁵³ times larger. Scaled back,
the first error costs at most 0.27 subnormal units. The final rounding
adds at most 0.5 (`Gradual.antt`).

## Two inputs to keep

*Proved* — [Witness.antt](./src/Witness.antt). At bits `3fd592ff2a01625a`,
split all sites. The first product rounds to 124.5 and the reduction integer to 124.
Both the ideal and computed remainders exceed ln(2)/512 by at least
1.8 × 10⁻¹⁷. *Read* — This contradicts `given/julia-exp.jl:186–191`.

*Proved* — Fuse only the first site and the integer becomes 125. The result
moves from `3ff669fbcc140be7` to `3ff669fbcc140be8`, at least 0.501 ulp
above eˣ. Correct rounding for every choice fails.

At `c086232bdd7e3708`, all split, the exact product before final rounding
is 4503599510688893.5 subnormal units. The tie goes up to 4503599510688894.
The error is **at least 0.7501** units. *Ran* — `probe.jl` gave the lower
ordinary result and +0.7501996246 on the second input against 256-bit
BigFloat.

## Error budget

*Proved* — Local absolute errors are in units of 10⁻¹⁸.

- `Index.antt`, `LogStep.antt` and `Reduce.antt` bound the error in the
  remainder r by **0.304**. The high product is exact even if split.
  Either choice of reduction integer leaves |r| ≤ 0.001354.
- `Kernel.antt`, `Round.antt` and `Combine.antt` give **2.43** for
  polynomial approximation and **0.31** for evaluation. Keep cancellation
  in the difference from the fifth-degree Taylor polynomial. With
  t = r/0.001354 the dominant term is a multiple of P = 16t⁵ − 20t³ + 5t.
  We have |P| ≤ 1 because 1 ± P = (1 ± t)(4t² ∓ 2t − 1)². The rounding
  checker compares eight evaluations to the exact stored polynomial.
- `Table.antt` bounds each decoded H + L against `2^(j/256)` by **0.42**.
  Raise integer brackets to the 256th power and compare with a scaled 2ʲ.
- In `Restore.antt`, let E be exp of the ideal remainder and g the
  computed kernel. The error in 1 + g against E is **3.05**.
  Rounding H·g + L costs **0.61**. The omitted L·(E − 1) costs another
  **0.303**. Combining these with the table error gives **4.4 × 10⁻¹⁸ relative**
  before the final addition rounds. `Scale.antt` checks the exponent bits.

## What connects this to Julia?

*Ran* — From `docs/frontier/rfc02/round-1227/exp-distance` with [these paths and options](./README.md#reproduce).

- `bun extract.ts` matched both saved Julia files, translated 44 typed
  calls and checked 12 control-flow nodes against a template.
- `bun native.ts` matched 352 disassembled bytes including padding to the
  loaded method, resolved constants and checked all 256 table words.
- `antt check --no-cache -j 2 --process-memory 4GiB src` checked 255
  declarations in 22 modules without holes.
- `julia -O1 --startup-file=no --threads=1 -C x86-64 probe.jl` checked
  both witnesses and the cutoffs.

*Proved* — `Source.antt` and `All.antt` connect the typed graph to the
arithmetic, including tuple bounds. [Link.antt](./src/Link.antt)
checks the disassembly model against it, including reversed operands,
branches and 32-bit shifts.

*Read* — `given/julia-exp.jl:14,22,31,77–80,178–183,207–230,325–331`
and `given/julia-math.jl:75–98,1266–1273`. Julia permits fusion with
surrounding operations. Other builds may use a different graph.

*Guess* — Next, check the five jumps starting at byte 243 of this method
inside AnTT against a byte snapshot and x86 semantics. Today the Julia
queries, disassembler, translators and dispatch are trusted. One returned bit
differing from the all-split model on this build would refute the link.

*Read* — Avoid a priority claim. [A Java library source](https://android.googlesource.com/platform/libcore/%2B/71f2c75111e87091616f0f3b86bea6c4d345dad1/src/java.base/share/classes/java/lang/FdLibm.java)
states a sub-ulp bound in a comment. Rattle’s own port has a contract and
proof in `rattle/library/core/src/num/elementary/exp.rt:395–406`,
`proofs/Numbers/Elementary/Methods.antt:72–81` and
`specs/Numbers/Elementary.antt:53–58,108–109`. Earlier proofs cover
[a binary32 algorithm with the same numerical bounds](https://www.cl.cam.ac.uk/techreports/UCAM-CL-TR-428.html)
and [executable enclosures](https://doi.org/10.4230/LIPIcs.ITP.2024.14).
I found no earlier proof for Julia’s implementation.
