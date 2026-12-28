# One floating-point sum across vector widths

[fixed_sum](fixed_sum.jl) gives **1.0** in both caller orders of #3436. The same 66 words gave 0.0 or 1.0 with Julia's `sum`. A fixed tree lets the compiler use different vector widths without choosing the answer. This is a proposed change to Julia's order. Cancellation can change a comparison or even whether a sum overflows.

[FastSum.exact](FastSum.antt) proves that the four decoded programs return the bits of [the scalar definition](plain/PlainBits.antt) and preserve the caller heap for every Float32 or Float64 vector shorter than 2⁶³, including infinities and NaNs. The [error bound](Consequence.antt) uses at most 67 additions on a path within a block, down from 1,023.

## Time relative to Base

[Median of five processes](results.txt) on a shared Ryzen 9 5950X, Julia 1.14.0-rc2, one thread, `-O2`. Smaller is faster. The separate call costs most below 16.

| Elements | x86-64 F64 | native F64 | x86-64 F32 | native F32 |
|---|---:|---:|---:|---:|
| 1 | 3.58 | 3.74 | 3.95 | 3.53 |
| 2 | 5.28 | 7.60 | 6.53 | 5.91 |
| 8 | 3.05 | 3.43 | 3.31 | 2.99 |
| 15 | 2.56 | 2.80 | 2.52 | 2.54 |
| 16 | 0.54 | 0.58 | 0.43 | 0.46 |
| 1,024 | 0.48 | 0.78 | 0.54 | 0.89 |
| 16,384 | 0.61 | 0.89 | 0.65 | 0.86 |
| 2²⁴ | 1.00 | 0.90 | 0.93 | 0.90 |
| Worst of 6 native F32 misses, 1,030 | — | — | — | 1.086 |
| Only native F64 miss, 2,070 | — | 1.057 | — | — |

The [denser test](neighbors.txt) exceeded 1.05× in 7 of 760 comparisons, all in the group around splits. It kept only the worst length per group. A [repeat saving all lengths](repeat.txt) exceeded 1.05× once, at 1,033 native Float32 elements (1.068×).

## The [order](Fixed.antt)

1. Return +0 for empty, copy one word unchanged, and fold left below 16.
2. Above 1,024 split in half, extra word left. Recurse and add.
3. Otherwise fold down 16 columns of complete rows, starting with the first row.
4. Add upper slots into lower slots at distances 8, 4, 2, 1.
5. Fold any tail left and add it once. Canonicalize a final arithmetic NaN.

## Repeat

Run **`./run.sh`** here with Bun and absolute paths exported for `RATTLE` (checkout), `ANTT` (checker), `JULIA` (1.14.0-rc1) and `RC2` (1.14.0-rc2). `WORK` optionally selects scratch space. Live checks require matching Linux x86-64 and native code (znver3).

Trust the exporter, checker, capture, decoder, instruction and address meanings, entry into the inspected bodies, stable storage, private stack and Julia ABI. Assume nearest-even, gradual underflow, masked exceptions and unobserved flags. [Mapped sums](METHODS.md) require identical mapped words. The mapped Julia bodies and interpreter are tested separately.
