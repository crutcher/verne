# Numbers of any size: a survey of uses, and the design

The epic is #99. This page lists every expected user of big numbers before the crates are built, so that each layer is designed for all of them and not just its first user. The surface comes from Julia 1.13.5's own wrappers: `Base.GMP.MPZ`, `Base.GMP.MPQ` and the `Base` functions with `BigFloat` methods.

## Users

| User | Needs |
|---|---|
| `BigInt` (#96): what `Base.GMP.MPZ` wraps | `add`, `sub`, `mul`, `neg` and their `_ui`/`_si` forms. Division in three roundings: `tdiv` (truncate), `fdiv` (floor), `cdiv` (ceiling), each as `_q`, `_r` or `_qr`. `mul_2exp` and `fdiv_q_2exp`, which are shifts. `and`, `ior`, `xor` and `com` on two's complement. `gcd`, `gcdext`, `lcm`, `invert`, `powm`, `pow_ui`, `sqrt`, `fac_ui`, `bin_ui`. `popcount`, `scan0`, `scan1`, `tstbit`, `setbit`. `sizeinbase`. `get_str`/`set_str` in bases 2 to 62. `get_d`/`set_d`. `cmp`, `cmp_si`, `cmp_ui`, `cmp_d`. `export` and limb access, which `hash` and `digits` use. |
| `Rational{BigInt}` (`Base.GMP.MPQ`) | `gcd` and exact division to keep fractions canonical, plus `add`, `sub`, `mul`, `div` and `cmp`. |
| `BigFloat` (#97) | **Mantissas:** shifts, `mul`, division with a remainder, an integer square root, the length in bits, trailing zeros, and rounding to a precision in each rounding mode (with guard and sticky bits). **Values:** exact conversion to and from `BigInt`, `Float64` and decimal text. **Later:** `exp`, `log`, the trigonometric functions, `pow`, `hypot`, `cbrt` and `fma`, all correctly rounded. |
| Exact values of literals (#95) | Reading digits in bases 2, 8, 10 and 16, with `_` (`mul_small_add`). The length in bits, which decides `Int64`, `Int128` or `BigInt`. |
| `validate_tokens` (#92) | `m · 10^e` and `m · 2^e` compared with bounds: powers, shifts and comparison. |
| `Float64` and `Float32` (M4) | Correctly rounded conversion from a literal's exact `m × base^e`. That is the same rounding as `BigFloat`'s, at a precision of 53 or 24 bits. Printing the shortest text that reads back as the same float. |
| `Int128` and `UInt128` (M4) | Rattle's native `u128`, so no big numbers. |
| `hash`, `show` and `digits` | Limbs, and text in a base. |

## Layers

Each user sees only the outermost layer it needs. The shared parts underneath are internal.

1. **`Nat`** (`crates/math/nat`, #94): naturals as trimmed `u64` limbs, with the model `ℕ`. It is the magnitude of all the others. Its surface is the union of the needs above, on magnitudes:
   - **Arithmetic:** `add`, `sub`, `mul`, `mul_small_add`, `divrem`, `divrem_small`, `pow`, `isqrt` and `gcd`.
   - **Bits:** `bit_length`, `shl`, `shr`, `test_bit`, `set_bit`, `popcount`, `trailing_zeros`, `low_bits` (mod `2^k`), and `and`, `or`, `xor` and `and_not`.
     - Counts of bits (`bit_length`, `trailing_zeros`, `popcount`) are `u128`. A `Vec` has no proved bound on its length, so 64 bits for each limb can overflow a `u64`. Shift amounts and bit indices are `u64`.
     - The logic operations share one loop over limbs. Their proof goes bit by bit, through one lemma: bit `k` of a number is bit `k % 64` of limb `k / 64` (`proofs/Bits.antt`). The operations on `ℕ` are those of AnTT's `native.Bits`, and `and_not(a, b)` is `a - bit_and a b`.
     - `shl` is `mul_small_limbs` by `2^(k % 64)`, then a shift by whole limbs, so it reuses the proved carry chain. `shr` drops whole limbs, then divides by `2^(k % 64)` with `divrem_small`, which text in a base will share. `divrem_small` goes from the top limb down, through `u128`, and writes each quotient limb in place.
     - `divrem` by a `Nat` is the same long division, with each limb's step done a bit at a time (`limb_step`: double the remainder, bring down a bit, take the divisor away if it fits). Both share one invariant, `value (drop i out) · d + rem ≡ value (drop i a)`. It is `O(64 · n · m)`, and a faster step (Knuth's algorithm D) can replace `limb_step` without changing what it promises.
     - `pow` squares, with the invariant `result · base^k ≡ self^e`. `gcd` is Euclid's algorithm, with AnTT's `native.Gcd` as its spec and `gcd a b ≡ gcd b (a % b)` proved from the divisibility facts there (`proofs/Arith.antt`).
     - `isqrt` finds the root a bit at a time from limb `⌈n/2⌉` down, keeping `r² ≤ self < (r + 2^(64j+b))²`. It places each bit by a limb index and a bit within the limb, so no `u128` count of bits has to become a `u64` shift. It is cubic in the limbs, and Newton's method can replace it under the same contract.
     - `popcount` is specified as `count_ones n n`, the ones of `n` below bit `n`, which are all of them, so the spec doesn't mention limbs. The proof splits Rattle's `count_ones` at a limb (`count_ones-split`) and widens it past a number's width (`count_ones-wide`).
     - `to_digits(base)` (bases 2 to 256) divides by the base with `divrem_small`, pushing the digits least significant first, then reverses them. It promises the value (`of_digits`, big-endian), digits below the base, and no leading 0, so 0 has no digits. `from_digits` is Horner's rule on `mul_small_limbs`, and needs no precondition: a digit counts its value even when it isn't below the base, so checking digits is the text layer's job. The text layer is `to_text` and `from_text`, over `show`'s digit alphabet.
     - `round_to(p, mode)` keeps the top `p` bits under one of four magnitude modes (toward zero, away from zero, nearest with ties to even, nearest with ties away), as `(m, e, exact)` with `m · 2^e = round_value` and `e` as small as `m < 2^p` allows; a carry to `2^p` gives `2^(p-1)` with `e` one more. Its spec is in ℕ (`width`, `round_up`, `rounded`, `round_value`), and the code decides through `decide`, a spec over flags that `proofs/Round.antt` shows is `round_up`. A caller with a sign maps its modes to these. Julia's oracle for it is MPFR's rounding through `BigFloat`, except for ties away, which MPFR lacks.
   - **Comparison:** `less`, `equal`, and comparison with a word.
   - **Conversion:** to and from `u64` and `u128`, and from limbs.
   - **Text:** `to_digits` and `from_digits` in bases 2 to 256 (Julia's `string` and `parse` use 2 to 62).
   - **Rounding:** `round_to(n, p, mode)` keeps the top `p` bits under a rounding mode, and says how far it shifted and whether it was exact.
2. **Shared internal parts of `Nat`**, which none of its users see:
   - **Carry chains.** One proved pattern serves `add`, `sub`, `mul_small_add` and the shifts. Each walks limbs with a word of carry, and they share one set of lemmas on `value_below` (the limb lemmas in `proofs/Limbs.antt`, which would move into a limb library only once a second crate works on limbs (#118).
   - **`divrem_small`.** Text in a base and decimal conversion both use it.
   - **`round_to`.** It serves `BigFloat`, conversion to `Float64` and `Float32`, the values of float literals, and `validate_tokens`.
3. **`BigInt`** (`crates/math/bigint`, #96): a sign and a `Nat`, with the model `ℤ` of Rattle's own integer contracts (`RattleIntegers`), so its contracts compose with `i64`'s. It is built on `Nat`'s contracts, not on limbs, so it needs facts about `ℤ` (in `std.Int` and `RattleIntegers`), not a limb library (#118). Its first layer is arithmetic and comparison, proved by the default tactic case by case on the signs. The three division roundings come from `Nat.divrem` and an adjustment. Two's complement bit operations come from the magnitude operations, through the identity `-x = !(x - 1)`.
4. **`BigFloat`** (`crates/math/bigfloat`, #97): a sign, a `Nat` mantissa, an exponent, a precision and the special values. Every operation is the exact result passed through `round_to`.

## Tooling, from the start

- **Differential fuzzing** (T1, #100). One driver protocol serves every number crate: an operation per line, with operands in hex. Each operation is named in three tables that must agree: its operand kinds in its generators (`tools/typescript/lib/difftest_gens/`; `tools/python/difftest.py`'s until #1948), its Julia expression in `tools/julia/difftest/CRATE.jl` (so Julia's GMP and MPFR are the oracle), and the driver's dispatch. `tools/typescript/src/difftest_gens.test.ts` checks that they agree, and an operation that either side doesn't know stops the run. Generators favour edge cases, failures are shrunk, and each failure is kept as a regression test.
- **Proof tooling.** A tool reads a crate's `.dev` output and prints, for each open goal, its facts by name and a skeleton answer with its imports. The limb lemmas form a library that the number crates share.
