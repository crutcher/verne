# numtext: numbers as text, as Julia reads and writes them

`parse(text, precision, mode)` is Julia's `tryparse(BigFloat, text; precision, rounding)`, and
`to_text(x)` is Julia's `string(x)`, each proved equal to its spec (`specs/Lib.antt`). They came out of
`bigfloat` (#778): the arithmetic is MPFR's and generic, but which spaces are stripped and how the
digits are prettified are Julia's rules, so they live in util. `to_text` reads a value through
`BigFloat::parts()`, whose contract ties the parts to the value.

And `ints::read_int` and `ints::read_bool` read an integer of 8 to 128 bits, or a `Bool`, from run-time
text as Julia's `parse` and `tryparse` do (#2002), giving the error `parse` throws as data (`IntError`);
`ints::read_big` reads a `BigInt` of any size as rc1's GMP reading does (#1450);
`floats::read_f64` reads a `Float64`, correctly rounded, as `parse(Float64, s)` does; and
`ints::write_int` writes an integer as `string(n; base, pad)` does (#2002).

**Use it when** you need a BigFloat from Julia source text, or Julia's text of one; or an integer, a
`Bool` or a `Float64` from text as `parse(T, s; base)` reads it; or an integer's text in a base, with a
pad.

**Not for** the arithmetic (that is `bigfloat`), integer literals in source (the lexer's rules:
underscores, juxtaposition), or `BigInt`'s text (`bigint`, which follows GMP's convention).

| Item | What it is |
|---|---|
| `parse(text, p, mode)` | `specs.parse_result`, or `specs.parse_stopped` where it stops: Julia's `tryparse(BigFloat, text; precision = p, rounding = mode)`, which strips trailing whitespace (Julia's `isspace`: category Zs, and U+2028 and U+2029 since Julia 1.14) and hands the rest to MPFR's `mpfr_set_str` in base 0. `Err(Invalid)` where Julia gives `nothing`, a 0 byte included (Julia 1.14; 1.13 threw). A decimal past an exponent of 30,000 goes through `BigFloat::from_decimal_ziv` (Ziv's strategy, #253, `ZIV_FUEL` rounds), so its value is the exact one rounded, or `Err(TooLarge)` when the rounds don't decide (`parse_stopped`: never a wrong value). Past a decimal exponent of 2^62 and a binary one of 2^64 every value is an overflow or an underflow, which is proved without computing it (#1572, bigfloat's `specs.Lemmas.Range`); an exponent past 2^66 is read as ±2^66, which gives the same. Decimals round through `from_decimal_ziv`, and hex and binary numbers through `from_binary` (`round_exact`). |
| `parse_exact(text, p, mode)` | `specs.parse_stopped`: `parse` with one answer for each text, for a caller whose own contract is a function of the text (eval's `parse(BigFloat, s)`, #1450): `Err(TooLarge)` wherever `parse` may stop (`stops`, `specs.stops`: no 0 byte and a decimal past an exponent of 30,000 and inside 2^62), whether or not Ziv's strategy would decide it, and `parse`'s answer everywhere else. |
| `to_text(x)` | `specs.text_of`, or `specs.text_exact` past a binary exponent of 2^17: Julia's `string(x)`, which is MPFR's `%Re` (`sig_digits p = 1 + ceil(p·log₁₀2)` digits, to nearest, ties to even) through Julia's `_prettify_bigfloat` (trailing zeros stripped; plain for decimal exponents from -4 to 5, `d.ddde±X` otherwise). `NaN`, `Inf`, `-Inf`, `0.0`, `-0.0`. Past a binary exponent of 2^17 the digits come from `sci_far` (Ziv's strategy, #253, `SCI_FUEL` rounds): the exact digits (`scientific_exact`), or `None` when its rounds don't decide, never a wrong digit. Past a precision of 2^16 (#1572), `text_exact` up to 2^20 bits and `None` past it: the digits are computed exactly (`sci_exact`) within a binary exponent of twice the precision, where they may end in zeros or a tie, which Ziv's bounds never decide, and by `sci_far` past it, where neither arises. `sci` gives the digits and exponent alone. |
| `text_within(x)`, `within_limits(x)` | `specs.text_of` exactly, `None` past its limits (a precision of 2^16, a binary exponent of 2^17), where `to_text` goes on to `text_exact`; and whether `x` is inside them (`specs.within_limits`), without computing a digit (#1450). For a caller whose text must be a function of the value, such as verne's `print`, which keeps its BigFloats inside the limits. |
| `ints::read_int(text, signed, bits, base)` | `specs.Ints.read_int`: Julia 1.14.0-rc1's `parse(T, text; base)` for the integer type of `bits` bits (1 to 128), signed or not, `base` 0 for none (`Base.parseint_utf8` and `Base.throw_parseint_error`, over `Base.Parsers.parseint`): `Ok((negative, magnitude))`, or the error Julia throws, where `tryparse` gives `nothing`. Julia's `isspace` before and after the number and after a sign, one sign for a signed type only, a `0x`/`0o`/`0b` prefix only when no base is given, bases 2 to 62 by `Parsers.digitvalue` (lower case is 36 to 61 past base 36), and overflow by the width's bounds. |
| `ints::read_big(text)` | `specs.Ints.read_big`: Julia 1.14.0-rc1's `parse(BigInt, text)` with no base (`tryparse_internal(::Type{BigInt}, …)` in base/gmp.jl, #1450): `parseint_preamble` (Julia's spaces, a sign, a `0x`/`0o`/`0b` prefix; `Empty`, `Premature`), then GMP's `mpz_set_str` on the rest (`set_str`, `gmp_first`, `gmp_digits`): C's spaces skipped, one `-` of its own (which flips the sign, so `"--5"` is 5), a digit, then digits with C's spaces anywhere among them (`"1 2"` is 12). Any other byte, a NUL among them, is `NotBig` (`invalid BigInt`). `Ok((negative, magnitude))`, the magnitude a `Nat`. |
| `ints::read_bool(text, base)` | `specs.Ints.read_bool`: `parse(Bool, text; base)`: a lone `0` or `1`, text that begins with a digit read as `UInt8` if it is 0 or 1, or `true`/`false` with spaces around it. |
| `floats::read_f64(text)` | `specs.Floats.read_f64`: Julia 1.14.0-rc1's `parse(Float64, text)` (`tryparse_internal(::Type{Float64}, …)` over `Base.Parsers.parsefloat`): ASCII spaces stripped from both ends, a sign, then `inf`, `infinity`, `nan` or `nan(chars)` in any case (the payload as rc1 reads it, glibc's way), a hex float after `0x`, or a decimal with an optional point and exponent; no underscores. A number is its exact value rounded by RattleIeee's `round` (nat's `ratio_to_f64_bits`): the correctly rounded `Float64`, subnormals included. Past the largest float it is `FloatOverflow`, and a nonzero value that rounds to zero is `FloatUnderflow`, where Julia's `tryparse` gives `nothing`; exponents past those every value overflows or underflows at are answered without computing their powers. |
| `ints::write_int(neg, mag, base, pad)` | `specs.Ints.write_int`: Julia 1.14.0-rc1's `string(n; base, pad)` (`base/intfuncs.jl`'s `bin`, `oct`, `dec`, `hex` and `_base`) for `n` of sign `neg` and magnitude `mag` (up to 128 bits): a positive base writes `-` for a negative `n`, then `pad - ndigits` zeros, then the digits of `|n|`; a negative base writes `n`'s own digits (`mod(x, -b)`, `cld(x, b)`), with no sign. Digits are `0-9a-z` up to a base of 36 and `0-9A-Za-z` past it. `ndigits(0)` is 0, so `string(0, pad = 0)` is the empty text. Errors as data (`WriteError`). A caller holding an unsigned value past its signed type's range throws `InexactError` for a base of 0 or below first, as `convert(Signed, n)` does. |
| `WriteError` | Why `string(n; base, pad)` gives no text: `NeedsNegativeBase` (`DomainError(n, …)`: a negative `n` at base 0, checked first), `BadBase` (`DomainError(base, "base must satisfy 2 ≤ abs(base) ≤ 62")`), `TooLong` (a pad past `PAD_LIMIT`, 2^30: this crate's limit; Julia allocates the string, and runs out of memory somewhere past it). |
| `FloatError` | Why text isn't a `Float64`: `FloatInvalid`, `FloatOverflow`, `FloatUnderflow` (`Base.Parsers`' `INVALID`, `OVERFLOW`, `UNDERFLOW`). The caller writes `cannot parse "…" as Float64`. |
| `IntError` | Why text isn't an integer or a `Bool`, as the error `parse` throws: `Empty`, `Premature`, `Overflow`, `Extra`, `Digit(base, i)` (the character that starts at byte `i`), and `Bool`'s `BoolEmpty`, `BoolBlank`, `NotBool`. A caller writes the message, with the text's `repr`. |
| `ParseError` | `Invalid` for text the grammar refuses (where Julia's `tryparse` gives `nothing`, a 0 byte included), and `TooLarge` for a decimal past 30,000 and inside 2^62 that Ziv's strategy doesn't decide (#253). |
| `decimal_length`, `decimal_exponent`, `round_scaled`, `sci` | the decimal digits and exponent `to_text` writes, for the driver and tests. |
| `sci_far(m, mant, k, fuel)` | MPFR's `m` digits of `mant × 2^k` and its decimal exponent at any `k` below 2^63 (`specs.scientific_exact`), or `None` (#253): bigfloat's `pow10_bounds` at a working precision that doubles each round; a round answers only when the bounds decide the count of digits, the exponent and the rounding (`proofs/Far.antt`). |

## How it is checked

- **Tests** (`src/tests.rt`, #1189): `parse` then `to_text` at 53 bits on eight texts, against what
  Julia 1.14.0-rc1's `string(tryparse(BigFloat, s; precision = 53))` gives (`0.1` as
  `0.10000000000000001`, stripped spaces, an underscore that doesn't read), and `decimal_length`
  (past 19 digits too). At 70,000 bits (#1572): exact values, 21,074 digits near 1 and near 2^70000,
  and Ziv's digits past twice the precision, by their length and their first and last 20 bytes.
- **Proofs:** every function is proved equal to its spec when the crate is built
  (`bazel build //crates/util/numtext`): its loops by `proofs/Invariants.antt`, the rest by
  `proofs/Lib.antt`'s answers and `proofs/Text.antt`'s lemmas. Past the exact scales, `proofs/Far.antt`:
  bounds that hold twice a ratio strictly inside a unit decide its digits (`nearest-of-bounds`), and a
  number between `10^(c-1)` and `10^c` has `c` digits (`dlen-exact`); bigfloat's exported
  `Lemmas.Bounds` carry the bounds on `10^e` over to the ratio. Past a precision of 2^16,
  `proofs/Wide.antt` (#1572): digits taken 19 at a time, for their count (`dlen-chunk`) and the digits
  themselves (`digits-split`, `padded_words-snoc`).
- **Tests** of reading past the exact exponents: `1e30001` reads as `10e30000`, and an infinity or a zero
  past MPFR's range; and of writing past them, against Julia's text (a carry into the exponent too).
  Past decimal exponents of 2^62, binary ones of 2^64 and exponents of 2^66 (#1572), against Julia's
  text in several modes and signs: an infinity, the largest value, a zero or the least value.
- **Past every range** (`proofs/Range.antt`, #1572): the digits `number` reads from fewer than 2^60
  bytes have at most 2^63 bits (`run-small`, `runs-width`), an exponent past 2^66 puts the value past
  ±2^64 by its sign (`exponent-above`, `exponent-below`), and there every exponent of one sign gives
  the same value (`decimal-far-same`, `binary-far-same`, from bigfloat's `specs.Lemmas.Range`).
- **Integers and `Bool`** (#2002): `src/ints.rt` is proved equal to `specs/Ints.antt` (loops by
  `proofs/Invariants.antt`, the rest by `proofs/Ints.antt`'s lemmas on skipping spaces by fuel). Tests: a
  table of 87 texts with the reference Julia's answers (each error by its message), and the law that
  `n` written in any base reads back as `n` at every width that holds it, signed, negative and around
  spaces, and overflows past it. Against Julia: the bigfloat difftest's `intparse` operation.
- **`Float64`** (#2002): `src/floats.rt` is proved equal to `specs/Floats.antt` (the exponent's loop by
  `proofs/Invariants.antt`; `proofs/Floats.antt` shows that every exponent the code doesn't compute
  overflows or underflows, `round-over` and `round-under`, and bounds the digits `run` reads). Tests: a
  table of 142 texts with the reference Julia's answers (each failure by its `Base.Parsers` kind), and
  the law `parse(Float64, string(BigFloat(x))) === x` on 5,000 patterns of every kind (17 digits, by
  this crate's `to_text`). Against Julia: the bigfloat difftest's `f64parse` operation, which fuzzes decimals at
  the midpoints between floats. Why not `parse` at 53 bits then `Float64`: that rounds twice, and
  below the normal range a value just past a midpoint lands on it at 53 bits and then goes to even
  (#2002: `(2.5 + 2^-60)·2^-1074` reads as 2 units, where the answer is 3).
  The law that `read_f64` agrees with the lexer's literal value on the texts both read is in
  [`syntax_treeform`](../../verne/syntax_treeform/README.md)'s tests, which see both crates.
- **Writing integers** (#2002): `ints::write_int` is proved equal to `specs/Ints.antt`'s `write_int`
  (`base_digits_into` recurses once for each digit; `proofs/Ints.antt`'s `base-fuel-step` shows each
  digit lowers `2v + [x < 0]`, so the spec's fuel is enough, `base_digits-fuel`). Tests: a table of 193
  cases with the reference Julia's answers (`Int128` and `UInt128` values, every kind of base, pads
  from -3 to 140), and the laws that the text reads back by `read_int` as `n` in every base from 2 to
  62, padded and signed, and that its digits in the negative base are `n`'s value. Against Julia: the
  bigfloat difftest's `inttext` operation.
- **Against Julia:** the bigfloat difftest's `parse` and `string` operations (texts with exponents of
  up to 30 digits, and `string` at binary exponents up to 2^63, since #253, and at precisions just past
  2^16, since #1572), through
  [`tests/drivers/bigfloat`](../../../tests/drivers/bigfloat).

## Pitfalls

- **`TooLarge` is this crate's limit, not Julia's:** between 30,000 and 2^62 a decimal is computed by
  Ziv's strategy, which may stop in theory; the difftest has not seen it stop (#253). Past 2^62 (and a
  binary exponent at any size) `parse` always answers (#1572).
- **Past a precision of 2^16 `to_text` is slow:** nat multiplies and divides by schoolbook, so 10^5
  bits take about half a second, and 10^6 bits about a minute for exact digits and two for Ziv's
  (#1572). Past 2^20 bits it gives `None`.
- **`parse`'s and `to_text`'s contracts are disjunctions:** `parse_stopped` or `parse_result`, and
  `text_of` or `text_exact` (the old limited answer, or the exact one). Its proofs answer the branches the default tactic leaves with `grind (default_tactic, …)`.
