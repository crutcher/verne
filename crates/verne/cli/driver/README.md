# cli_driver_unproved: a syntax error's report, and a statement under a live connection, a line at a time

Runs [`cli`](..)'s syntax error report, its path resolution, and one statement through the tree evaluators and the
session, on lines of standard input, for the differential test against Julia
([`tools/typescript/src/difftest.ts`](../../../../tools/typescript/src/difftest.ts) `cli`). What it runs is proved; this
driver is unproved because it only reads, compares and writes.

## Running it

```sh
bazel build //crates/verne/cli/driver:cli_driver_unproved
printf 'showerror %s\n' $(printf 'x = (1 +' | xxd -p) | bazel-bin/crates/verne/cli/driver/cli_driver_unproved
```

- **Input:** one operation a line, with a text as its bytes in hex, the most significant first.
  - `showerror t` and `showerrorany t`: `t` lexed, parsed and validated
    (`syntax::validate::parse_validated`), then `cli::parse_error_text` of its diagnostics, the file
    named `FILE`. The two take their texts from different generators.
  - `stderr t`: all that `verne FILE` writes to stderr for `t` when it ends in a syntax error
    (`cli::stderr_report`); `other` for another ending, and `refused` when verne refuses a statement
    before the error, which agrees with any answer (#5).
  - `abspath c p`: the path Julia opens for `p` with the working directory `/` and `c`.
  - `live M t`: `t`'s one statement run three times over a connection whose host fails write `k` where bit `k` of
    the word `M` is set, and says so only when the write reaches it (#3852): by the session on the machine, stepped as
    the binary steps it (`step_heeded`), and by lowering's `reval` and eval's tree evaluator in the machine's place,
    under the binding the session itself tells (`session::Telling`) and the binary's foreign one (`Hosted`). The
    answer is the session's outcome and what it printed, as lower's `piped`; `differs` and all three if a tree that
    ran the statement ended otherwise or sent other writes. Then a bar and what each tree did,
    ` | reval ran eval refused`, which the difftest takes off and counts: eval's tree has M4's forms alone, no `let`,
    `if`, loop or `try`, so it refuses most of the generated statements, and `reval` refuses one that calls a method
    of Base's (lower's `piped` holds it to the machine on the same code). An `IOError`'s code and
    message aren't compared, nor what is left in the foreign binding.
- **Output:** the text in hex, or `ok` when no diagnostic is an error.
- **Exit code:** 1 if reading or writing fails, and 0 otherwise.

## How it is checked

- **Tests** (`src/tests.rt`, #1189): `main` is a thin host over `respond`, the driver's answer to its
  whole input, and the tests check `respond` on cases from the regression file, against what the driver
  wrote for them when the difftest agreed with Julia.
- **Unproved,** and tested only through the differential test.
- **The oracle,** [`tools/julia/difftest/cli.jl`](../../../../tools/julia/difftest/cli.jl), gives `sprint(showerror,
  err)` of JuliaSyntax's `ParseError` from `parseall`, warnings alone ignored, as `include` does; and
  for `stderr`, `include_string`'s `LoadError`, its frame and its line; for `live`, `programs.jl`'s `piped`.
- **The operation tables:** `tools/typescript/src/difftest_gens.test.ts` checks that this driver's operations
  are those of [`tools/typescript/lib/difftest_gens/cli.ts`](../../../../tools/typescript/lib/difftest_gens/cli.ts)'s `CRATE`
  and of `cli.jl`.
