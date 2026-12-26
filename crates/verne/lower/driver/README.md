# lower_driver_unproved: lower's scope resolution, for the differential test

Reads lines of standard input and resolves each case's scopes with [`lower`](..), for
[`tools/typescript/src/difftest.ts`](../../../../tools/typescript/src/difftest.ts) `lower` (#334).

## Running it

`bazel build //crates/verne/lower/driver:lower_driver_unproved`, then lines on standard input:

- `scopes KNOWN T`: the top-level expression `T` (its bytes in hex), with the globals in the bitmask
  `KNOWN` (bit 0 `x`, 1 `y`, 2 `z`, 3 `i`) already defined. It prints `L:` its locals, `W:` the
  names it warns about, and `E:` its lowering error (`both:x` for E1, `enclosing:x` for E2, `-` for
  none), each sorted; on an error, the error alone, as Julia stops there. A source that doesn't
  desugar prints `bad`.
- `run T`: the program `T` (in hex) run through lowering from a new process (`lower::run::
  run_program`, the `difftest` profile's fuel: 100,000 steps a statement today). It prints its outcome as
  [`driver_outcome`](../../../../tests/driver/outcome) writes one (`error` for a lowering error,
  `outoffuel`; a tuple is `t` and a range `r` and its printed text in hex), then what it printed to
  standard output in hex (`-` for nothing). With a syntax error, the statements before it run first,
  as Julia's `include` runs them (`cli::before_error`): an exception there is the outcome, and
  otherwise `error`.
- `types T`: the same, for the programs that ask about types (`typeof`, `isa`, `<:` over defined
  abstract types and structs, #740), which `difftest.ts lower` generates as an operation of their own.
- `irun T`: the same, for indexed assignment's programs (#2090): a mutable struct whose `getindex`,
  `setindex!`, `firstindex` and `lastindex` print what they are given, assigned through `a[I…] = v`,
  `op=`, splats and chains (`genIndexRunProgram`), an operation of their own in `difftest.ts lower`.
- `mrun T`: `run T`, with each statement run by the machine instead of the recursion
  (`lower::run::run_program_by` with `Root::Machine`, #921). The two evaluators are proved to agree
  (`eval`'s `lemmas/Agree.antt`); `difftest.ts lower` draws `run` and `mrun` alike, so both roots are
  checked against Julia.
- `ir T`: the program `T` (in hex), each top-level statement lowered as `run` lowers it, with the
  globals that exist when it is reached, and then run. It prints, in hex, `top` and the statement's
  code (a line `slots` and its slots' names, then a statement a line, as `ir`'s `Show` writes them),
  then `body` and the code of each method the statement defines; `error` where a statement doesn't
  lower, which ends it, as an exception does. It isn't part of the difftest: it is
  [`tools/typescript/src/ir_parity.ts`](../../../../tools/typescript/src/ir_parity.ts)'s, which compares it with
  Julia's `Meta.lower` (#368).
- `ir T base`: the same, each statement first expanded as `Base`'s own code (`lower::in_module`,
  #2449), so Base's annotation macros resolve by their bare names. The Base inventory
  (`docs/design/base-inventory.md`) lowers `base/`'s statements so.
- `prelude T` runs the source through `base_source::run_base`. On success it prints the sealed
  bodies in hex. Each starts with `body N V S` for the argument count (including self), vararg
  flag (0 or 1) and definition offset (`-` if absent), then slots and statements as for `ir`.
  A failed run gives the hex of `error` and a newline. The display is for inspection and small
  fixed examples. It does not escape delimiters inside names or literals.
- `premises T`: the program `T` (in hex) run as `run` runs it, then the load checks of `sub_env`'s store
  premises (#1313, `types::premises`) on the store and declarations it leaves. It prints `ok`, or the
  names of the checks that fail. It isn't part of the difftest. It checks the stores that real
  programs build: on 2026-12-24, all 477 `.jl` programs under `tests/conformance` printed `ok`.
  To repeat that, write one `premises HEX` line a program and run the driver under
  `tools/shell/probe.sh --mem 1G`.

The oracle is [`tools/julia/difftest/lower.jl`](../../../../tools/julia/difftest/lower.jl).

It is `_unproved` because it only reads and writes: the resolution it calls is proved. Proving its
input and output would follow #313 (`verne`'s I/O).

## How it is checked

- **Tests** (`src/tests.rt`, #1189): `main` is a thin host over `respond`, the driver's answer to its
  whole input, and the tests check `respond` on cases from the regression file, against what the driver
  wrote for them when the difftest agreed with Julia.
Through the differential test, which compares its output with Julia's for each case.
