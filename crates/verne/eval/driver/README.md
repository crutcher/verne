# eval_driver_unproved: M4 programs and builtins, a line at a time

Runs M4 programs, and calls [`eval`](..)'s builtins, on lines of standard input, for the differential test against Julia
([`tools/typescript/src/difftest.ts`](../../../../tools/typescript/src/difftest.ts) `eval`). The interpreter is proved; this driver is
unproved because it only reads and writes. The cases come from
[`tools/typescript/lib/difftest_gens/eval.ts`](../../../../tools/typescript/lib/difftest_gens/eval.ts) and, for `run`'s M4
programs, `common.ts`'s `genM4Program` (#1989).

## Running it

```sh
bazel build //crates/verne/eval/driver:eval_driver_unproved
printf 'call 2 2 1 1 1 1 0 0\ncall 20 2 0 ffffffffffffffba 1 0 0 0\n' | bazel-bin/crates/verne/eval/driver/eval_driver_unproved
# true -
# nothing 2d373066616c73650a
```

- **Input:** one operation a line.
  - `run t`: the program `t` (its bytes as a number in hex), parsed, converted by `ast::to_expr`,
    and run by `eval::run` with the `difftest` profile's fuel ([`semantics`](../../semantics), 100,000 today). `error` if it doesn't parse, `none` if it has no `Expr`.
  - `piped m t`: the same through a broken pipe (#3844): write `k` fails where bit `k` of the word `m` is set.
    What is printed is each write whole, a failed one's too.
  - `floatlit t`: the literal `t` (its bytes in hex) run as a program: `f` and its float's bits
    in hex, or how it ends (`error` if it doesn't parse).
  - `call k n t1 v1 t2 v2 t3 v3`, each word in hex:
    - `k` is the builtin's index in [`tools/julia/difftest/eval.jl`](../../../../tools/julia/difftest/eval.jl)'s
      `NAMES`, which the driver's `name` lists in the same order.
    - The call takes the first `n` values (at most three).
    - Each value is a tag and a word: `0` an `Int64` (the word), `1` a `Bool` (the word's low bit),
      `2` `nothing`, `3` a `Float64` (the word's bits), `4` to `12` an integer of another width
      (#1645: `UInt8`, `Int8`, `UInt16`, `Int16`, `UInt32`, `Int32`, `UInt64`, `Int128`, `UInt128`, the
      word cut or extended to it).
    - Kinds that are no numbers (#2057): `13` the symbol `:s`, `14` the type `Int64`, `15` the tuple
      `(w, isodd(w))`, `16` the range `1:(w % 4)`, `17` an instance of a struct without fields
      (`DifftestS()`), `18` a function (`difftest_f`).
  - `seq k n t1 v1 t2 v2 t3 v3` (#2057): a `call` line whose `k` is among `eval.jl`'s `SEQ_NAMES` (the
    driver's `seq_name`): `length`, `getindex`, `first`, `last`, `iterate`, `lastindex`, `firstindex`,
    which `call`'s names (the table's `fuzz` rows) leave out.
  - `str k n a1 a2 a3`, each word in hex (#2120): string builtin `k`, its index in `eval.jl`'s `STR_NAMES`
    (the driver's `str_name`), on the first `n` arguments. An argument's first hex digit is its kind and
    the rest its payload: `1` an `Int64` (16 digits), `2` a `String` (its bytes as hex pairs, so zero
    bytes survive), `3` a `Char` (Julia's word, 8 digits), `4` a `UnitRange{Int64}` (its first and last, 16 digits each). The outcome, then the printed bytes.
    `difftest.ts` lets a refusal (`Unsupported`) agree with any answer here, and `--tally` counts them
    by Julia's answer: the string functions still missing.
  - `intr k a b c`, each word in hex (#1539): float intrinsic `k`, its index in `eval.jl`'s `INTRINSICS`
    (the driver's `intrinsic_name`: `bitcast` twice, to `Int64` and to `Float64`), called by its
    `Core.Intrinsics` name through the builtins' table on floats of bits `a`, `b`, `c` (as many as it
    takes), after the type that `fptosi`, `sitofp`, `bitcast` and `have_fma` take first (`sitofp`'s and
    `bitcast`'s to `Float64` operand is the `Int64` `a`; `fpiseq`, 23, takes two floats). Its outcome alone,
    one word; the oracle calls each intrinsic compiled, from a closure, since Julia's interpreter calls C
    for one, with other NaNs.
  - `iintr k t a u b`, each word in hex (#2733): integer intrinsic `k`, its index in `eval.jl`'s
    `INT_INTRINSICS` (the driver's `int_intrinsic_name`: `add_int` 0 to `not_int` 17, then the shifts and
    `checked_*`, to `checked_urem_int` 30), called by its name
    through the builtins' table on the values `value` makes of tag `t` and word `a` and, for all but
    `neg_int` and `not_int`, of `u` and `b`. The generator draws integer tags (`Int64`, `Bool`, the other
    widths), the second the same as the first seven times in eight. Its outcome alone, one word
    (`ErrorException` for operands of two types, `DivideError` from a `checked_*` division, a tuple from
    `checked_sadd_int` to `checked_umul_int`); the oracle calls each intrinsic compiled, from a closure,
    and answers `Unsupported` itself where eval's `int_intrinsics` refuses, so that no division by zero
    reaches it.
  - `cintr c t u b`, each word in hex (#2733, layer 3): conversion `c`, its index in `eval.jl`'s
    `CONVERSIONS` (the driver's `conv_name`: `trunc_int`, `sext_int`, `zext_int`, `uitofp`, `sitofp`,
    `bitcast`), called by its name through the builtins' table on the type of tag `t` (`conv_type`: `value`'s
    numeric tags' types, 19 `Char`, any other `String`) and the value of tag `u` and word `b` (`value`'s, and 19
    a `Char` of the word's low 32 bits). Its outcome alone, one word (`ErrorException` where the widths or
    sizes don't fit); the oracle answers `Unsupported` itself where eval's `int_intrinsics::convert` refuses.
- **Output:** two words a line.
  - The outcome: `i` and an `Int64`'s word in hex, `f` and a `Float64`'s bits (`fnan` for a NaN
    from a call of three or more, whose payload Julia doesn't fix), `true`, `false`, `nothing`, or the exception's
    name (`DivideError`, `DomainError`, `InexactError`, `MethodError`, `UndefVarError`, `TypeError`, `StackOverflowError`,
    `StringIndexError`, `BoundsError`, `Unsupported`); `s` and a string's bytes, `c` and a character's, `t` and a
    tuple's printed text, each in hex.
  - The bytes printed, in hex, or `-` for none.
- **A line of fewer than two words gives no output line,** so the answers no longer line up with
  the input; `difftest.ts` stops when the counts differ.
- **Exit code:** 1 if reading or writing fails, and 0 otherwise.

## How it is checked

- **Tests** (`src/tests.rt`, #1189): `main` is a thin host over `respond`, the driver's answer to its
  whole input, and the tests check `respond` on cases from the regression file, against what the driver
  wrote for them when the difftest agreed with Julia.
- **Unproved,** and tested only through the differential test.
- **The oracle,** [`tools/julia/difftest/eval.jl`](../../../../tools/julia/difftest/eval.jl), looks each name up in
  Julia's `Base`. It calls the function on the values as a tuple, and captures what it prints.
- **The operation tables:** `tools/typescript/src/difftest_gens.test.ts` checks that this driver's
  operations are those of `tools/typescript/lib/difftest_gens/eval.ts` and of `eval.jl`. The names are listed twice, in `eval.jl`'s `NAMES` and the
  driver's `name`; a mismatch shows up as differences in the test.
