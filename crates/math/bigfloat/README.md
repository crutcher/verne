# bigfloat: arbitrary-precision binary floats, as MPFR has them

`BigFloat` is an arbitrary-precision binary float, with MPFR's semantics. Each value has its own precision `p` (bits,
at least 1), and is NaN, a signed infinity, a signed zero, or `± 0.m × 2^e`: a mantissa `m` of
exactly `p` bits (`2^(p-1) ≤ m < 2^p`) and an exponent `e` in MPFR's widest range on a 64-bit machine,
`±(2^62 - 1)`. Every operation's result is its exact value, rounded to the result's precision by
the mode: `specs.round_exact`. It is built on [`Nat`](../nat)'s `round_to`.

**Use it when** you need arbitrary-precision binary floats, rounded as MPFR does.

**Not for** decimal floats, or `Float64` itself (that is `nat`'s `to_f64_bits` and RattleIeee).

## The surface so far

| Operation | Contract (on the models) |
|---|---|
| `nan(p)`, `inf(p, negative)`, `zero(p, negative)` | `mp p big_nan`, `mp p (big_inf s)`, `mp p (big_zero s)` |
| `clone()`, `same(other)` | a copy, `result ≡ self`; and `specs.same_mp`: the same precision and the same value (any NaN is any other, `0.0` isn't `-0.0`), symmetric and transitive (`lemmas/Same.antt`), unlike `eq`, which is `==` (#1450) |
| `from_bigint(x, p, mode)` | `mp p (round_exact mode p (x < 0) (magnitude x) 0)`: MPFR's `mpfr_set_z` |
| `from_f64(x, p, mode)` | `specs.of_float_value`, MPFR's `mpfr_set_d`: RattleIeee's value of `x` (`fin s m e` is `± m × 2^e`) rounded to `p` bits. The conversion preserves the sign even for NaN and zero. |
| `to_f64(mode)` | `specs.to_f64_bits`, MPFR's `mpfr_get_d`: the binary64 pattern. The last kept bit is at `max(e - 53, -1074)` (53 bits, or the unit 2^-1074 below the normal range), the digits there rounded by `nat`'s `rounded` (`Nat::round_at`), a carry moving up one place, and past the largest finite value an infinity or, toward zero, that value. A NaN gives `0x7FF8000000000000` with the original sign bit. |
| `from_binary(negative, digits, e, p, mode)` | `specs.round_exact` of `± digits × 2^e`, rounded once (a hex or binary literal's value, #95); `from_bigint` then `ldexp` would round twice near the bottom of the range. At any exponent (#1572): past `2^64` an overflow, and below `-2^64` an underflow for digits of at most `2^63` bits (`specs.Lemmas.Range`), as MPFR reads such a literal. |
| `from_decimal(negative, digits, e, p, mode)` | `specs.decimal_value`: the decimal `± digits × 10^e` rounded to `p` bits, an integer when `e ≥ 0` and otherwise the ratio `digits / 10^-e` (`ratio_value`, through the `ratio` that `div` uses too). What `parse` gives a decimal. `e` is bounded by `DECIMAL_LIMIT` (30,000), past which exact powers of ten are too large (#253). |
| `from_decimal_ziv(negative, digits, e, p, mode, fuel)` | `Some` of `specs.decimal_value` at any exponent up to `2^62`, or `None`, never a wrong digit (#253): inside `DECIMAL_LIMIT` it is `from_decimal`, and always answers; past it, Ziv's strategy as MPFR's `mpfr_strtofr` uses it. Bounds `lo·2^k ≤ 10^|e| ≤ hi·2^k` at a working precision `w` (`pow10_bounds`, by squaring, rounding each bound outward) decide the rounding when they put the value strictly inside one unit of a quotient: above 1, a quotient `q` of `p + 1` bits, and the value rounds as `2q + 1` (`proofs/Ziv.antt`'s `ziv-sticky`); below 1, `ratio_value`'s own quotient and sticky bit. Otherwise `w` doubles, for `fuel` rounds. Past `2^62` every value has left MPFR's range (#1572): an overflow, or below `-2^62` an underflow for digits of at most `2^63` bits, proved directly (`specs.Lemmas.Range`'s `decimal-over`, `decimal-under`), with no round; `None` only for wider digits. |
| `exp(p, mode, fuel)` | `Some` of e^x rounded to `p` bits (`specs.ExpValue`), or `None`, never a wrong digit (#1449). MPFR's special values: NaN, +∞, +0 for -∞, and exactly 1 for ±0. A finite `x = ±a/d` goes by Ziv's strategy. The code sums the spec's Taylor series at `z = a/(d·2^j)` exactly (`exp_series`), bounds it at a working precision, dividing by the denominator's top bits alone so that the division costs the same whatever the series' size (`ratio_bounds`, #2152), and squares it `j` times with each bound rounded outward (`exp_bounds`), and below zero takes reciprocals. It answers when the bounds put e^x strictly inside one interval `(n, n+1)·2^E` with `n` of `p + 1` bits (`exp_decide`). Otherwise the working precision doubles, for `fuel` rounds. Far out it needs no series (`exp_far`, #2175). For x of magnitude 2^65 or more, e^x overflows or underflows. For x of magnitude below 2^-(p+2), the first bracket alone puts e^x within an ulp of 1. It gives `None` only for an x of more than 2^12 bits with a scale below `-2^12`. |
| `log(p, mode, fuel)` | `Some` of log x rounded to `p` bits (`specs.LogValue`), or `None`, never a wrong digit (#1449). MPFR's special values: NaN for NaN, -∞ and anything below zero; -∞ for ±0; +∞ for +∞; exactly +0 for 1. Any other x goes by Ziv's strategy. A fixed-point `ex·log 2 + 2·atanh((m'-1)/(m'+1))` (`atanh_fixed`, unproved) proposes an interval of `p + 1` bits. The round answers when the spec's brackets of e^(ends) (`exp_at`) put x strictly inside it (`lt_scaled`); otherwise the working precision doubles. At 384 bits it takes about 50 ms (`bench`, #2152), and about 3.4 s at 1024. |
| `const_log2(p, mode, fuel)` | log 2, as MPFR's `mpfr_const_log2`: `log` of 2 (#1449). |
| `const_pi(p, mode, fuel)` | `Some` of π rounded to `p` bits (`specs.PiValue`), as MPFR's `mpfr_const_pi`, or `None`, never a wrong digit (#1449). Ziv's strategy on Machin's formula, `π = 16·atan(1/5) - 4·atan(1/239)`. The code sums both series exactly at the spec's levels (`atan_series`, `pi_brackets`), bounds π/4 at the working precision from the denominator's top bits (`ratio_bounds`), and answers when the bounds put π strictly inside one interval `(n, n+1)·2^E` with `n` of `p + 1` bits (`exp_decide`). Otherwise the working precision doubles, for `fuel` rounds. 4096 bits take about 30 ms, and 16384 about 1.5 s. |
| `atan(p, mode, fuel)` | `Some` of atan x rounded to `p` bits (`specs.AtanValue`), as MPFR's `mpfr_atan`, or `None`, never a wrong digit (#1449). MPFR's special values: NaN, ±0 for ±0, and ±π/2 for ±∞ (π's bounds, `pi_bounds`, an exponent lower). A finite `x = ±a/d` goes by Ziv's strategy on the spec's bracket of `atan(a/d)` (`atan_brackets`): the series at `z ≤ 1/2`, `atan(1/2) + atan(w)` up to 1, `π/2 - atan(1/2) - atan(w')` up to 2, and `π/2 - atan(d/a)` beyond. The bracket's bounds are scaled so that the upper one is between 1/4 and 1, bounded from the denominator's top bits (`ratio_bounds`), and the round answers when they put atan of x's magnitude strictly inside one interval `(n, n+1)·2^E` with `n` of `p + 1` bits (`exp_decide`). It gives `None` for now for an x of MPFR exponent past ±2^14. At 4096 bits it takes about 0.2 s. |
| `sin(p, mode, fuel)`, `cos(p, mode, fuel)` | `Some` of sin x or cos x rounded to `p` bits (`specs.SinValue`, `specs.CosValue`), as MPFR's `mpfr_sin` and `mpfr_cos`, or `None`, never a wrong digit (#1449). MPFR's special values: NaN for NaN and ±∞, sin(±0) = ±0, cos(±0) = 1. A finite `x = ±a/d` goes by Ziv's strategy. π's brackets at about the working precision past x's exponent give k, the nearest multiple of π/2, and the bracket of `r = a/d - k·π/2` (`trig_reduce`). |r|'s bracket is bounded outward by `c1/2^w` and `c2/2^w` (`red_bounds`; for k = 0 it is exact and is its own bounds), and the series of sin or cos at those ends, by the quadrant, bracket the magnitude (`quad_bracket`, `quad_sign`). An interval that the bracket puts it strictly inside (`br_decide`, shared with `atan`) gives the value, with the quadrant's sign and, for sin, x's. `None` for now for an x of exponent above 2^12 or below -2^14. The series is summed exactly, so the time grows as about p^3: at 64 bits about 1 ms, at 384 about 50 ms, at 1024 about 0.8 s. |
| `tan(p, mode, fuel)` | `Some` of tan x rounded to `p` bits (`specs.TanValue`), as MPFR's `mpfr_tan`, or `None`, never a wrong digit (#1449). MPFR's special values: NaN for NaN and ±∞, tan(±0) = ±0. A finite x is reduced as for `sin`, to k and |r| in `[c1/2^w, c2/2^w]`. tan(kπ/2 + r) is tan r for even k and -cot r for odd k, and on (0, 1] tan rises and cot falls, so quotients of the sin and cos series at the two ends bracket the magnitude (`tan_quot`), joined into one bracket (`qt_bracket`). `br_decide` scales the denominator for a value above 2 (cot of a small r), so the same decision serves. `None` for now for an x of exponent above 2^12 or below -2^14. It sums four series where `sin` sums two, so it takes about 4 times as long: at 64 bits about 2 ms, at 384 about 0.2 s. |
| `pow10_bounds(e, w)` | `(lo, hi, k)` with `lo·2^k ≤ 10^e ≤ hi·2^k` and `hi < 2^(w+1)`, by squaring with each bound rounded outward to `w` bits (#253). How close they are isn't claimed: a caller checks that they decide what it needs. |
| `mul(other, p, mode)` | `specs.mul_value`, MPFR's `mpfr_mul`: NaN with a NaN or for `0 × ∞`; infinities and zeros take the signs' exclusive or; otherwise the exact product `m1·m2 × 2^(e1 - p1 + e2 - p2)` rounded. The result has the given precision, not the operands'. |
| `add(other, p, mode)`, `sub(other, p, mode)` | `specs.add_value`, MPFR's `mpfr_add` (`sub` adds `neg_big` of `other`): NaN with a NaN or for `∞ - ∞`; an infinity with an infinity; a zero's partner rounded to `p`; zeros of one sign keep it. Otherwise `specs.sum_value`: both operands at the lower exponent, added or subtracted by sign, and rounded; an exact zero is `-0` under `Down` and `+0` otherwise. |
| `div(other, p, mode)` | `specs.div_value`, MPFR's `mpfr_div`: NaN with a NaN, for `0/0` and `∞/∞`; an infinity for `∞/x` and `x/0`; a zero for `0/x` and `x/∞`; each signed by the signs' exclusive or. Otherwise `specs.ratio_value`: the quotient `p + 2 + width b` bits further, doubled, with a sticky bit for a remainder, rounded. |
| `fma(y, z, p, mode)` | `specs.fma_value`, MPFR's `mpfr_fma`: `x·y + z` rounded once. NaN with a NaN, for `∞ · 0`, and for an infinite product plus the opposite infinity; a zero product adds as `add` adds a zero; otherwise the exact product `m1·m2 × 2^(x1 + x2)` and `z` are summed as `sum_value` sums, so a far smaller `z` keeps only its sticky part. |
| `sqrt(p, mode)` | `specs.sqrt_value`, MPFR's `mpfr_sqrt`: NaN for a NaN and below zero; `√-0 = -0`, `√∞ = ∞`. Otherwise `specs.root_value`: the exponent split as `j + 2h`, the integer root (`nat`'s `root`) of `m·2^(j + 2(p+2))`, doubled, with a sticky bit, rounded at `h - p - 3`. |
| `negate()` | `neg_big`, exactly, at the same precision |
| `ldexp(k, p, mode)` | `specs.ldexp_value`, MPFR's `mpfr_mul_2si`: `self × 2^k` rounded to `p` (exact unless it leaves the range). |
| `eq`, `lt`, `le`, `total_cmp` | IEEE's `==`, `<`, `<=` (`specs.eq_value`, `lt_value`, `le_value`: false with a NaN, `-0 == 0`), and a total order (`specs.total_cmp`: NaN above all and equal to itself, `-0` below `+0`). `specs.real_cmp` orders values exactly; the code compares MPFR exponents first (`mag-above`), and aligns mantissas only at one exponent. |
| `to_bigint(mode)` | `specs.to_int_value`: the value rounded to an integer by `mode` (truncation is `ToZero`, the floor `Down`, the ceiling `Up`): exact for `k ≥ 0`, otherwise the mantissa rounded at `2^-k` by `Nat::round_at`. `None` for NaN and the infinities, and past a binary exponent of 2^32. |
| `precision()` | the value's precision |
| `parts()` | the value's class, sign, mantissa and exponent, proved to be what `specs.as_big` makes its value of, in the canonical form (`specs.Canonical`): how another crate reads a value (#778) |
| `class()`, `is_negative()`, `mantissa()`, `exponent()` | the representation, including the sign of a NaN (#3602) |


Every operation in #97's list is done. Text is [`numtext`](../../util/numtext)'s (#778).

## Semantics (`specs/Lib.antt`)

- **Modes.** `Mode` is MPFR's five: `Nearest` (ties to even), `ToZero`, `FromZero`, `Up`, `Down`.
  `specs.magnitude_mode` maps each, given the sign, to a rounding of the magnitude (`Up` on a negative
  number rounds its magnitude toward zero).
- **Rounding** (`round_exact mode p s n k`, for `± n × 2^k`): zero stays a signed zero; otherwise `n`
  is rounded to `p` bits (`nat`'s `round_value`), and its exponent is checked against the range:
  - **Overflow** (past `emax`): an infinity, or toward zero the largest finite value (`specs.overflow`).
  - **Underflow** (the exact value below `2^(emin - 1)`): zero or the least value by the mode; to
    nearest, below `2^(emin - 2)`, and exactly it (a tie, 0 is even), go to zero (`specs.underflow`).

- **Sums far apart.** When the exponents differ by more than `T = p + q + 2` (`q`, the smaller
  operand's precision), `add` doesn't build the exact sum: it moves the smaller operand up to the gap
  `T`, which rounds the same (`proofs/Round.antt`'s `far-sum` and `far-diff`, from `nat`'s
  `sticky-same`, `sticky-same-sub` and `round_value-shift`). So a sum costs `O(p + q)` bits whatever
  the exponents.

- **Quotients.** A ratio isn't an integer, so `ratio_value` rounds MPFR's way: with `K = p + 2 +
  width b`, the quotient `q` of `a·2^K / b` has at least `p + 2` bits, and the ratio lies strictly
  between `2q` and `2q + 2` when the division isn't exact. Every point where rounding to `p` bits
  changes is even there, so `2q + 1` rounds as the ratio does. `proofs/Round.antt`'s `ratio-exact`
  checks that an exact division rounds as its quotient. Square roots are rounded the same way
  (`root_value`), with `halves-even` and `halves-odd` matching Rust's truncated `k % 2` and `k / 2`
  with the spec's `modulo` and `floor_div`.

- **The exponential and the logarithm** (#1449): `exp`, `log` and `const_log2`. Neither has a rational
  value to round, so the spec states one textbook fact: the Taylor brackets of `e^z` for a rational
  `z ≥ 0`, `L_n(z) ≤ e^z ≤ L_n(z) + z^n/n!` when `2z ≤ n + 1`. The real value enters only as the cut
  these brackets make. `e^y` is `(e^z)^(2^j)` at `z = y/2^j`, so the brackets raised to `2^j` bound it
  too. The spec fixes `j` by the size of `y` (`exp_level`), which puts `z` below 1/2.
  - `ExpAbove` and `ExpBelow` say that a bracket shows `e^(±a/d)` above or below a ratio.
  - `ExpValue` rounds the midpoint of any interval `(n, n+1)·2^E` that the cut puts `e^x` strictly
    inside, with `n` of at least `p + 1` bits, as for quotients. `LogValue` does the same with `x`
    between the exponentials of the interval's ends.
  - `lemmas/Exp.antt` proves the cut consistent: every lower bracket is at most every upper one
    (`exp-cut`), so a certified interval of one width is the only one (`exp-in-unique`).

- **The arctangent, π, the sine, the cosine and the tangent** (#1449): `const_pi`, `atan`, `sin`, `cos` and `tan`. For a rational `z = a/b` in `[0, 1]`, the spec states
  that the alternating series of `atan z` brackets it: a partial sum that ends on a subtracted term is
  at most `atan z`, and one that ends on an added term at least it. Level `n` sums the terms up to
  `z^(4n+3)` as `(atan_pos - atan_neg)/atan_den`; adding back the last term (`atan_last`) gives the upper
  bracket. Each comparison is written with its subtractions moved across, so no truncated subtraction
  appears.
  - π is Machin's `16·atan(1/5) - 4·atan(1/239)`. `PiAbove` and `PiBelow` say that its brackets, at a
    level of each series, show π above or below a ratio. `PiValue` rounds the midpoint of any interval
    `(n, n+1)·2^E` that they put π strictly inside, as `ExpValue` does.
  - `lemmas/Atan.antt` proves the cut consistent. For `a ≤ b` the lower brackets grow with the level
    and the upper ones shrink, so every lower bracket is at most every upper one
    (`atan-low-le-high`). Hence nothing is shown both below π and above it (`pi-cut`), and a certified
    interval of one width is the only one (`pi-in-unique`).
  - A bracket (`Br`) is a pair of differences over one denominator, with sums (`br_add`), negation
    (`br_neg`) and halves (`br_half`). The arctangent of any `a/d > 0` is one made from the series'
    brackets (`atan_any_br`): the series itself up to 1/2, the addition formula `atan(1/2) + atan(w)` up
    to 1, and `π/2 - atan(1/z)` beyond, so that every series runs at `z ≤ 1/2`. `AtanAbove` and
    `AtanBelow` say that it shows `atan(a/d)` above or below a ratio, and `AtanValue` rounds as
    `PiValue` does, with x's sign. The bracket operations keep the order (`br-add-le`, `br-neg-le`,
    `br-half-le`), so `atan-cut` and `atan-in-unique` hold.
  - sin and cos of `z = c/e` in `(0, 1]` have alternating Taylor series with falling terms, so the
    partial sums bracket them (`trig_br`, one recursion for both). For any `a/d > 0`, a quadrant k and
    π's brackets bracket `r = a/d - k·π/2` (`red_br`), negated when r is below zero (σ); `RedIn` says
    that |r| lies in `[c1/e, c2/e]` within `(0, 1]`. sin is increasing and cos decreasing there, so the
    magnitude of sin(a/d) or cos(a/d), which is sin |r| or cos |r| by the quadrant `(k + g) mod 4`, has
    the bracket `quad_br`, and the sign `quad_neg`. `TrigAbove` and `TrigBelow` say it is shown above or
    below a ratio, and `SinValue` and `CosValue` round as `AtanValue` does. `lemmas/Trig.antt` proves
    each series' bracket ordered (`trig_br-le`, `trig-cut`). That the brackets at different reductions
    and levels agree rests on the facts above about sin and cos, and is checked against MPFR by the
    difftest.
  - tan(a/d) is tan r for even k and -cot r for odd k (sign `tan_neg`). With |r| in `[c1/e, c2/e]`, its
    magnitude lies between quotients of the series' brackets: a lower bound over an upper one at one
    end (`br_over`), and an upper bound over a lower one at the other (`br_under`), chosen by k's parity
    (`tan_lo`, `tan_hi`). A quotient is `(np - nn)/(dp - dn)` (`Qt`), and `QtAbove` and `QtBelow`
    compare it with a ratio with both subtractions moved across. `TanAbove`, `TanBelow` and `TanValue`
    follow `TrigAbove`, `TrigBelow` and `SinValue`.

## Representation

`BigFloat { precision, class, negative, mantissa, exponent }`, with the invariant
`specs.Canonical`: a finite value's mantissa has exactly `precision` bits and its exponent is in
range. The model is `mp precision (specs.as_big class negative mantissa exponent)`.

## How it is checked

- **Tests** (`src/tests.rt`, #1189): exact arithmetic (each operation, `fma` and `ldexp` included),
  rounding to an integer in each mode (ties to even), 1/3 rounded down below rounded up, √2 squared,
  a result's precision, and NaN, infinity and the two zeros.
- **Proofs:** `from_exact`, which every operation calls, is proved to be `round_exact`, part by part
  (`overflowed`, `underflowed`, `is_power`, `normalized`), with `proofs/Round.antt` and `nat`'s
  exported `round_value-wide`.
- **Past the range** (`lemmas/Range.antt`, #1572, exported as `specs.Lemmas.Range`): `round_exact` is
  `overflow` when the exact value's exponent is past `emax` (rounding only widens it), and `underflow`
  of a value below `2^(emin - 2)` when the exact value is below `2^(emin - 2)` (rounding adds one bit at
  most, `round_value-narrow`), the same at every such exponent (`underflow-far`). A decimal past `2^62`
  overflows (`10^e ≥ 8^e`), and below `-2^62` underflows when its digits have at most `2^63` bits.
  `from_decimal_ziv` and `from_binary` answer past their exponents by these, and a test checks them
  against `from_exact` just past the range, in each mode and sign.
- **Ziv's strategy** (`proofs/Ziv.antt`, #253): `pow10_bounds` is proved to bound `10^e` at every step
  (squaring, a factor of 10 for a one bit, bits dropped down from the lower bound and up from the upper);
  how close the bounds stay is not claimed, since `ziv_decimal` checks it before it answers. A test
  checks that it gives what `from_decimal` gives for the same number written with its exponent inside
  the limit, in each mode, and the difftest's `decz` compares it with MPFR at exponents up to `2^63`.
  `pow10_bounds` is public, and the lemmas that carry its bounds over to a quotient (`div-strict`,
  `up-bounds`, `down-bounds`) are exported as `specs.Lemmas.Bounds`: numtext's `to_text` uses them
  past the exact scales.
- **Planted bugs:** six were refused (the exponent off by one, overflow's largest value, underflow's
  tie, `Up` and `Down` swapped, the width off by one, zero's sign), and nine in `add` and `sub` (the
  gap `T` two short, `<` for `≤` at the gap, both exact zeros' signs, the larger magnitude's sign, an
  infinity's sign, a zero's partner's sign, the wrong operand's precision, `negate` keeping the sign), and seven in `div` (the shift two short, no sticky bit, the sticky
  bit reversed, the exponent off by one, `0/0` as a zero, `x/0`'s sign, `x/∞`'s sign), and seven in `sqrt` (the parity reversed, the shift one short, no
  sticky bit, the exponent off by one, `√-0`'s sign, a negative's root, `√-∞`), and seven in `fma` (`∞ · 0` as an infinity, `∞ - ∞` kept, the zero-product's exponent off
  by one, the order test moved, the product's precision short, a zero sum's sign, `z`'s infinity
  taking the product's sign); a false `sum-swap` was refused too.
- **Against a reference:** the differential test's driver, [`tests/drivers/bigfloat`](../../../tests/drivers/bigfloat),
  compares each operation with MPFR on generated and chosen cases; its README lists them.
- **Speed:** [`bench`](bench) times `exp`, `log` and `const_log2` by precision, against a kept baseline
  (#2152). Times are not tested.

## Pitfalls

- **MPFR's exponent is `e` in `0.m × 2^e`;** the exponent of `1.m × 2^e'` is one less.
- **Exponent sums need `i128`:** `emax + emax` overflows `i64`.
- **Precisions are below `2^62`** (a requirement, and part of `Canonical`), so that `p + q + 2`
  fits a shift; MPFR's own limit is far lower.
