# numtext: proof ledger

What `numtext` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `numtext.parse` | `parse` is the spec's `parse_result`, Julia's `tryparse(BigFloat, …)` on MPFR's grammar, or `parse_stopped` where Ziv's strategy stops (`TooLarge` only for a decimal past 30,000 and inside 2^62, never a wrong value); past MPFR's range at any exponent, an overflow or an underflow (#1572) | proved: `parse` | `bigfloat.decimal_ziv` |
| `numtext.to_text` | `to_text` is the spec's `text_of`, Julia's `string(x)`, or `text_exact` past a binary exponent of 2^17, where Ziv's strategy gives the exact digits or `None`, and past a precision of 2^16 (#1572), where the digits are exact (`sci_exact`) or Ziv's, or `None` past 2^20 bits | proved: `to_text` | `bigfloat.decimal_ziv` |
| `numtext.text_within` | `text_within` is the spec's `text_of` exactly, `None` past its limits; `within_limits` is `specs.within_limits`, whether a value is inside them (#1450) | proved: `text_within` | |
| `numtext.sci_far` | `sci_far` is MPFR's digits of `mant × 2^k` and its decimal exponent (`scientific_exact`) whenever it answers, at any `k` (Ziv's strategy) | proved: `sci_far` | `bigfloat.pow10_bounds` |
| `numtext.sci_sizes` | `sci_round`'s two shifts are below 2^40 bits and its power of ten below 2^62 for every input, where checks returned `None` before (#1665): `scaled-below` (2^x < s·10^n with s ≤ hi·2^kp, hi < 2^(w+1), gives x < w + 1 + kp + 4n) and `digits-third` (10^(D-1) ≤ 2^k gives 3(D-1) ≤ k), each call to `word_below` proving its bound (`proofs/Guards.antt`) | proved: `scaled-below` | |
| `numtext.read_big` | `ints::read_big` is the spec's `read_big`, Julia 1.14's `parse(BigInt, text)`: rc1's `parseint_preamble`, then GMP's `mpz_set_str` (C's spaces among the digits, a `-` of its own); the sign and magnitude, or the error kind `parse` throws (#1450) | proved: `ints::read_big` | |
| `numtext.read_int` | `ints::read_int` is the spec's `read_int`, Julia 1.14's `parse(T, text; base)` for an integer type of up to 128 bits: the sign and magnitude, or the error kind `parse` throws (#2002) | proved: `ints::read_int` | |
| `numtext.read_bool` | `ints::read_bool` is the spec's `read_bool`, `parse(Bool, text; base)` (#2002) | proved: `ints::read_bool` | |
| `numtext.write_int` | `ints::write_int` is the spec's `write_int`, Julia 1.14's `string(n; base, pad)` for an integer of up to 128 bits in a base from ±2 to ±62: the text, or the `DomainError` kind it throws (`TooLong` past a pad of 2^30, this crate's limit) (#2002) | proved: `ints::write_int` | |
| `numtext.read_f64` | `floats::read_f64` is the spec's `read_f64`, Julia 1.14's `parse(Float64, text)`: a number is RattleIeee's `round` of its exact value (the correctly rounded `Float64`, by nat's `ratio_to_f64_bits`), or `FloatOverflow`/`FloatUnderflow` where it rounds to an infinity or a nonzero rounds to zero; exponents past the range are answered by `round-over` and `round-under` (`proofs/Floats.antt`) (#2002) | proved: `floats::read_f64` | `nat.to_f64` |
| `numtext.marks` | every function ends and never panics, but those that state an exemption with its reason (`#[partial]` for a printer or a test, `panics_only_if` for an abort by design); a caller's proof uses both | proved: `marks` | |
