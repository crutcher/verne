# nat_testing: generators of Nats, and Nat's laws, for tests

Generators of [`Nat`](..)s and the shifts their operations take, as [`check`](../../../rattle/check)`::Gen`s,
for the laws of `nat` and of the crates built on it ([`crates/math/nat/laws`](../laws),
[`crates/math/bigint/laws`](../../bigint/laws)); and `laws`, the laws of `Nat`'s operations as `check`
properties, which [`crates/math/nat/laws`](../laws) tests and [`nat_fuzz`](../fuzz) runs for longer. difftest's generators ([`tools/typescript/lib/difftest_gens/common.ts`](../../../../tools/typescript/lib/difftest_gens/common.ts)) draw
the same distributions (`genNat`, `genShift`) from their own stream, so a law and the comparison with
the reference test the same kinds of numbers.

**Use it when** a law or test needs `Nat`s, or bit indices and shifts, biased to the edges of limbs; or to
run `Nat`'s laws, by their structs, in a test or a fuzz binary.

**Not for** signed integers on their own: `crates/math/bigint/laws` draws a sign, then a magnitude from
`nats()`.

## What it offers

```rust
let a = nats().draw(c);
let k = shifts().draw(c);          // k ≤ 400
let pair = (nats(), nats()).draw(c);
```

| Item | Gives | Contract (`gives`) |
|---|---|---|
| `nats()` | a `Nat` of about `AVERAGE_LIMBS` (3) limbs, or one time in `LONG_ONE_IN` (8) about `LONG_AVERAGE_LIMBS` (20), and never more than `MAX_LIMBS` (64); each limb an edge value about half the time (`check::any_word`). Often 0. | none (`⊤`) |
| `shifts()` | a number up to 400 half the time, and otherwise `64m - 1`, `64m` or `64m + 1` for `m` up to 5 (0, 1, 63, 64, 65, 127, ... 321) | `k ≤ 400` |

The four constants are public, so that `tools/typescript/src/difftest_gens.test.ts` can read them.

### `laws`: Nat's laws as properties

One public unit struct a law, each a `check::Property` that draws from `nats()` and `shifts()`, writes what it
drew with `note!`, and checks with `verify_that_why!`. The list, by area, is in
[`crates/math/nat/laws`'s README](../laws/README.md#what-it-checks).

```rust
use nat_testing::laws::{AddsBack, Distributes};
check_all_pure!(log, Config { cases: 500, seed: 1 }; AddsBack, Distributes);
```

`laws::Shifts` (a law of shifts) and the generator struct `Shifts` share a name: import the law by its path.

## How it is checked

- **Tests** (`src/tests.rt`, #1189): replayed choices draw zero, a shift as drawn and one at a limb's
  edge; as a property, every `Nat` has at most `MAX_LIMBS` limbs; over 300 draws, a shift at a limb's
  edge and a long number both come up (the bound k ≤ 400 is proved by `gives`).
- **Proofs:** the crate is `#![total]` and `#![never_panics]` (`nats()`' loop stops at 64 limbs), with
  `shifts()`'s `k ≤ 400`.
- **Matched with difftest:** `tools/typescript/src/difftest_gens.test.ts` reads the four constants
  from `src/lib.rt` and checks that difftest's `genNat` uses the same ones.
- **`laws`:** proved to end and never to panic; what each law says of `nat` is tested by
  `crates/math/nat/laws` (500 cases each) and run for longer by `nat_fuzz`.
- **Through its users:** the laws of `nat` and `bigint` draw from it.

## Pitfalls

- **A change to the mix is a change in two places.** Change `genNat` in
  `tools/typescript/lib/difftest_gens/common.ts` with the constants here, or the test fails.
  `shifts()` and `genShift` are the same mix too, but no test checks that: keep them in step by hand.
