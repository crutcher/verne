# nat_driver: Nat's operations, a line at a time

Runs [`Nat`](../../../crates/math/nat)'s operations on lines of standard input, for the differential test against Julia
([`tools/typescript/src/difftest.ts`](../../../tools/typescript/src/difftest.ts) `nat`). It is the first difftest driver that is
proved (#1049): its answer to its input, `respond`, is total and never panics, and each answer is the one
`Nat`'s specs give for the operation. Its IO and hex are
[`driver`](../../driver)'s, which are std's `io::write_all` and `Nat`'s own proved `from_text`, `to_text` and
`to_digits`, and so are the pieces of its answers (`driver::answers`' `is`, `flag`, `hex` and `word`, with
their specs `When`, `is`, `Flag` and `Hex`; #2418), as bigint, bigfloat and unicode's are.

## Running it

```sh
bazel build //tests/drivers/nat:nat_driver
printf 'add ff 1\nsub 1 2\nround ff 4 2\n' | bazel-bin/tests/drivers/nat/nat_driver
# 100
# error
# 8:5:0
```

- **Input:** one operation a line, `op a b ...`, each operand in hex. Blank lines are skipped. The
  operations are those of `CRATE` in
  [`tools/typescript/lib/difftest_gens/nat.ts`](../../../tools/typescript/lib/difftest_gens/nat.ts) and of
  [`tools/julia/difftest/nat.jl`](../../../tools/julia/difftest/nat.jl).
- **Output:** one line for each operation: a number in lowercase hex with no leading 0, `1` or `0` for
  a test (`lt`, `eq`, `testbit`), `none` where `Nat` gives `None` (`tz` of 0, `fromtext` of bad text),
  `unknown` for an operation it doesn't know, or `malformed` when an operand isn't a number in hex.
  A missing operand reads as 0.
- **`error`** where an operation's `requires` would fail: `sub` with `b > a`, `div` or `rem` by 0,
  `divsmall` or `remsmall` by 0, `round` with `p` = 0 or a mode above 3, and a base outside 2 to 62.
  The driver checks these itself, and its proof shows that each call then meets its contract.
- **Odd operands:** `fromtext` and `fromdigits` take `a`'s bytes, the most significant first, as the
  text or digits. `todigits k` writes `to_text(k)`. `round n p mode` writes `m:e:exact`, for `m × 2^e`
  (mode 0 `ToZero`, 1 `AwayFromZero`, 2 `NearestEven`, 3 `NearestAway`).
- **Exit code:** 1 if reading or writing fails, and 0 otherwise.

## How it is checked

- **Proofs** (#1049, #2418): three claims, listed in [`PROOFS.md`](PROOFS.md).
  - `respond`, the driver's answer to its whole input, is total and never panics. That covers every
    slice of a line (`testfiles`' `Spans`, as the loop invariants in `proofs/Invariants.antt`) and every
    `requires` of `Nat` that it calls, each met by the check that writes `error` instead. Before the
    proof, a malformed operand or a `mulsmall` with fewer than three operands stopped the driver with a
    panic; now they give an answer line.
  - Each answer is the one [`specs/Answer.antt`](specs/Answer.antt) gives (`answer`'s contract): a
    number reads back, in hex, as `Nat`'s spec of the operation (`Hex`: `read 16 t ≡ Some n`), a test
    is `1` or `0`, and an operation whose `requires` would fail is `error`. `Answer` has one branch for
    each operation of `nat.jl`, so the spec is the operation table. `auto` proves every branch but
    `round`'s three parts, which `proofs/Answer.antt` joins by hand.
  - `main` is the thin host at the system's edge (ADR 0002): it reads standard input with `read_all`,
    and writes `respond`'s answer with `write_all`. It is accepted by inspection.
  - `respond`'s whole output is [`specs/Respond.antt`](specs/Respond.antt)'s `Respond` (#2418): for each
    line of the input, in order, the reply to that line and a `\n`, and nothing for a line with no word.
    A line's reply is read from its words: the first is the operation, and the others are operands in
    hex; `malformed` if one doesn't read, and otherwise `Answer` of the first three, 0 for one that is
    missing. The lines and words are `testfiles`' `line_spans` and `word_spans`, so this says which line
    each answer is for. `Respond` is [`driver`](../../driver)'s, given nat's reply; the proofs, in
    `proofs/Respond.antt`, match each loop's facts to driver's lemmas, as bigint's do.
- **The ledger** ([`PROOFS.md`](PROOFS.md)) is in the usual format; `tools/typescript/src/proof_ledger.ts` reads it as
  `nat_driver`'s (#1096).
- **Tests** (`src/tests.rt`, #1189): the tests check `respond` on cases from the regression file,
  against what the driver wrote for them when the difftest agreed with Julia. They also check the edges
  the proof made total: blank lines, a malformed operand, missing operands and each guarded `requires`,
  and a few answers of each shape (`round`'s parts, `none`, a test, `fromtext`).
- **The differential test:** `tools/typescript/src/difftest.ts nat` builds the driver, runs the regressions in
  [`tests/difftest/nat/regressions.txt`](../../difftest/nat/regressions.txt) and 1000
  generated cases through it and through Julia's oracle
  ([`tools/julia/difftest/oracle.jl`](../../../tools/julia/difftest/oracle.jl)), and reports each difference,
  shrunk. A line that differs is a bug in the driver, in `Nat`, or in `nat.jl`.
- **Presubmit** runs it with `--fuzz 5000 --seed 1`, and a smoke check runs `--fuzz 500` when
  `crates/math/nat/`, `tools/typescript/src/difftest.ts` or its oracle (`tools/julia/difftest/`) changes. Both are skipped, with a warning, when the reference Julia (`tools/reference_julia`) isn't
  on the PATH ([PITFALLS.md](../../../docs/PITFALLS.md)).
- **The operation tables:** `tools/typescript/src/difftest_gens.test.ts` checks that the operations this
  driver names (`op == b"..."`) are those of `nat.ts` and of `nat.jl`.
