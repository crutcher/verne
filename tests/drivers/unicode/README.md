# unicode_driver: unicode's functions on code points, one at a time or all of them

Runs [`unicode`](../../../crates/util/unicode)'s functions on code points read from standard input, for
the comparisons with Julia: [`tools/shell/unicode_check.sh`](../../../tools/shell/unicode_check.sh), on
every code point (#1452), and [`tools/typescript/src/difftest.ts`](../../../tools/typescript/src/difftest.ts) `unicode`,
on generated ones. It is proved, by the pattern of [`nat_driver`](../nat) (#1049, #1883): its answer
to its input is total and never panics, and each one-code-point answer is `unicode`'s spec. Its IO is
[`driver`](../../driver)'s, which is std's.

## Running it

```sh
bazel build //tests/drivers/unicode:unicode_driver
printf 'isspace 3000\ncategory 41\nruns isspace\n' | bazel-bin/tests/drivers/unicode/unicode_driver
# 1
# 1
# 0 0
# 9 1
# ...
# 3001 0
# end
```

- **Input:** a request a line. `NAME p` asks for one function at the code point `p`, in hex; `runs
  NAME` asks for all of them. The names are `isprint`, `category`, `isspace`, `isletter`, `isnumeric`,
  `ispunct`, `isassigned`, `textwidth`, and case (#2000): `uppercase`, `lowercase`, `titlecase`,
  `uppershift`, `lowershift`, `titleshift`, `isuppercase` and `islowercase`, those of `CRATE` in
  [`tools/typescript/lib/difftest_gens/unicode.ts`](../../../tools/typescript/lib/difftest_gens/unicode.ts) and of
  [`tools/julia/difftest/unicode.jl`](../../../tools/julia/difftest/unicode.jl). Lines of fewer than two
  words are skipped.
- **Output, `NAME p`:** one line, `1` or `0` for a test, the number in hex for `category` (utf8proc's
  code), `textwidth` and the three mappings (the code point they give), and for a `…shift` what that
  mapping adds to `p`, as a 32-bit word (`ffffffe0` is -32), whose runs are few where the code points
  change at every one: `unicode_check.sh` sweeps those. `error` for `p` past 0x1fffff (no `Char` that isn't malformed has it),
  `unknown` for a name it doesn't know, and `malformed` for a `p` that isn't hex. As before, `p` is
  read as the lowest 64 bits of its number.
- **Output, `runs NAME`:** every run of the function's answers over the code points 0 to 0x1fffff, a line
  each, `start value` in hex, the first from 0, then `end`; `unknown` alone for a name it doesn't know.
  The Julia side writes the same from the reference Julia, so the two are compared byte for byte.
- **Exit code:** 1 if reading or writing fails, and 0 otherwise.

## How it is checked

- **Proofs** (#1883, #2418): three claims, listed in [`PROOFS.md`](PROOFS.md).
  - `respond`, the driver's answer to its whole input, is total and never panics: every slice of a line
    is in bounds (`testfiles`' `Spans`, as the loop invariants in `proofs/Invariants.antt`), and the
    walk over every code point ends. Before the proof, a code point that wasn't hex stopped the driver
    with a panic; now it gives `malformed`.
  - Each one-code-point answer is the one [`specs/Answer.antt`](specs/Answer.antt) gives
    (`point_answer`'s contract): the named function's spec at the code point, in hex, or `unknown`.
    `auto` proves it.
  - `main` is the thin host at the system's edge (ADR 0002), accepted by inspection.
  - `respond`'s whole output is [`specs/Respond.antt`](specs/Respond.antt)'s `Respond` (#2418): for each
    line of the input, in order, the reply to that line and a `\n`, and nothing for a line of fewer than
    two words. Another line's first word is the request and its second the argument: `runs` replies with
    a text, and any other request at the code point the argument is in hex, `malformed` if it isn't,
    `error` past 0x1fffff, and otherwise `Answer`. The lines and words are `testfiles`' `line_spans` and
    `word_spans`, so this says which line each answer is for. `Respond` is [`driver`](../../driver)'s,
    given unicode's reply, and `proofs/Respond.antt` matches the loop's facts to driver's lemmas.
- **Not proved:** what `runs` writes. It is total, but no spec says its lines are the runs of the
  function's answers; `unicode_check.sh` compares them with Julia's, every code point.
- **The ledger** ([`PROOFS.md`](PROOFS.md)) is in the usual format; `tools/typescript/src/proof_ledger.ts` reads it as
  `unicode_driver`'s (#1096).
- **Tests** (`src/tests.rt`): the tests check `respond` on known answers of Julia 1.14.0-rc1, one code
  point at a time (past U+10FFFF and past 0x1fffff too) and as runs (`isspace`'s first and last), on a
  name it doesn't know, and on the edges the proof made total.
- **Every code point:** `tools/shell/unicode_check.sh` builds the driver, runs `runs NAME` for every
  function through it and through `unicode.jl` under the reference Julia (`tools/reference_julia`, by
  `julia_probe.sh`), and requires the two to be the same; a difference names the function and the first
  run that differs. It takes a few seconds once the driver is built, so the full presubmit runs it.
- **The differential test:** `tools/typescript/src/difftest.ts unicode` runs generated code points (ASCII,
  Latin-1, the BMP, the planes above, the surrogates' edges, U+10FFFF and past it, and past 0x1fffff)
  through the driver and Julia's oracle, one at a time, for regressions and a quick look; the presubmit
  runs it with the other crates'.
- **The operation tables:** `tools/typescript/src/difftest_gens.test.ts` checks that the names this driver
  knows (`is(op, b"...")`) are those of `unicode.ts` and of `unicode.jl`, but `runs`, which is
  `unicode_check.sh`'s.
