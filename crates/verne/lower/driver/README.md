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
- `run T`: the program `T` (in hex) run through lowering from Base's process (`lower::base_source::base_process`,
  the small prelude run as Base's, #2748; the `verne` binary reads the same process from `stored`'s bytes) by
  `lower::run::run_program_from_with`, so a call a builtin defers reaches rc1's method. Its foreign calls (`ccall`)
  are answered by the binding of the platform the reference profile names
  (`semantics::profile::reference().platform`, `platform::Reference`, ADR 0010, #2481), with the
  in-memory host part, as conformance and the binary answer them. Building that process costs
  about 2.7 ms of CPU a case (difftest lower, 2084 cases: 17.0 s before, 20.8 s after). The `difftest`
  profile's fuel: 100,000 steps a statement today). It prints its outcome as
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
  (`lower::run::run_program_from_with` with `Root::Machine`, #921). The two evaluators are proved to agree
  (`eval`'s `lemmas/Agree.antt`); `difftest.ts lower` draws `run` and `mrun` alike, so both roots are
  checked against Julia.
- `piped M T`: the program `T`, one top-level statement, through a broken pipe (#3844): write `k` fails where bit
  `k` of the word `M` is set. The answer is `run`'s, each write whole, from the machine told as a host tells it
  (`advance_told`). Three more runs, each under a `Listed` of its own with the same replies, must agree with it
  wherever they support the program, or the answer is `differs` and all four: the machine on the statement's
  code alone (`s_eval_ir_under`), `reval` and, on M4's forms, the tree evaluator. These three have no bodies of
  Base's methods, so they refuse a program that calls one.
- `ir T`: the program `T` (in hex), each top-level statement lowered as `run` lowers it, with the
  globals that exist when it is reached, and then run. It prints, in hex, `top` and the statement's
  code (a line `slots` and its slots' names, then a statement a line, as `ir`'s `Show` writes them),
  then `body` and the code of each method the statement defines; `error` where a statement doesn't
  lower, which ends it, as an exception does. Each statement runs by `lower::run::run_one_with`, its
  foreign calls answered by the reference platform's binding, as `run`'s are. It isn't part of the difftest: it is
  [`tools/typescript/src/ir_parity.ts`](../../../../tools/typescript/src/ir_parity.ts)'s, which compares it with
  Julia's `Meta.lower` (#368).
- `ir T base`: the same, each statement first expanded as `Base`'s own code (`lower::in_module`,
  #2449), so Base's annotation macros resolve by their bare names. The Base inventory
  (`docs/design/base-inventory.md`) lowers `base/`'s statements so.
- `notes T`: the notes on the program `T` (in hex), with nothing lowered or run (#3913): what its annotations
  claim (`lower::notes::notes_of`), in hex, a line a note, as `xir`'s `Show` writes one
  (`12 as written: part 4..30 @inbounds`: the site of the definition whose code it speaks of, or `top`; which of its
  methods, all if nothing is said; `generator 12` or `filter 12` for a generator's closures; the whole body or a part; the annotation's bytes; its claim). A module's statements are read as the program's own. `notes T base`
  reads them as `Base`'s own code. It isn't part of the difftest.
- `premises T`: the program `T` (in hex) run from a new process (`run_program_from_with` from `eval::process::start`, no prelude; foreign calls answered as `run`'s), then the load checks of `sub_env`'s store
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
