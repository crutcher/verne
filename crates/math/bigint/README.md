# bigint: integers of any size

`BigInt` is a signed integer of any size, as a sign and a [`Nat`](../nat) magnitude.
Its model is `ℤ` as Rattle's own integer contracts have it (`RattleIntegers.Integer`: `pos`, `neg_ℤ`,
`+ℤ`, `ltb_ℤ`), so its contracts compose with those of `i64` and the other fixed-width integers. Each
operation's contract is the mathematical function.

**Use it when** you need exact integer arithmetic past `i128`.

**Not for** naturals, where [`Nat`](../nat) has more operations and no sign to keep, or for limbs: a
`BigInt`'s magnitude is a `Nat`, so it is built on `Nat`'s contracts, and its proofs never see limbs.

## The surface so far

| Operation | Contract (on the models) |
|---|---|
| `zero()`, `from_nat(n)`, `from_negated_nat(n)` | `pos 0`, `pos n`, `neg_ℤ (pos n)` |
| `clone`, `is_negative`, `magnitude` | `self`, `ltb_ℤ self (pos 0)`, `magnitude self` |
| `negate` | `neg_ℤ self` |
| `less`, `equal` | `ltb_ℤ self other`, `eqb_ℤ self other` |
| `PartialEq`, `Eq`, `PartialOrd`, `Ord` | ℤ's order (`int_cmp`), with the traits' laws from facts' `Order`, `int_ord` |
| `add`, `sub`, `mul` | `self +ℤ other`, `self -ℤ other`, `self *ℤ other` |
| `is_zero` | `eqb_ℤ self (pos 0)` |
| `divide(d, how)` | `(quotient_by how self d, remainder_by how self d)`, for `how` one of `Truncate`, `Floor` or `Ceiling`, and `d` not 0 |
| `div`, `rem` | `self /ℤ d` (truncated, Rust's `/`), and what is left, with `self`'s sign (Rust's `%`) |
| `div_floor`, `rem_floor` | the quotient rounded down (floored division), and what is left, with `d`'s sign |
| `div_ceil` | the quotient rounded up (ceiling division) |
| `pow(e)` | `power self e` (core's), so negative just when `self` is and `e` is odd |
| `gcd` | `pos (gcd (magnitude self) (magnitude other))`, never negative |
| `shl(k)`, `shr(k)` | `self *ℤ pos (2 ^ k)`, and `floor_div self (2 ^ k)`: shifts, the right one arithmetic, shifting in copies of the sign bit |
| `and`, `or`, `xor`, `not` | `specs.int_and` and the rest: and, or, exclusive or and not on two's complement, where `-(n + 1)` has the bits of `n` flipped and ones above without end. Each is a `Nat` operation on the magnitudes, chosen by the signs. `proofs/Bits.antt` proves that each acts on every bit (`specs.int_bit`) as its name says. |
| `from_i64`, `from_u64`, `from_i128`, `from_u128` | The integer itself (`pos x` for the unsigned ones) |
| `to_i64`, `to_i128` | `specs.within lo hi self`: `Some self` if it fits the type, and `None` otherwise |
| `to_u64`, `to_u128` | `specs.unsigned_within hi self`: `Some n` for `pos n` below `hi`, and `None` for a negative or larger integer |
| `to_text(base)` | GMP's `mpz_get_str`, bases 2 to 62: a `-` for a negative integer, then `Nat::to_text`'s digits. Its contract is that reading it back gives `self` (`specs.read_signed base result ≡ Some self`). |
| `from_text(text, base)` | `specs.read_signed base text`: a `-` or `+` or neither, then one digit or more; `None` for anything else |
| `to_f64` | `of_int binary64 self` (RattleIeee): nearest with ties to even, and `±Inf` past the largest float. Built by `Nat::to_f64_bits` on the magnitude. |
| `trunc_f64(x)` | `specs.truncated x`: the float's value rounded toward zero, or `None` for an infinity or a NaN. Read from the bit pattern's fields; `proofs/Floats.antt` proves each kind of pattern (normal, subnormal, special) against RattleIeee's `of_bits`. |
| `floor_f64(x)`, `ceil_f64(x)` | `specs.floored x`, `specs.ceiled x`: the float's value rounded down and up, the truncation stepped by one when the value has a fraction (`specs.fractional`) on that side |
| `from_f64(x)` | `specs.exact_int x`: the value if it is whole, and `None` otherwise |
| `round_f64(x)` | `specs.nearest_int x`: to the nearest integer with a tie to the even one (`nat`'s `round_up NearestEven` on the value's quotient and remainder) |
| `sign`, `abs` | `specs.sign_of self` (`-1`, `0` or `1`) and `pos (magnitude self)` (#2001) |
| `is_even`, `is_odd` | `eqb (magnitude self % 2) 0` and `… 1` |
| `is_pow2` | `specs.Pow2 self result`: `true` just when `self ≡ pos (2 ^ k)` for some `k` (core's `power_of_two_test`) |
| `count_ones`, `count_zeros` | `specs.ones_of`, `specs.zeros_of`: the ones of a number that isn't negative, the zeros of a negative one in two's complement (those of `~self`, whose magnitude is one less); `None` for the other sign, whose count is infinite |
| `trailing_zeros`, `trailing_ones` | `IsLowestOne result (magnitude self)` and `IsLowestOne result (specs.not_magnitude self)`: two's complement has the magnitude's trailing zeros, and its trailing ones are `~self`'s trailing zeros; `None` for 0 and for -1, which have no lowest one or zero |
| `isqrt` | `specs.isqrt_of self`: `Some (pos (root (magnitude self)))`, `⌊√self⌋` by `Nat::isqrt`, and `None` for a negative integer (#2001) |
| `lcm` | `pos (specs.lcm_of (magnitude self) (magnitude other))`: `a / gcd a b * b` on the magnitudes, never negative, and 0 when either is 0 |
| `gcdx` | `specs.Gcdx self other g s t`: `g` the gcd, `s·self + t·other = g`, and the least pair: `self`'s sign and 0 when `other` is 0, otherwise the `s` whose `2·s`, its sign taken off, lies in `(-B', B']` for `B'` the magnitude of `other` over `g` (by Euclid's extended algorithm, then moved by multiples of `B'`) |
| `invmod` | `specs.InvMod self m result`: `Some z`, a remainder with `m`'s sign (`specs.Residue`), where `m` divides `self·z - 1`; `None` when `m` is 0 or the two aren't coprime. Modulo ±1 it is 0 |
| `powermod` | `specs.PowMod self p m result`: `Some r`, a remainder with `m`'s sign, congruent modulo `m` to `self^p` (or, for `p < 0`, with `r·self^(-p)` congruent to 1: the power of the inverse); `None` when `m` is 0, or `p < 0` and `self` has no inverse. By squaring on remainders |
| `factorial` | `specs.factorial_int self`: `Some (pos (factorial_of (magnitude self)))`, and `None` for a negative integer |
| `binomial` | `specs.binomial_of self k`: `choose` (Pascal's rule) on the magnitudes; 0 for a negative `k`; for a negative `self`, `(-1)^k·C(k - self - 1, k)`. By the product `C(b + i + 1, i + 1) = C(b + i, i)·(b + i + 1) / (i + 1)`, exact at each step, over the shorter side, `C(n, k) = C(n, n - k)`: `min(k, n - k)` steps (#2222) |
| `ndigits0z`, `ndigits` | `specs.ndigits_of self base`: the steps of `specs.digit_step` from the magnitude to 0, `⌊a/c⌋` in a positive base, and in a negative base `x ↦ cld(x, base)` on the magnitude and sign; 0 for 0; `None` for a base in `[-1, 1]`. `ndigits` is at least `pad` (`specs.pad_digits`). The count is a `Nat` |
| `cmp_i64`, `cmp_u64`, `eq_i64`, `eq_u64` | `specs.sign_of (self - y)` and `eqb_ℤ self y`, exactly |
| `cmp_f64`, `eq_f64` | `specs.cmp_float self y`: the sign of `self·down e - (±m·up e)` for a finite float, so exact, with no rounding of `self`; `-1` for a NaN and `+∞`, `1` for `-∞`. `eq_f64` is `cmp_float = 0`, so never for a NaN. By `⌈y⌉` and `⌊y⌋` |

## Representation

`BigInt { negative, magnitude }`, with the invariant that zero is never negative, so each integer has
just one sign and magnitude. The model is `specs.signed negative magnitude`, which is `pos magnitude`
or `neg_ℤ (pos magnitude)`.

## How it is checked

- **Proofs:** every contract is proved, and the build checks each one.
- **Mutation testing:** `bun tools/typescript/src/mutants.ts bigint --all` kills every mutant.
- **Against a reference:** the differential test's driver, [`tests/drivers/bigint`](../../../tests/drivers/bigint), with signed operands biased to limb edges, compares each operation with a reference implementation.
- **Laws:** `bigint_testing` (`crates/math/bigint/testing`) states them as `check` properties, which `crates/math/bigint/laws` tests and `bigint_fuzz` (`crates/math/bigint/fuzz`) fuzzes, with `expect` matchers on the integers themselves. `BigInt` has `PartialEq` and `Show`, in decimal, so a failure shows both values.

## Pitfalls

- **`from_text` reads one sign and the digits, nothing else.** GMP's `mpz_set_str` also reads spaces
  between them, which this doesn't.
- **Division by zero is a precondition,** not an error value: a caller checks before it calls. `divrem` of `Nat` underneath rounds toward zero; `divide` steps the quotient's magnitude by one, and takes the remainder `|d| - r` to the other side, when the rounding is away from zero.

- **`from_negated_nat(0)` is zero, not negative.** The invariant keeps zero's sign positive, and every constructor goes through it.
- **`less` and `equal` stay beside the traits:** their contracts are `ltb_ℤ` and `eqb_ℤ`, which proofs about integers use directly; the traits' are `int_cmp`'s, for generic code and `<`, `==`.
