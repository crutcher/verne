# run_conformance: M4's and M5's programs against Julia

Each program in [`tests/conformance/run`](../run) runs through `cli::interpret` by each evaluator, the core of
`verne FILE` (#291). It must give the status and output that the reference Julia (1.14, `tools/reference_julia`) gives (#292).

Each program of several files in [`tests/conformance/multi`](../multi) (#2355) runs through `cli::session`, with a
host that serves its includes from the folder's files (`src/multi.rt`), against its `main.out` and `main.err`.
`cli::interpret` stays a function of one source: an `include` needs a host to serve the file, which the session has.

## What it checks

- **Which crate:** [`cli`](../../../crates/verne/cli), and through it the lexer, parser, `ast`, `lower` (each
  statement lowered, #335) and `eval`.
- **Which claims:** a program's printed output (byte for byte, or by the float relation for a `float` program), lowering's warnings as Julia's console
  logger renders them (`cli::render_logs`, the file named `FILE`; the binary names it by its absolute path, as Julia
  does, #487, and `tools/typescript/src/binary_check.ts` checks that), and how it ends: `ok`, or Julia's whole
  first `ERROR:` line after `ERROR: LoadError: ` (#367), such as `MethodError: no method matching
  +(::Nothing, ::Int64)`, against `cli::report`'s text, which `verne` prints.
- **On what data:** hand-written programs over M4's and M5's subsets. They cover:
  - wrapping arithmetic and its errors (`÷ 0`, typemin `÷ -1`);
  - bit operations and shifts;
  - comparisons and their chains, with Julia's evaluation order;
  - `&&` and `||`, including non-`Bool` operands;
  - globals and blocks;
  - `Bool`'s own arithmetic;
  - printing of each value;
  - Float64 literals, arithmetic with promotion, and printing;
  - M5 (#340): `if`, `elseif`, `?:` and `while` with `break` and `continue` (`control_flow`); `for` over
    ranges, tuples and a number, nested and with two specs (`loops`); tuples, their comparisons,
    destructuring and the swap (`tuples`); ranges (`ranges`); `let`, `local` and `global`
    (`scopes_let`); `end` and `begin` in an index (`index_end`, #417); tuples and ranges ordered (`tuple_order`, #419); soft-scope warnings at their first assignment (`soft_scope`, #367); and the errors `BoundsError` (`bounds_error`, `destructure_error`) a lowering
    error after what runs before it (`lowering_error`); and an unassigned local's `UndefVarError`, which names local scope (`undef_local`, #570). None uses a string literal: strings are M10's.
  - `Core.Intrinsics`' float functions by their paths (#1595). Julia has two profiles for an intrinsic:
    compiled code, and at top level (or called as a value) its interpreter, which calls C, with other NaNs
    (ADR 0008's note on #923: `ceil_llvm` keeps a signalling NaN, `fptosi(1e300)` is 0, `muladd_float` is
    unfused). Verne follows compiled code in a function, and refuses a top-level call or a call through a
    value where the profiles differ. So `intrinsics` calls each inside a function, its arguments from
    the top level so that none folds at compile time, and has the NaN edges; `intrinsics_top_level`
    calls them at top level only on values where both profiles agree, and Verne refuses the others
    (#1648: `unsupported/intrinsic_top_level_profile.jl`, `_fptosi.jl`, `_muladd.jl`).
    `intrinsic_values` (#1607) has them as values: their type, printing, `===` and dispatch, and calls
    through them, which Julia's interpreter runs; Verne refuses such a call where the profiles differ
    (`unsupported/intrinsic_value_profile.jl`, `unsupported/intrinsic_value_muladd.jl`).
    `intrinsic_types` (#1650) names their types by the paths `Core.IntrinsicFunction` and `Core.Builtin`,
    and `intrinsic_type_methods` writes methods and a struct field on them.

  The folder's default comparison modes are `paths merged` ([`compare_defaults.txt`](../compare_defaults.txt),
  #1535): the file's path written `FILE`, and, for a program that writes to stderr before it ends (one
  that warns), a `.merged` file, which `tools/typescript/src/binary_check.ts` uses: Julia's output with both
  streams in one pipe, in order, up to its first `ERROR: ` (#957). A program's `# compare:`
  header names other modes (`tools/typescript/src/compare.ts`).
- **How Verne's text is held to Julia's** ([`src/compare.rt`](src/compare.rt), #1634, #1571): by the
  program's modes, read in-process as compare.ts reads them (its header, else its folder's default
  from the embedded [`compare_defaults.txt`](../compare_defaults.txt)), after its entries in
  [`profile_differences.txt`](../profile_differences.txt) (what no tolerance absorbs, Julia's
  interpreter against compiled code) make Julia's line Verne's. An `exact` program is compared byte
  for byte; a `float` one by the float relation (docs/design/fidelity.md, "Float and exact tests"):
  each Float64 that `show` writes within 4 ULPs, any NaN equal to any NaN, `Inf` only to `Inf`, all
  other text byte for byte. Here a Float32 agrees only with its own text, which is stricter; Verne
  prints none yet. The renaming modes, `worlds`, `gensyms` and `addresses` (#1571), rename Verne's
  text as compare.ts renamed Julia's when it was recorded; both sides run the cases of
  [`rename_cases.txt`](../rename_cases.txt). `paths` and `merged` already hold (Verne names the file
  `FILE`; `merged` is `binary_check.ts`'s). **`frames` and `untraced` (#1544):** a `reports/`
  expectation records the user's frames of Julia's stack trace. Verne writes no trace yet (#1699), so
  those programs are `untraced` by their folder's default, and the expectation's trace is cut before
  the comparison (`without_trace`); a trace on Verne's side fails, as a stale mark.
  Each `.out` file is the status line, then the warnings (none for most), then what the program printed. `tests/conformance/regenerate.sh` writes it by running
  `julia FILE`, and presubmit checks that regenerating changes nothing.
- **Both evaluators** (#921, #1566): every program runs by the recursion and by the machine
  (`cli::interpret_deep_with(prelude, root, …)`, from the prelude run once per test, `cli::Prelude`,
  #3230; one run gives both the output and stderr), which must give the same text, byte for byte, before it is held
  against Julia's; a difference prints both. `both_evaluators_agree_on_every_run_program_part_1`
  to `_4`, `_syntax_error`, `_report` and `_refusal` (checker `Roots`) hold the two to each other on every program
  of `run`, `syntax_errors`, `reports` and `unsupported`, Julia aside, so a program known to differ from
  Julia isn't let off; a test for each directory, and `run` in parts (`corpus::run_part`, #3230), each
  under the limit for one test. That limit is Rattle's runner's, not Bazel's: `run_tests.sh` stops a test
  after its SECONDS argument, 60 unless the target's `args` give it (this one's: 120). `runs_as_julia`
  is in two parts too: `runs_as_julia_part_1` and `_part_2`.
- **The copied prelude** (#3230): `the_copied_prelude_runs_as_a_fresh_one_part_1` and `_2` (checker
  `Copies`) run each run/ program from the copy and from the prelude run for it (`cli::interpret_deep`,
  the proved path), by the recursion, and hold the two texts equal. `interpret_deep_with` has no
  contract yet, so this checks every run/ program at each build; the two parts take about 6 s and 11 s.
- **World ages up to renaming** (#3540, layer B3; [`src/worlds.rt`](src/worlds.rt)): run/'s world-age
  programs (`world_count_*`, `try_world_leave`, `const_redefinition_world`, `import_reader_world`) run from
  Base's process by both evaluators through two bindings, the refusing one, which echoes a version's number,
  and the order-only one (`eval::foreign::Ranking`), which answers its rank among the versions asked so far.
  Each ends with a value and prints the same, byte for byte, under both: the programs print only how two
  world ages compare. A program that prints its world ages shows their ranks (1, 2, 2, 3). The cli's binding
  stays the echoing one; the order-only binding is the tests' alone.
- **A pointer's integer is the binding's** (#3380 K2; [`src/pointers.rt`](src/pointers.rt)): a program that
  casts a pointer into a cell to `UInt` and back runs from Base's process by the machine through the refusing
  binding (the stock digits) and the moving one (`eval::foreign::Moving`, the stock digits moved up by 2^40):
  it prints another integer under each, and loads through the pointer it gets back under both.
  It also retypes the pointer and moves it by bytes (`add_ptr`, `sub_ptr`), and `run/ptr_null.jl` compares Base's
  `C_NULL` (the prelude's, #3380 K3): neither asks the binding anything.
- **Who can tell two runs apart** (#4037; [`src/observers.rt`](src/observers.rt)): pairs of programs that
  differ by one silent statement, for the table in [eval's README](../../../crates/verne/eval/README.md): a
  binding with no memory left shows an unused cell, and a world number shows an unused method, by both
  evaluators.
- **Known differences:** [`run/known_differences.txt`](../run/known_differences.txt) lists the
  programs that must still differ; none do now. One that starts to agree fails the test until it
  leaves the list.

## Running it

```sh
bazel test //tests/conformance/run_check:run_test --test_output=errors
```

- **On success:** the log says `run: N agree, and M differ as known`, once for Julia and once for the
  evaluators against each other.
- **On a failure:** the log names the program, then what `verne` gives and what Julia gives.
- **To add a program:** add `run/NAME.jl` and run `tests/conformance/regenerate.sh`, with the reference
  Julia on the path.

## How it is checked

- **Proved marks:** the crate is `#![total]` and `#![never_panics]` (#950). Each checker's `agrees` ends
  whenever two more locks may be taken (`total_if { 2 < this-call.lock_limit }`), because `cli`'s
  `interpret_deep_with` runs the program on a thread of its own. The tests print, so they are `#[partial]`.
- **Tested:** a changed expectation (`globals.out`'s `202` as `203`) made it fail, naming the program
  and both outputs. With `floats.out`'s `0.30000000000000004` written `0.3` it passed (one float
  apart), and written `0.31` it failed, saying `180143985094819 floats apart (at most 4): 0.31 against
  0.30000000000000004`. `the_float_relation` runs every row of
  [`compare_cases.txt`](../compare_cases.txt) (a near miss, a real difference, NaN against NaN and
  against a number, signs, Float32), the file `compare.test.ts` runs too, so a case added there is
  tested on both sides (#1771); a wrong verdict in it (`3` against `4` as `agree`) failed the test.
  `modes_and_profile_differences` holds the header and folder reading and the profile entries; with the tolerance set to 0 the near misses
  failed. A byte appended to the machine's text on some programs made both checks fail,
  each printing `the evaluators differ` with both texts (#1566).
- **The expectations:** presubmit regenerates them from the reference Julia, so they can't drift from
  Julia's (a `float` program's is kept where the new run agrees with it by the float relation).
