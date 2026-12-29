# nat: naturals of any size

`Nat` is a natural number of any size, held as limbs of 64 bits, the lowest first. Its model is `ℕ`:
each operation's contract is the mathematical function on `self.now` (`Prim.Native.Nat`'s `+`, `/`,
`^`, `native.Bits`' `test_bit`, `native.Gcd`'s `gcd`), so a caller's proofs never see limbs. It is
the magnitude under [`BigInt`](../bigint), and will be under `BigFloat` (#97).

**Use it when** you need a natural number past `u128`, or the magnitude of a signed or floating type
built on it.

**Not for** signed integers (use [`BigInt`](../bigint)), or for proofs about limbs from another
crate: the limb lemmas in `proofs/` are the crate's own until a second crate needs them (#118).

## The surface

Every function is total and proved. A `requires` is the only way an operation can be refused.

- **Making and reading**

  | Operation | Contract (on the models) |
  |---|---|
  | `zero()`, `from_u64(x)`, `from_u128(x)` | `0`, `x`, `x` |
  | `from_limbs(limbs)`, `to_limbs()` | `specs.value limbs`, the lowest limb first; `to_limbs` gives limbs with no top 0 (`specs.Trimmed`) |
  | `to_u64()`, `to_u128()` | `Some self` if it is below `2^64` (`2^128`), and `None` otherwise |
  | `clone`, `is_zero` | `self`, `eqb self 0` |

- **Comparison:** `less` and `equal` (`ltb`, `eqb`), and `PartialEq`, `Eq`, `PartialOrd` and `Ord`
  (`cmp.nat_cmp`, with the traits' laws from facts' `Order`, `nat_ord`). `Show` writes decimal.

- **Arithmetic**

  | Operation | Contract |
  |---|---|
  | `add`, `mul`, `pow(e)` | `self + other`, `self * other`, `self ^ e`. `mul` is long multiplication in place: each limb of `other` adds its row into one vector, a multiply and an add a limb (#122). From 128 limbs in both factors, it is Karatsuba's method: three products of half the size in place of four |
  | `sub` | `self - other`, which requires `other ≤ self` |
  | `mul_small_add(f, t)` | `self * f + t`, for a word `f` and `t` |
  | `divrem(d)`, `divrem_small(d)` | `(self / d, self % d)`, which requires `0 < d`. `divrem` is long division a word at a time, normalized as in Knuth's algorithm D (#122) |
  | `gcd` | `gcd self other` |
  | `isqrt` | `specs.root self`: the `r` with `r * r ≤ self < (r + 1) * (r + 1)`; by Newton's method from a power of 2 above the root (#122) |

- **Bits**

  | Operation | Contract |
  |---|---|
  | `shl(k)`, `shr(k)`, `low_bits(k)` | `self * 2^k`, `self / 2^k`, `self % 2^k` |
  | `test_bit(k)`, `set_bit(k)` | `test_bit self k`, `bit_or self (2^k)` |
  | `and`, `or`, `xor`, `and_not` | `bit_and`, `bit_or`, `bit_xor`, and `self - bit_and self other` (the bits of `self` that `other` lacks) |
  | `bit_length` | the `w` with `self < 2^w`, and `2^(w-1) ≤ self` when `w > 0` |
  | `trailing_zeros` | the place of the lowest set bit (`IsLowestOne`), or `None` for 0 |
  | `popcount` | `count_ones self self`, the number of ones |

- **Text:** `to_text(base)` writes the number as GMP's `mpz_get_str` does, for bases 2 to 62, in
  [`show`](../../rattle/show)'s digit alphabet: most significant first, no leading 0, and `0` for 0. Its contract
  is that reading it back gives the number (`specs.read base result ≡ Some self`). `from_text(text,
  base)` is `specs.read base text`: one digit or more and nothing else, or `None` for empty text or a character
  that isn't a digit below the base. Up to base 36, letters read in either case. Under these are
  `to_digits(base)`, the digit values in a base from 2 to 256 with no leading 0
  (`specs.of_digits`, `specs.AllBelow`, `specs.Leading`; 0 has none), and `from_digits(digits, base)`.
  Both go a word of digits at a time (#122): `to_digits` divides by the largest power of the base that
  fits a word (`10^19` in decimal) and splits each remainder, and `from_digits` gathers digits into a
  word before it multiplies.
  `Show` writes `to_text(10)`.

- **Floats:** `to_f64()` is `of_int binary64 (pos self)`, RattleIeee's IEEE rounding of the integer:
  nearest with ties to even, and `Inf` past the largest float.
  `to_f64_bits(negative)` gives the bit pattern with a sign, which `BigInt` uses; its contract is
  `of_bits binary64 result ≡ round binary64 negative self 1`. `lemmas/Ieee.antt` holds the proof:
  RattleIeee's `round` of an integer is `round_to`'s `NearestEven` quotient, and each of the four
  cases (zero, fewer than 53 bits, more, and past the largest float) builds that float's pattern.
  `ratio_to_f64_bits(den, negative)` does the same for the ratio `self / den` (`den` nonzero):
  `of_bits binary64 result ≡ round binary64 negative self den`, the nearest float with subnormals,
  rounded once. A decimal literal's exact value goes through it (#305). The code follows `round`
  step by step: `self * 2^1074 / den`, cut to 53 bits at `k`, divided by `den * 2^k`, rounded by twice the
  remainder; the pattern is `sign + (k * 2^52 + q)`, which `facts`'s `of_bits-units` reads for a
  subnormal, a normal value and a carry alike. `proofs/Ratio.antt` answers its goals.

- **Rounding:** `round_to(p, mode)` keeps the top `p` bits under a `Rounding` mode (`ToZero`,
  `AwayFromZero`, `NearestEven`, `NearestAway`): it returns `(m, s, exact)` with `m * 2^s` the rounded
  value (`specs.round_value`), `m < 2^p`, and `exact` when nothing was lost. It is what a float of `p`
  bits keeps. A mode is about magnitudes: a signed caller maps its own, so that rounding down is
  `ToZero` for a positive number and `AwayFromZero` for a negative one.
  `round_at(d, mode)` rounds at a fixed place instead: `self / 2^d` rounded (`specs.rounded`), as a
  format with a smallest unit needs (binary64's subnormals). It builds no power above `self`, so `d`
  may be far past `self`'s width.

## Representation

`Nat { limbs: Vec<u64> }`, the lowest first, with the invariant that the top limb isn't 0
(`specs.Trimmed`), so each number has just one list of limbs and 0 has none. The model is
`specs.value limbs`, which is core's `value_below` over all the limbs.

## Proofs

`proofs/` holds the crate's lemmas, grouped by what they are about:

| File | What it proves |
|---|---|
| `Limbs.antt` | Values of limb lists: pushing, taking, extending, and that more limbs make a larger number (`shorter-less`, `long-at-least`) |
| `Bits.antt` | Limbs as bits: a limb of a value, logic on limbs, counting ones |
| `Digits.antt` | Digit lists and their values, and a word of digits at a time (`chunk-step`, `digit-push`, `rest-below`) |
| `Round.antt` | Rounding: `log2-unique`, `round-core`, and the cases that carry into a new bit |
| `Mul.antt` | Long multiplication in place: writing one limb (`value-set`), weights adding as exponents (`weight-add`), a row's step (`row-step`), and a limb past a number's weight being 0 (`zero-at-weight`). Karatsuba's method: a number as its halves (`value-halves`), the middle product (`karatsuba`), and the halves' sums having at most one limb more (`short-sum`), which makes the recursion end |
| `Newton.antt` | The integer square root by Newton's method: a step is never below the root (`newton-above`, from `amgm`), it stops falling only at the root (`newton-stops`), and the start is above it (`start-square`) |
| `Invariants.antt` | Each loop's invariant |
| `Impls.antt` | The comparison traits' laws |
| `Lib.antt` | The answers to the goals the default tactic leaves |

`lemmas/` holds what other crates import, as `Rattle.nat.specs.Lemmas.*`:

| File | What it proves |
|---|---|
| `Widths.antt` | `log2` and `width` fixed by their bounds (`log2-unique`, `width-of-bounds`, `width-bounds`), `width` as RattleIeee's `size` (`width-size`), `width-shift`, `rounded-le`; rounding off bits: `round_value-wide`, `round_value-same`, `round_value-shift` (rounding commutes with `× 2^j`), and the sticky lemmas for sums far apart (`sticky-same`, `sticky-same-sub`, `sum-width`, `sub-same-width`, `sum-not-power`, `sub-not-power`) |
| `Roots.antt` | `specs.root`, the integer square root (by fuel, two bits a step): `root-bounds`, `root-unique`, `square-le` |
| `Ieee.antt` | IEEE's rounding in `nat`'s terms: `round-int` (IEEE's `round` of an integer is `rounded NearestEven`'s quotient), `round-int-small`, and the four cases of an integer's float pattern (`float-zero`, `float-small`, `float-large`, `float-over`); a ratio's: `ratio_cut` and `ratio_rounded` (what `round` computes for `num / den`), `round-ratio`, the bounds `ratio-top`, `ratio-low` and `ratio-over`, and its pattern (`float-ratio`, `float-ratio-over`) |

General facts about `ℕ`, bits, lists and binary64 go to [`facts`](../../rattle/facts), not here. Search before proving
one: `bun tools/typescript/src/lemmas.ts`.

## How it is checked

- **Proofs:** every contract is proved, and the build checks each one.
- **Mutation testing:** `bun tools/typescript/src/mutants.ts nat --all`; the survivors that mean the same as the original
  are listed, with why, in `tests/mutants/nat.txt`.
- **Against a reference:** the differential test's driver, [`tests/drivers/nat`](../../../tests/drivers/nat),
  compares each operation with a reference implementation on naturals biased to limb edges.
- **Laws:** `nat_testing::laws` states them as `check` properties, and `crates/math/nat/laws` tests them: subtraction undoes addition,
  multiplication distributes, division and remainder rebuild the number, roots, gcds, digits,
  rounding and the rest.

## Pitfalls

- **`sub` requires `other ≤ self`.** There is no saturating form: compare first (`less`), as `BigInt`
  does.
- **`to_digits` gives digit values, not characters,** and `0` has none: for text, use `to_text`.
- **`from_text` reads no sign, space or `_`,** which some readers accept around the digits.
- **`trailing_zeros` and `bit_length` return `u128`,** since a number can have more than `2^64` bits in
  the model, even if not in memory.
- **`round_to` requires `0 < p`.**
