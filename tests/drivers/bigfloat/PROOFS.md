# bigfloat_driver: proof ledger

What `bigfloat_driver` claims, and how each claim stands (#369). It is a driver under `tests/` that keeps a ledger, so `tools/typescript/src/proof_ledger.ts` reads it as a crate's (#1096).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `bigfloat_driver.marks` | every function but `main`, the host at the edge, ends and never panics: each slice is in bounds, and each `requires` of `BigFloat` and `numtext` is met by a check that writes `error` or `toolarge` | proved: `marks` | |
| `bigfloat_driver.float_text` | a float's answer is `specs/Answer.antt`'s `FloatText` of its value, by `BigFloat`'s accessors (#1954): `nan`; `inf` or `0` with the value's sign; or `[-]M:E`, the mantissa reading back in hex and the exponent in decimal with its sign. A NaN's sign isn't read | proved: `float_text` | |
| `bigfloat_driver.int` | operand `i` is the line's word `i` read as signed hex (`int`), or 0 if there are fewer (`specs/Answer.antt`) | proved: `int` | |
| `bigfloat_driver.word_at` | `word_at` is the lowest 64 bits of operand `i`'s magnitude (`specs/Answer.antt`) | proved: `word_at` | |
| `bigfloat_driver.signed` | `signed` is operand `i` as a signed word, or none if it doesn't fit (`specs/Answer.antt`) | proved: `signed` | |
| `bigfloat_driver.fits` | `fits p` holds exactly for the precisions 1 to 2^62 − 1 that `BigFloat`'s operations take (`specs/Answer.antt`) | proved: `fits` | |
| `bigfloat_driver.mode` | a mode is `mode_of` its word (`specs/Answer.antt`) | proved: `mode` | |
| `bigfloat_driver.scaled` | `scaled` is `a × 2^k` at precision `p`, by `BigFloat`'s specs of `from_bigint` and `ldexp`, or none if `k` doesn't fit a word (`specs/Answer.antt`) | proved: `scaled` | |
| `bigfloat_driver.answer` | each answer is `specs/Answer.antt`'s `Answer` for its operation: `BigFloat`'s spec of the operation's value, written as `FloatText` (`[-]M:E`, `nan`, `inf`, `0`), an integer reading back in signed hex, `cmp`'s three tests and sign, a Float64's pattern, `numtext`'s texts and digits, or `error` where a precision or a shift doesn't fit; where a call's contract allows two answers (`to_text`, `parse`, `from_decimal_ziv`), either | proved: `answer` | `bigfloat_driver.float_text`, `bigfloat_driver.int`, `bigfloat_driver.word_at`, `bigfloat_driver.signed`, `bigfloat_driver.fits`, `bigfloat_driver.mode`, `bigfloat_driver.scaled`, `bigfloat_driver.frombig_answer`, `bigfloat_driver.mul_answer`, `bigfloat_driver.ldexp_answer`, `bigfloat_driver.toint_answer`, `bigfloat_driver.tointf_answer`, `bigfloat_driver.cmp_answer`, `bigfloat_driver.cmpf_answer`, `bigfloat_driver.str_answer`, `bigfloat_driver.sci_answer`, `bigfloat_driver.parse_answer`, `bigfloat_driver.dec_answer`, `bigfloat_driver.decz_answer`, `bigfloat_driver.tof64_answer`, `bigfloat_driver.fromf64_answer`, `bigfloat_driver.fma_answer`, `bigfloat_driver.sqrt_answer`, `bigfloat_driver.exp_answer`, `bigfloat_driver.log_answer`, `bigfloat_driver.log2_answer`, `bigfloat_driver.pi_answer`, `bigfloat_driver.atan_answer`, `bigfloat_driver.sin_answer`, `bigfloat_driver.cos_answer`, `bigfloat_driver.tan_answer`, `bigfloat_driver.arith_answer`, `bigfloat_driver.to_int`, `bigfloat_driver.bit`, `bigfloat_driver.compare`, `bigfloat_driver.bits_text`, `bigfloat_driver.scientific`, `bigfloat_driver.sci_text`, `bigfloat_driver.str_text`, `bigfloat_driver.parse_text` |
| `bigfloat_driver.to_int` | `to_int` is `IntText`: round(BigInt, x, mode) in signed hex, or why there is none (`specs/Answer.antt`) | proved: `to_int` | `bigfloat_driver.float_text` |
| `bigfloat_driver.bit` | `bit` is a test's answer, `1` or `0` (`specs/Answer.antt`) | proved: `bit` |  |
| `bigfloat_driver.compare` | `compare` is `compared`: `eq_lt_le_cmp` (`specs/Answer.antt`) | proved: `compare` |  |
| `bigfloat_driver.bits_text` | `bits_text` is `BitsText`: a Float64's pattern in hex, or `nan` (`specs/Answer.antt`) | proved: `bits_text` |  |
| `bigfloat_driver.scientific` | `scientific` is `Sci`: `m` digits of the magnitude of `x` and the decimal exponent (`specs/Answer.antt`) | proved: `scientific` |  |
| `bigfloat_driver.sci_text` | `sci_text` is `SciText`: `digits:exponent` in decimal (`specs/Answer.antt`) | proved: `sci_text` |  |
| `bigfloat_driver.str_text` | `str_text` is `StrText`: `numtext::to_text`'s answer, or why there is none (`specs/Answer.antt`) | proved: `str_text` |  |
| `bigfloat_driver.parse_text` | `parse_text` is `ParseText`: `parse`'s answer for the text (`specs/Answer.antt`) | proved: `parse_text` |  |
| `bigfloat_driver.frombig_answer` | the operation's own answer is its piece of `Answer`, `Frombig` | proved: `frombig_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.mul_answer` | the operation's own answer is its piece of `Answer`, `Mul` | proved: `mul_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.ldexp_answer` | the operation's own answer is its piece of `Answer`, `Ldexp` | proved: `ldexp_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.toint_answer` | the operation's own answer is its piece of `Answer`, `Toint` | proved: `toint_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.tointf_answer` | the operation's own answer is its piece of `Answer`, `Tointf` | proved: `tointf_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.cmp_answer` | the operation's own answer is its piece of `Answer`, `Cmp` | proved: `cmp_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.cmpf_answer` | the operation's own answer is its piece of `Answer`, `Cmpf` | proved: `cmpf_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.str_answer` | the operation's own answer is its piece of `Answer`, `Str` | proved: `str_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.sci_answer` | the operation's own answer is its piece of `Answer`, `SciOp` | proved: `sci_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.parse_answer` | the operation's own answer is its piece of `Answer`, `Parse` | proved: `parse_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.dec_answer` | the operation's own answer is its piece of `Answer`, `Dec` | proved: `dec_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.decz_answer` | the operation's own answer is its piece of `Answer`, `Decz` | proved: `decz_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.tof64_answer` | the operation's own answer is its piece of `Answer`, `Tof64` | proved: `tof64_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.fromf64_answer` | the operation's own answer is its piece of `Answer`, `Fromf64` | proved: `fromf64_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.fma_answer` | the operation's own answer is its piece of `Answer`, `Fma` | proved: `fma_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.sqrt_answer` | the operation's own answer is its piece of `Answer`, `Sqrt` | proved: `sqrt_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.exp_answer` | the operation's own answer is its piece of `Answer`, `ExpOp`: `ExpValue` of x by `BigFloat::exp`'s `sound`, or `none` | proved: `exp_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.log_answer` | the operation's own answer is its piece of `Answer`, `LogOp`: `LogValue` of x by `BigFloat::log`'s `sound`, `domain` for a NaN from a number, or `none` | proved: `log_answer` | `bigfloat_driver.domain_text` |
| `bigfloat_driver.domain_text` | `domain_text` is `SqrtText`: `domain` for a NaN computed from a number, else the float's text (`specs/Answer.antt`) | proved: `domain_text` | `bigfloat_driver.float_text` |
| `bigfloat_driver.log2_answer` | the operation's own answer is its piece of `Answer`, `Log2Op`: `const_log2`'s `LogValue` of 2, or `none` | proved: `log2_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.pi_answer` | the operation's own answer is its piece of `Answer`, `PiOp`: `const_pi`'s `PiValue`, or `none` | proved: `pi_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.atan_answer` | the operation's own answer is its piece of `Answer`, `AtanOp`: `atan`'s `AtanValue` of x, or `none` | proved: `atan_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.sin_answer` | the operation's own answer is its piece of `Answer`, `SinOp`: `sin`'s `SinValue` of x, or `none` | proved: `sin_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.cos_answer` | the operation's own answer is its piece of `Answer`, `CosOp`: `cos`'s `CosValue` of x, or `none` | proved: `cos_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.tan_answer` | the operation's own answer is its piece of `Answer`, `TanOp`: `tan`'s `TanValue` of x, or `none` | proved: `tan_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.arith_answer` | the operation's own answer is its piece of `Answer`, `Arith` | proved: `arith_answer` | `bigfloat_driver.float_text` |
| `bigfloat_driver.respond` | `respond`'s output is `specs/Respond.antt`'s `Respond`: for each line of the input (`testfiles`' `line_spans`), in order, its reply and a `\n`, nothing for a line of fewer than four words (`word_spans`); a reply is `malformed` if an operand doesn't read as signed hex, and otherwise `Answer` of the first word and every operand (#2418) | proved: `respond` | `bigfloat_driver.answer`, `testfiles.lines`, `testfiles.words` |
| `bigfloat_driver.julia` | its answers agree with Julia's MPFR-backed `BigFloat` (`bigfloat.jl`) on generated cases | checked: `difftest bigfloat frombig`, and the other ops of `difftest bigfloat` | |
| `bigfloat_driver.intparse` | `intparse`'s answer is `specs/Answer.antt`'s `IntParse` (#2002): `numtext`'s `read_int` or `read_bool` of the operand's bytes, written as the value in signed hex, `true`/`false`, or the error's kind (`ErrText`, a digit's with its base and byte, each reading back in decimal) | proved: `intparse_answer` | |
| `bigfloat_driver.f64parse` | `f64parse`'s answer is `specs/Answer.antt`'s `F64Parse` (#2002): `numtext`'s `read_f64` of the operand's bytes, written as the pattern in hex or the failure's kind (`F64Read`) | proved: `f64parse_answer` | |
| `bigfloat_driver.inttext` | `inttext`'s answer is `specs/Answer.antt`'s `IntWrite` (#2002): `numtext`'s `write_int` of the operand's sign and magnitude, written as `s_` and the text or the error's kind (`WriteText`); `inexact` where `convert(Signed, n)` throws first, `error` past `UInt128` or a word | proved: `inttext_answer` | |
