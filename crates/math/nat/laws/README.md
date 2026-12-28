# laws: the laws of nat's `Nat`, as property tests

This package checks the laws of [`nat`](../README.md)'s operations, which [`nat_testing`](../testing/README.md)'s
`laws` module states as [`check`](../../../rattle/check/README.md) properties, written with
[`expect`](../../../rattle/expect/README.md)'s `note!` and `verify_that_why!`, one public struct a law. They live
in `nat_testing`, the testing subcrate ([docs/CRATES.md](../../../../docs/CRATES.md#a-testing-subcrate)), so that this
test and [`nat_fuzz`](../fuzz/README.md), which runs the same laws for longer, share them. The package is apart
from `nat`, since `nat_testing` is built on `nat`, so as a test dependency of `nat` it would be a build cycle
([PITFALLS](../../../../docs/PITFALLS.md)).
`nat` has no tests of its own beside these.

## What it checks

`Nat`'s operations, on numbers that `nat_testing::nats()` draws: a few limbs, now and then many,
each limb an edge value about half the time (the same mix as difftest's `genNat`, in `tools/typescript/lib/difftest_gens/common.ts`).
Shifts and bit indices come from `shifts()` (at most 400).

- **Arithmetic:** `(a + b) - b == a`; `*` distributes over `+` and commutes; products past the
  Karatsuba cutoff (130 and 128 limbs and up) are the sums of their parts' products; `mul_small_add` is
  `a * f + t`; `pow` adds exponents, and `2^k` is `1 << k`.
- **Order:** exactly one of `<`, `==`, `>`, and the traits agree with `less` and `equal`.
- **Bits:** `or`, `and`, `and_not` and `xor` split sums and numbers; shifts move the bit length and
  trailing zeros by `k`; `shr` undoes `shl`; `low_bits`; `popcount`.
- **Division:** `divrem` and `divrem_small` rebuild the number with a remainder below the divisor,
  and agree on one-limb divisors; `gcd` divides both and scales; `isqrt` brackets its number.
- **Text and digits:** `to_digits`/`from_digits` round trip in bases 2 to 256, and `to_text`/
  `from_text` in bases 2 to 62; a letter's case doesn't matter up to base 36.
- **Rounding:** `round_to` in each of the four modes brackets the number, nearest modes are within
  half a unit, and an exact result is the same in every mode.

`finds_a_false_law` checks the checker: `a + b == a * b` must be found false and shrink to a stream
of at most 7 choices.

## Running it

```
bazel test //crates/math/nat/laws:laws_test
```

`laws` runs every property with `check_all_pure!` on `testkit`'s runner at 500 cases, seed 1, so a run is
reproducible. A failure prints `property NAME fails (seed 1, case K)`, the shrunk choices, the
`check_kept_pure` call that keeps that stream as a regression, the values `note!` drew, and the `verify_that_why!` that
failed with both sides.

## How it is checked

- **Tests only.** The crate has no specs of its own. The properties, in `nat_testing`, are proved there to end
  and never to panic, and what they say about `nat` is tested here.
- **Mutation testing:** `bun tools/typescript/src/mutants.ts nat` runs every test under `crates/math/nat`, these laws
  included, against each mutant of `nat`.
- **Against a reference:** the differential test's driver ([`tests/drivers/nat`](../../../../tests/drivers/nat))
  compares the same operations with a reference implementation, on the same distribution of numbers.
