# nat: proof ledger

What `nat` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `nat.add` | `add` is `+` on the naturals | proved: `add` | |
| `nat.sub` | `sub` is `-`, or none below zero | proved: `sub` | |
| `nat.mul` | `mul` is `*`, by long multiplication in place (#122): each row is multiplied and added into one vector a limb at a time; from 128 limbs, by Karatsuba's method, whose recursion ends since the halves' sums are shorter than the factors | proved: `mul` | |
| `nat.divrem` | `divrem` gives the quotient and remainder, by word-wise long division (#122): each digit is estimated from the top limbs and lowered while too large | proved: `divrem` | `nat.estimate_above` |
| `nat.estimate_above` | Knuth's Theorem A: the top part of the dividend divided by the divisor's top limb is never below the digit, so lowering the estimate finds it | proved: `estimate-above` | |
| `nat.isqrt` | `isqrt` is the integer square root, by Newton's method on integers (#122): from a power of 2 above the root, each step `(x + n / x) / 2` stays above it, and the first step that doesn't fall ends at the root | proved: `isqrt` | `nat.newton` |
| `nat.newton` | Newton's step is never below the root (by `4ab ≤ (a + b)^2`), and stops falling only at an `x` with `x * x ≤ n` | proved: `newton-above` | |
| `nat.to_text` | `to_text` is the digits in a base, and `from_text` reads them back; both go a word of digits at a time (#122) | proved: `to_text` | |
| `nat.to_f64` | `to_f64` and `ratio_to_f64_bits` round to the nearest binary64, ties to even | proved: `ratio_to_f64_bits` | |
| `nat.laws` | the laws hold (subtraction undoes addition, division rebuilds the number, …) | checked: `laws` | |
| `nat.marks` | every function ends and never panics, but those that state an exemption with its reason (`#[partial]` for a printer or a test, `panics_only_if` for an abort by design); a caller's proof uses both | proved: `marks` | |
