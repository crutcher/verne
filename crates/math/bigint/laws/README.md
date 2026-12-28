# laws: the laws of bigint's `BigInt`, as property tests

This package checks the laws of [`bigint`](../README.md)'s operations, stated in
[`bigint_testing`](../testing/README.md)'s `laws` as [`check`](../../../rattle/check/README.md) properties (#1715), so that
[`bigint_fuzz`](../fuzz/README.md) runs the same ones for longer. Each is checked with [`expect`](../../../rattle/expect/README.md)'s matchers on the
integers themselves: `BigInt` has `PartialEq` and `Show`, so a failure shows both values in decimal.
Like [`nat`'s laws](../../nat/laws/README.md), it is a crate of tests only.
`bigint` has no tests of its own beside these.

## What it checks

`BigInt`'s operations, on integers drawn by `bigint_testing::ints()`: a sign and then a `Nat` from `nat_testing::nats()`: a
few limbs, now and then many, each limb an edge value about half the time.

- **Ring:** `(a + b) - b == a`, `a - b == a + (-b)`; `+` and `*` commute, and `*` distributes.
- **Sign:** `-(-a) == a`, `a + (-a) == 0`, and zero is never negative.
- **Order:** exactly one of `<`, `==`, `>`, and `a < b` just when `a - b` is negative.
- **Division:** for truncating, floor and ceiling division, `q * d + r == a` with `|r| < |d|`; `rem`
  has `a`'s sign and `modulo` has `d`'s; `fld <= div <= cld`, at most a step apart.
- **Powers and shifts:** `(a << k) >> k == a`, `a >> k == fld(a, 2^k)`, `a^(e+f) == a^e * a^f`, and
  `gcd` divides both.
- **Bits:** two's complement agrees with arithmetic (`~a == -a - 1`, and the `and`/`or`/`xor`
  identities).
- **Conversions:** `u64`, `i64`, `u128` and `i128` round trip; text round trips in bases 2 to 62,
  with a leading `+` read the same.
- **Counts** (#2001): `sign(a) * |a| == a`; exactly one of `iseven` and `isodd`, as `a rem 2` says;
  `ispow2(2^k)` and not `ispow2(3 * 2^k)`, and an `ispow2` integer has one bit set; `count_ones` and
  `count_zeros` count the integer or its complement, whichever isn't negative; `trailing_ones` is the
  complement's `trailing_zeros`.
- **Roots** (#2001): `isqrt(a)` is `r` with `r² ≤ a < (r + 1)²`, or none for a negative `a`; `lcm` is
  never negative, `|a|` and `|b|` divide it, and `lcm * gcd == |a * b|`.
- **Bezout** (#2001): `gcdx(a, b) = (g, s, t)` has `g == gcd(a, b)` and `s·a + t·b == g`; `s` is `a`'s
  sign and `t` is 0 when `b` is 0, and otherwise `2·s`, its sign taken off, lies in `(-|b|/g, |b|/g]`.
- **Inverse** (#2001): `invmod(n, m)` is `z` with `m` dividing `n·z - 1`, in `[0, m)` or `(m, 0]` by
  `m`'s sign, just when `m` isn't 0 and `gcd(n, m) == 1`; otherwise none.
- **PowerMod** (#2001): `powermod(x, p, m)` lies in `[0, m)` or `(m, 0]` by `m`'s sign, and `m` divides
  `r - x^p`, or `r·x^(-p) - 1` for `p < 0`; none just when `m` is 0 or `p < 0` and `gcd(x, m) != 1`.
- **Binomials** (#2001): `(n + 1)! = n!·(n + 1)`, `0! = 1`, none for a negative `n`; Pascal's rule for
  every integer `n`, `C(n, 0) = 1`, 0 for a negative `k`, and `(-1)^k·C(k - n - 1, k)` for a negative `n`.
- **Digits** (#2001): `ndigits0z(0, b) == 0`, and for `x != 0` one more than for `x ÷ b` in a positive base
  or `cld(x, b)` in a negative one; in a positive base `b^(d-1) <= |x| < b^d`; none for a base in `[-1, 1]`;
  `ndigits` is `max(pad, ndigits0z)`.
- **Compare** (#2001): `cmp`/`==` with `i64` and `u64` agree with the order; with a float, a whole one
  compares as its integer, a fractional one is never equal, NaN and `+∞` give `-1`, `-∞` gives `1`.
- **Floats:** `to_f64` is exact below 2^53, flips only the sign bit on negation and keeps order;
  `floor_f64 <= trunc_f64 <= ceil_f64`, a step apart at most, `round_f64` is one of them, and
  `from_f64` has a value just when the float is whole.

## Running it

```
bazel test //crates/math/bigint/laws:laws_test
```

`laws` runs every property with `check_all_pure!` on `testkit`'s runner at 500 cases, seed 1, so a run is reproducible. A
failure prints `property NAME fails (seed 1, case K)`, the shrunk choices, the
`check_kept_pure` call that keeps that stream as a regression, the values `note!` drew, and the `verify_that_why!` that
failed with both sides.

## How it is checked

- **Tests only.** The properties live in `bigint_testing`; this crate has one test, which runs them all, and no specs of its own.
- **Mutation testing:** `bun tools/typescript/src/mutants.ts bigint` runs every test under `crates/math/bigint`, these laws
  included, against each mutant of `bigint`.
- **Against a reference:** the differential test's driver ([`tests/drivers/bigint`](../../../../tests/drivers/bigint)) compares the same operations with a reference implementation.
