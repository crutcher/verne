# bigfloat_driver: BigFloat's operations, a line at a time

Runs [`BigFloat`](../../../crates/math/bigfloat)'s operations on lines of standard input, for the differential test against
Julia's MPFR-backed `BigFloat` ([`tools/typescript/src/difftest.ts`](../../../tools/typescript/src/difftest.ts) `bigfloat`).
It is proved total and never to panic, by the pattern of [`nat_driver`](../nat) (#1049, #1883). Its IO
is [`driver`](../../driver)'s, which is std's.

## Running it

```sh
bazel build //tests/drivers/bigfloat:bigfloat_driver
printf 'frombig 3 2 0\nsqrt -4 35 0 35 0\n' | bazel-bin/tests/drivers/bigfloat/bigfloat_driver
# 3:2
# domain
```

- **Input:** one operation a line. Operands are integers in signed hex, precisions in hex, and modes
  (0 Nearest, 1 ToZero, 2 FromZero, 3 Up, 4 Down). An operand `a pa` is the integer `a` rounded to
  nearest at precision `pa`; `a pa ka` is that, times `2^ka` (`ka` in signed hex), as `bigfloat.jl`'s
  `scaled`.
  - `frombig a p mode`
  - `mul a pa b pb p mode`
  - `ldexp a pa k p mode`
  - `sqrt a pa ka p mode`
  - `exp a pa ka p mode` (#1449, #2175): `none` only for a scale below -2^12 with x not below
    2^-(p+2). `bigfloat.jl` gives `none` there too, so `none` anywhere else is a difference.
  - `log a pa ka p mode` (#1449): `domain` below zero, where Julia throws (MPFR gives NaN).
  - `log2 p mode fuel` (#1449): log 2, as `mpfr_const_log2`, with `fuel` rounds.
  - `pi p mode fuel` (#1449): π, as `mpfr_const_pi`, with `fuel` rounds.
  - `atan a pa ka p mode` (#1449): atan x, as `mpfr_atan`, with 12 rounds; `none` for an x of exponent past ±2^14, for now.
  - `sin a pa ka p mode` and `cos a pa ka p mode` (#1449): sin x and cos x, as `mpfr_sin` and `mpfr_cos`, with 12 rounds; `none` for an x of exponent above 2^12 or below -2^14, for now.
  - `tan a pa ka p mode` (#1449): tan x, as `mpfr_tan`, with 12 rounds; `none` for an x of exponent above 2^12 or below -2^14, for now.
  - `add`, `sub`, `div`: `a pa ka b pb kb p mode`
  - `intparse t signed bits base` (#2002): `numtext`'s `parse(T, text; base)`, the text being `t`'s
    bytes (the most significant first), for the integer type of `bits` bits (8 to 128), signed unless
    `signed` is 0, or `Bool` for a width of 1; base 0 is none. The value in signed hex, `true` or
    `false`, or the error's kind (`empty`, `premature`, `overflow`, `extra`, `boolempty`, `boolblank`,
    `notbool`, or `digit_B_C` with the base and the first byte of the character Julia shows, in
    decimal); `error` for a width or base Julia has no type or method for.
  - `f64parse t 0 0` (#2002): `numtext`'s `parse(Float64, text)` (`floats::read_f64`), the text being
    `t`'s bytes: the value's pattern in hex (a NaN's payload too), or why rc1's `tryparse` gives
    `nothing`, by `Base.Parsers`' kind: `invalid`, `overflow` or `underflow`. The two zeros only fill the line
    to the four words a reply needs.
  - `inttext n base pad` (#2002): `numtext`'s `string(n; base, pad)` (`ints::write_int`), for `n` an
    `Int128`, or a `UInt128` past its range, and a signed base and pad: `s_` then the text (`s_` alone for
    the empty text), or the error's kind: `needsneg` and `badbase` for Julia's two `DomainError`s,
    `inexact` for a `UInt128` past `Int128` at a base of 0 or below (`convert(Signed, n)`), `toolong`
    for a pad past numtext's limit of 2^30; `error` for an `n` past both types, or a base or pad that
    doesn't fit a word.
- **Output:** one line for each operation: `nan`, `inf`, `-inf`, `0`, `-0`, or `[-]M:E` for
  `± 0.M × 2^E`, with `M` in hex and `E` in decimal. `error` for a precision of 0 or of 2^62 and past
  (what `BigFloat`'s `requires` allow), or a shift or decimal exponent that doesn't fit a signed word;
  `domain` for a `sqrt` where Julia throws (a NaN from a number that wasn't one); `malformed` for an
  operand that isn't a signed number in hex; and `unknown` otherwise. Precisions, modes, counts and
  float bits are read as the lowest 64 bits of their operand's magnitude.
- **A line of fewer than four words gives no output line,** so the answers no longer line up with the
  input; `difftest.ts` stops when the counts differ.
- **Exit code:** 1 if reading or writing fails, and 0 otherwise.

## How it is checked

- **Proofs** (#1883, #1954, #2418), listed in [`PROOFS.md`](PROOFS.md): `respond`, the driver's answer to its whole
  input, is total and never panics. Every slice of a line is in bounds (`testfiles`' `Spans`), and every
  `requires` of `BigFloat` and `numtext` is met by a check that writes `error` or `toolarge`. Before the
  proof, a precision of 0 to `toint` or `cmp`, a malformed operand, or a shift past a word broke a
  contract or panicked; now each gives an answer line. `main` is the thin host at the system's edge (ADR
  0002), accepted by inspection.
  - Each answer is [`specs/Answer.antt`](specs/Answer.antt)'s `Answer` for its operation (`answer`'s
    contract), one branch for each operation of `bigfloat.jl`, each an operation's own function with
    its own contract (`frombig_answer` … `arith_answer`). A float is written as `FloatText` of its
    value, by `BigFloat`'s accessors (#1954): `nan`, `inf` or `0` with the sign, or `[-]M:E` reading
    back as the mantissa in hex and the exponent in decimal. The values are `BigFloat`'s specs of the
    operations (`mul_value`, `add_value`, `decimal_value`, …), and the texts `numtext`'s (`text_of`,
    `parse_result`, `dec_exp`, `scale_round`). Where a call's contract allows two answers (`numtext`'s
    `to_text` and `parse`, which may stop early, or `from_decimal_ziv`, whose rounds may not decide),
    the spec allows both. A NaN's sign isn't read, since a value has none.
  - `respond`'s whole output is [`specs/Respond.antt`](specs/Respond.antt)'s `Respond` (#2418): for each
    line of the input, in order, the reply to that line and a `\n`, and nothing for a line of fewer than
    four words. Another line's reply is read from its words: the first is the operation, and the others
    are operands in signed hex; `malformed` if one doesn't read, and otherwise `Answer` of all of them.
    The lines and words are `testfiles`' `line_spans` and `word_spans`, so this says which line each
    answer is for. `Respond` is [`driver`](../../driver)'s, given bigfloat's reply; the proofs, in
    `proofs/Respond.antt`, match each loop's facts to driver's lemmas, as bigint's do.
- **The ledger** ([`PROOFS.md`](PROOFS.md)) is in the usual format; `tools/typescript/src/proof_ledger.ts` reads it as
  `bigfloat_driver`'s (#1096).
- **Tests** (`src/tests.rt`, #1189): the tests check `respond` on cases from the regression file,
  against what the driver wrote for them when the difftest agreed with Julia, and on the edges the proof
  made total.
- **The differential test:** `tools/typescript/src/difftest.ts bigfloat` builds the driver, runs generated cases
  through it and through Julia's oracle ([`tools/julia/difftest/oracle.jl`](../../../tools/julia/difftest/oracle.jl),
  with [`tools/julia/difftest/bigfloat.jl`](../../../tools/julia/difftest/bigfloat.jl)), and reports each
  difference, shrunk. Exponents are drawn small, near a precision's width, and near MPFR's exponent
  range. Each run replays the regressions in
  [`tests/difftest/bigfloat/regressions.txt`](../../difftest/bigfloat/regressions.txt) first; `--save` adds new ones.
- **Presubmit** runs it with `--fuzz 5000 --seed 1`, and a smoke check runs `--fuzz 500` when
  `crates/math/bigfloat/`, `tools/typescript/src/difftest.ts` or its oracle (`tools/julia/difftest/`) changes. Both are skipped, with a warning, when the reference Julia (`tools/reference_julia`)
  isn't on the PATH ([PITFALLS.md](../../../docs/PITFALLS.md)).
- **The operation tables:** `tools/typescript/src/difftest_gens.test.ts` checks that the operations this
  driver names are those of
  [`tools/typescript/lib/difftest_gens/bigfloat.ts`](../../../tools/typescript/lib/difftest_gens/bigfloat.ts)'s `CRATE` and of `bigfloat.jl`.

## What the differential test covers

`tools/typescript/src/difftest.ts bigfloat` compares with MPFR, through Julia's `BigFloat`: `from_bigint` through Julia's
`BigFloat(a, mode; precision = p)` (20,000 cases, and every tie of small integers at precisions 1
and 2 in each mode), and `mul` through `*` under `setprecision` and `setrounding` (20,000 cases); `ldexp`, `+` and `-` on operands
`a × 2^k`, with `k` small, about a precision's width, near the range's edge or anywhere (43,000
cases), and 295 chosen edges: far apart in each mode, exact cancellation, cancellation to a power
of two, sums that overflow, and differences at the bottom of the range; `/` on the same operands (20,000 cases), and every
ratio of integers from -8 to 8 at precisions 1 to 4 in each mode, with quotients past the range
(5,830 cases); `sqrt` (20,000 cases, and every integer from -20 to 300 at precisions 1 to 5 in each
mode, with odd and even exponents and at the range's ends: 24,120 cases); `fma` (20,000 cases,
and every `a·b + c` for small integers at precisions 1 to 3 in each mode, with `z` far below and far
above the product, and at the range's ends: 16,225 cases, 890 of them exact zeros).

`decz a e p mode` is `from_decimal_ziv`, the decimal `a × 10^e` at any exponent by Ziv's strategy
(#253), against Julia's `parse(BigFloat, "<a>e<e>")`; `unsupported` when its rounds don't decide,
which Julia never says. Exponents are drawn just past `DECIMAL_LIMIT`, up to a million, near where
`10^e` leaves MPFR's range (about ±1.388·10^18), and anywhere up to 2^62: 42,000 cases (seeds 1 to
3) agree, and none was `unsupported`. Past 2^62 (#1572), just past it and anywhere up to 2^63, every
value is an overflow or an underflow: 30,000 cases (seeds 1 to 5, and 20,000 at seed 7) agree. `parse`'s
texts have exponents of up to 30 digits, past 2^62, 2^64 and 2^66 (#1572): 50,000 cases (seeds 1 to
5, and 30,000 at seed 11) agree, with no `toolarge`.

`str a pa k` is numtext's `to_text` of `a × 2^k`, against Julia's `string`. Past a binary exponent of
2^17 its digits come from Ziv's strategy (#253): `unsupported` when its rounds don't decide, and
`toolarge` only past a precision of 2^20 (2^16 until #1572). One case in eight has an integer of up to
80,000 bits at a precision just past 2^16, and one in four a scale up to ±300,000 (#1572). The exponents are those of `ldexp` above, so about half the
cases are past 2^17: 40,000 (seeds 1 and 2) agree, and none was `unsupported`. By hand, 65,536 bits
at `2^±10^15` match Julia's 19,747 digits. With the wide cases (#1572), 5,000 (seeds 1 to 4) agree;
by hand, 23 values at 10^5 bits and four at 10^6 bits (exact digits near 1 and Ziv's past `2^±3·10^6`)
match Julia's 30,000 and 301,000 digits.
