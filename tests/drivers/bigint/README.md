# bigint_driver: BigInt's operations, a line at a time

Runs [`BigInt`](../../../crates/math/bigint)'s operations on lines of standard input, for the differential test against Julia
([`tools/typescript/src/difftest.ts`](../../../tools/typescript/src/difftest.ts) `bigint`). It is proved, by the pattern of
[`nat_driver`](../nat) (#1049, #1883): its answer to its input is total and never panics, and each answer
is `BigInt`'s spec of the operation. Its IO is [`driver`](../../driver)'s, which is std's.

## Running it

```sh
bazel build //tests/drivers/bigint:bigint_driver
printf 'add -ff 1\ndiv 7 0\n' | bazel-bin/tests/drivers/bigint/bigint_driver
# -fe
# error
```

- **Input:** one operation a line, `op a b`, with signed operands in hex (`-1f`). Blank lines are
  skipped. A missing operand reads as 0. `pow`, `shl` and `shr` take the lowest 64 bits of `b`'s
  magnitude as a word; `totext` and `fromtext` take a base, read so too.
  The operations are those of `CRATE` in
  [`tools/typescript/lib/difftest_gens/bigint.ts`](../../../tools/typescript/lib/difftest_gens/bigint.ts) and of
  [`tools/julia/difftest/bigint.jl`](../../../tools/julia/difftest/bigint.jl).
- **Output:** one line for each operation: an integer in signed hex, `1` or `0` for `lt` and `eq`,
  `none` where `BigInt` gives `None`, `unknown` for an operation it doesn't know, or `malformed`
  when an operand isn't a signed number in hex.
- **`error`:** `div`, `rem`, `fld`, `mod` or `cld` by 0, a base outside 2 to 62, or a bit pattern
  (below) that doesn't fit in 64 bits.
- **Odd operands:** `truncf64`, `floorf64`, `ceilf64`, `roundf64` and `exactf64` take an `f64`'s bit
  pattern. `fromtext` takes `a`'s magnitude in base 256 as the text. `toi64`, `tou64`, `toi128` and
  `tou128` convert and then convert back, so that both ways are checked.
- **Exit code:** 1 if reading or writing fails, and 0 otherwise.

## How it is checked

- **Proofs** (#1883, #1944): three claims, listed in [`PROOFS.md`](PROOFS.md).
  - `respond`, the driver's answer to its whole input, is total and never panics. That covers every
    slice of a line (`testfiles`' `Spans`, as the loop invariants in `proofs/Invariants.antt`) and every
    `requires` of `BigInt` and `Nat` that it calls, each met by the check that writes `error`. Before the
    proof, a malformed operand, a missing `a`, or a missing word for `pow`, `shl`, `shr`, `totext` or
    `fromtext` stopped the driver with a panic; now they give an answer line.
  - Each answer is the one [`specs/Answer.antt`](specs/Answer.antt) gives (`answer`'s contract): an
    integer reads back, as signed hex, as `BigInt`'s spec of the operation (`Hex`:
    `read_signed 16 t ≡ Some z`), a test is `1` or `0`, a conversion with no answer is `none`, and a
    failed `requires` is `error`. `auto` proves every branch.
  - `main` is the thin host at the system's edge (ADR 0002): it reads standard input with `read_all`,
    and writes `respond`'s answer with `write_all`. It is accepted by inspection.
  - `respond`'s whole output is [`specs/Respond.antt`](specs/Respond.antt)'s `Respond` (#1944): for each
    line of the input, in order, the reply to that line and a `\n`, and nothing for a line with no word.
    A line's reply is read from its words: the first is the operation, and the others are operands in
    signed hex; `malformed` if one doesn't read, and otherwise `Answer` of the first two, 0 for one
    that is missing. The lines and words are `testfiles`' `line_spans` and `word_spans`, so this says
    which line each answer is for. `Respond` is [`driver`](../../driver)'s, given bigint's reply
    (#2418). The proofs are in `proofs/Respond.antt`: each loop keeps what is written (or read) so far in
    front of what the rest will give, and each step is one of driver's lemmas.
- **The ledger** ([`PROOFS.md`](PROOFS.md)) is in the usual format; `tools/typescript/src/proof_ledger.ts` reads it as
  `bigint_driver`'s (#1096).
- **Tests** (`src/tests.rt`, #1189): the tests check `respond` on each kind of operation, against what
  the driver wrote for them when the difftest agreed with Julia, and on the edges the proof made total.
- **The differential test:** `tools/typescript/src/difftest.ts bigint` builds the driver, runs generated cases
  through it and through Julia's oracle ([`tools/julia/difftest/oracle.jl`](../../../tools/julia/difftest/oracle.jl)),
  and reports each difference, shrunk. There is no regressions file yet; `--save` starts one in
  `tests/difftest/bigint/`.
- **Presubmit** runs it with `--fuzz 5000 --seed 1`, and a smoke check runs `--fuzz 500` when
  `crates/math/bigint/`, `tools/typescript/src/difftest.ts` or its oracle (`tools/julia/difftest/`) changes. Both are skipped, with a warning, when the reference Julia (`tools/reference_julia`)
  isn't on the PATH ([PITFALLS.md](../../../docs/PITFALLS.md)).
- **The operation tables:** `tools/typescript/src/difftest_gens.test.ts` checks that the operations this
  driver names are those of `bigint.ts` and of `bigint.jl`.
