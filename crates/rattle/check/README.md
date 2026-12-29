# check: property-based testing

`check` tests a property of generated values in the style of Hypothesis: a test case is a stream
of choices, generators draw their values from it, and a failing case is shrunk by shrinking the
stream. No generator needs a shrinker of its own, and a shrunk case is always one that the
generators can make. Its design is in [docs/design/testing.md](../../../docs/design/testing.md).

**Use it when** a property should hold for many values: a law (`(a + b) - b == a`), a round trip
(`from_text(to_text(x)) == x`), or agreement between two ways of computing a thing. Pair it with
[`expect`](../expect)'s `verify_that_why!` and `note!`, so a failure says what was drawn, what was
expected and what was found.

**Not for** comparing with a reference implementation: that is a differential test, which can use the same model of choices in another language.

## Writing a property

```rust
use check::{check, edgy, vec_of, words, Choices, Config, Gen, Property};
use expect::{eq, note, verify_that_why};

struct AddsBack;

impl Property for AddsBack {
    fn holds(&self, c: &mut Choices, why: &mut Text) -> bool {
        let a = edgy(0, 1000).draw(c);
        let b = words(0, 1000).draw(c);
        note!(why, a, b);
        verify_that_why!(why, (a + b) - b, eq(a))
    }
}

#[test]
fn laws() -> u8 requires io { [] ≡ io.old } always io { ⊤ } {
    let mut recorder = Recorder::new();
    check(b"adds_back", &AddsBack, Config::new(), &mut recorder);
    recorder.finish()
}
```

A test of many properties is one call, each named by its struct:

```rust
#[test]
fn laws() -> u8 requires io { [] ≡ io.old } always io { ⊤ } {
    check_all_io!(Config { cases: 500, seed: 1 }; AddsBack, Distributes, Multiplies)
}
```

A failure prints the property's name, the seed and case, the shrunk choices, and what the property
wrote into `why` for the shrunk case (`shrunk_report`). It also prints the call that keeps the shrunk
stream as a regression, in house style: `check_kept_pure` in the runner's body (#1016), before the
property's other checks:

```rust
check_kept_pure(b"AddsBack", &AddsBack, &[&[0x0, 0x1, 0x1, 0x0]], log);
check_all_pure!(log, Config { cases: 500, seed: 1 }; AddsBack);
```

The call names the property by its name, which is its struct's under `check_all_pure!`. A long run with a
budget and a corpus is [`fuzz`](../fuzz)'s, which runs the same properties, and whose finds end in the same
call. It is built on `case_seed`, `shrink` and `push_stream`.

`check_kept` replays each kept case first, and every one must now pass. They live in the test's
source, so they are reviewed with it, and need no file to read.

## Modules

| Module | What it holds |
|---|---|
| `gens` | `Gen<T>`, generators as values, and the combinators. |
| the crate root | `Choices` (the stream), the generator functions `word`, `boolean`, `more`, `edgy_u64` and `bytes`, `Property`, `Config`, and the runners: `check` and `check_kept`, which print through a `Recorder`; `check_pure` and `check_kept_pure`, which write a failing case into a runner's `Log` and print nothing (#1016); the pure messages `falsified` and `kept_failure` they share, and `shrunk_report`, the report of a shrunk failing case, which `falsified` and `fuzz` both use; `falsify` and `shrink`; and the macros `check_all_pure!(log, config; …)`, for a runner's body, and `check_all_io!(config; …)`, through a `Recorder`. |

`check_all_io!` has no users yet: every property now runs in a runner's body (`check_all_pure!`). It
stays as the `_io` rung, which ADR 0005 keeps for checks that need to print as they go (#1120).

### `gens`: generators and combinators

`Gen<T>` has one method, `draw(&self, c) -> T`, and a ghost member `gives : Self → T → Type 0`,
which `draw` promises. So a proved test can use what it drew: after `let x = words(1, 9).draw(c)`,
`1 ≤ x ≤ 9` is a fact, and `x - 1` or `x as u32` need no check of their own. Each constructor's
contract names its fields, so `gives` reaches the test.

| Generator | Draws | `gives` |
|---|---|---|
| `words(low, high)` | a word from `low` to `high`, evenly | `specs.in_range low high` |
| `edgy(low, high)` | about half the time an edge (`low`, `low + 1`, `high`, `high - 1`, a power of two between), otherwise any | `specs.in_range low high` |
| `any_word()` | any word, an edge of a word (0, 1, `2^64 - 1`, `2^63`, ...) about half the time | anything |
| `booleans()` | `false` or `true` | anything |
| `pick(&options)` | one of `options`, which mustn't be empty | `specs.one_of_list` |
| `one_of(a, b)` | a value from `a` or from `b` | either one's `gives` |
| `vec_of(g, average, max)` | about `average` values from `g`, at most `max` | at most `max`, each as `g` gives (`specs.each`) |
| `(a, b)`, `(a, b, c)` | a value from each | each one's `gives` |

The first choice is always the simplest value (`low`, `false`, the first option, the first
generator, an empty list), since shrinking lowers choices toward 0.

**Map and filter** take no closures here, as in `expect`. Write a struct that implements `Gen`: its
`draw` draws the parts and builds, or draws until a check passes. Give it a `gives`, `⊤` if
nothing more is known.

## Semantics

- **The stream.** `Choices::draw(max)` gives a number from 0 to `max`. In a random case it is drawn
  from a seeded generator; when a stream is replayed it is the next given choice, lowered to `max`,
  or 0 past the end (`Choices::continuing` goes on at random there instead). A case makes at most 8,192
  choices, after which every draw is 0, which ends any list that draws `more` before each item.
- **Shrinking.** In rounds (at most 100, while one finds something simpler), it deletes blocks of
  choices, the largest first, and then makes each choice as small as it can: 0 if that still fails,
  or else the least failing value, found by halving the gap between a passing and a failing one. A
  change is kept when the property still fails. "Simpler" is shorter, then smaller at the first
  difference.
- **Features.** `c.feature(label, value)` says that a case reached something, such as a token's kind.
  `check` ignores it; [`fuzz`](../fuzz#guidance) keeps and builds on a case that reaches a new one. It draws
  nothing, so adding one changes no case.
- **Determinism.** A run with the same `Config` (cases and seed) draws the same cases.

## How it is checked

- **Proofs:** the crate is `#![total]` and `#![never_panics]` (ADR 0004): every loop has a measure, and
  shrinking takes at most `SHRINK_STEPS` (100,000) steps, far above what a shrink takes, which bounds its
  inner loops. Also the generators' contracts (`gives`, the ranges of `word` and `draw`), with
  `proofs/Invariants.antt`'s loop invariants. A plant (a shrink loop without its step) is refused.
- **Tests:** `crates/rattle/check/tests` (a package of its own, since its tests use `expect`, whose own
  tests use `check`) checks with `assert_that_panics!` that shrinking reaches the least failing case through
  each combinator: a list shrinks to its one least failing item, `edgy` finds its top edge and its least
  power of two, `pick`, `one_of` and pairs shrink to their least; `check_pure` and `check_kept_pure`
  write a failing case, and only that, into a `Log`. Pinned behavior (#1484): what each generator gives and
  which choices it makes from a given stream (a kept case replays through these), the 8,192-choice and
  feature limits, the feature hash, and the exact results of `shrink` on four cases (one stops at its 100th
  round), so a change to the shrinker shows in a test.
- **Mutation testing:** `bun tools/typescript/src/mutants.ts check --all` (#1484): 253 of 272 killed; the 19 others are
  listed with why in `tests/mutants/check.txt`. The run found that a 0 that fails but draws more choices
  stopped the search for that choice at its old value; it now goes on to the least value that fails.

## Pitfalls

- **`gen` is a keyword** (reserved, as in Rust 2024): the module is `gens`.
- **A list must draw `more` before each item** to shrink by deleting items, as `vec_of` and `bytes`
  do. A list that draws its length first shrinks only by lowering the length, and its items stay.
- **`pick` of an empty slice** asserts. Every other generator has a value for every range: `words`
  and `edgy` give `low` when `high` is less.
- **Draw in a fixed order.** A generator that draws a different number of choices depending on an
  earlier one is fine, but one that reads state outside the stream isn't reproducible.
