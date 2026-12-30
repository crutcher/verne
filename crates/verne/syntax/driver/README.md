# syntax_driver_unproved: syntax's checks, a line at a time

Runs [`syntax`](..)'s checks on lines of standard input, for the differential test against
JuliaSyntax ([`tools/typescript/src/difftest.ts`](../../../../tools/typescript/src/difftest.ts) `syntax`). The checks are proved; this
driver is unproved because it only reads and writes, through
[`driver`](../../../../tests/driver)'s IO helpers.

## Running it

```sh
bazel build //crates/verne/syntax/driver:syntax_driver_unproved
printf 'float %s\nfloat %s\n' $(printf 0x1p-1075 | xxd -p) $(printf 1e400 | xxd -p) \
  | bazel-bin/crates/verne/syntax/driver/syntax_driver_unproved
# warning underflow to zero in floating point literal
# error overflow in floating point literal
```

- **Input:** one operation a line, with a text as its bytes in hex, the most significant first.
  - `float t`: lexes `t` with `lexer::tokenize`. If it is one `Float` or `Float32` token, the
    answer is `validate::float_check`'s, with a Float32 for `Float32`.
  - `unescape t`: `escapes::unescape` of all of `t`.
  - `strlit t`, `rawstr t`, `rawcmd t`: `escapes::string_value` of `t`, plain, raw, and a raw
    command's (#70).
  - `charlit t`: `escapes::char_value` of `t`, the text between a character literal's quotes (#70).
  - `reprchar t`, `reprinvalid t`: `messages::repr_char` and `messages::repr_invalid` of `t`.
  - `wellformed t`: whether `parser::parse_all`'s tree of `t` is one tree over it
    (`shape::well_formed`, #21).
  - `aligned t`: whether `parser::parse_all`'s leaves of `t` follow its tokens (`align::aligned`, #634).
  - `int t`: `literal::int_literal` of `t`, if it is one integer literal.
  - `scaled t`: `literal::scaled` of `t`, if it is one float literal.
  - `validate t`: `t` lexed, parsed and validated, by `validate::parse_validated`.
- **Output:** one line for each operation, and `unknown` for an operation it doesn't know.
  - `float`: `none`, or the diagnostic as `warning MESSAGE` or `error MESSAGE`. `notfloat` when the
    text isn't one float literal.
  - `unescape`: the bytes in hex (`-` for none), then `1` if any escape was bad and `0` otherwise,
    then each diagnostic as `first,last,message;`, counting bytes from 1 and `last` inclusive, as
    JuliaSyntax does.
  - `strlit`, `rawstr`, `rawcmd`: the value's bytes in hex (`-` for none), or `error` for a bad escape.
  - `charlit`: the `Char`'s 32 bits in eight hex digits, or `error`.
  - `reprchar`, `reprinvalid`: the bytes of the `repr`, in hex.
  - `wellformed`: `1` or `0`. The oracle always answers `1`: JuliaSyntax's trees are one tree by
    construction, so this tests the parser's shape, which #21 has since proved.
  - `aligned`: `1` or `0`. The oracle always answers `1`: JuliaSyntax writes its leaves from its tokens,
    so this tests the parser's leaves, which #634 has since proved.
  - `int`: the value in hex, the base, and how many digits, or `notint`.
  - `scaled`: the exact value as a reduced fraction `n/d`, both in hex, or `notfloat`. The oracle
    computes it from the text as a `Rational{BigInt}`, apart from the spec.
  - `validate`: each diagnostic, in order, as `first,last,warning|error,message;`, counting bytes
    from 1, or `-` for none.
- **A line of fewer than two words gives no output line,** so the answers no longer line up with the
  input; `difftest.ts` stops when the counts differ.
- **Exit code:** 1 if reading or writing fails, and 0 otherwise.

## How it is checked

- **Tests** (`src/tests.rt`, #1189): `main` is a thin host over `respond`, the driver's answer to its
  whole input, and the tests check `respond` on cases from the regression file, against what the driver
  wrote for them when the difftest agreed with Julia.
- **Unproved,** and not tested on its own: only through the differential test.
- **The differential test:** `tools/typescript/src/difftest.ts syntax` builds the driver, runs its regressions
  ([`tests/difftest/syntax/regressions.txt`](../../../../tests/difftest/syntax/regressions.txt)) and
  generated literals through it and through Julia's oracle
  ([`tools/julia/difftest/oracle.jl`](../../../../tools/julia/difftest/oracle.jl), with
  [`tools/julia/difftest/syntax.jl`](../../../../tools/julia/difftest/syntax.jl)), and reports each difference,
  shrunk. The oracle reads a literal's kind from JuliaSyntax's raw lexer (`JuliaSyntax.Tokenize`):
  `JuliaSyntax.tokenize` validates too, and an overflowing literal then has an error kind.
- **Presubmit** runs it with `--fuzz 5000 --seed 1`, and a smoke check runs `--fuzz 500` when
  `crates/verne/syntax/`, `tools/typescript/src/difftest.ts` or its oracle (`tools/julia/difftest/`) changes. Both are skipped, with a warning, when the reference Julia (`tools/reference_julia`)
  isn't on the PATH ([PITFALLS.md](../../../../docs/PITFALLS.md)).
- **The operation tables:** `tools/typescript/src/difftest_gens.test.ts` checks that the operations this
  driver names are those of [`tools/typescript/lib/difftest_gens/syntax.ts`](../../../../tools/typescript/lib/difftest_gens/syntax.ts)'s
  `CRATE` and of `syntax.jl`.
