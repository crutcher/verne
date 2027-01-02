# Julia's own tests, as programs (#2551)

Julia's `Test` is one of the last things Verne will run, so its tests are taken apart instead: each
`@test ex` of a test file of the reference Julia becomes a small program that runs the setup `ex` needs
and prints `repr(ex)`, and each `@test_throws T ex` one that ends with `ex`'s error. A comparison
(`a == b`, `a ≈ b`, `a < b <= c`, `A <: B`, `isequal(a, b)`, under a `!` or not) evaluates each term
once, as Test does, and prints the verdict and then each term's `repr`, a line each (#2557): a Verne
that computes both sides wrong in the same way still differs. What a program should give is what the
reference Julia gives when it runs it, never the test's own claim. Verne runs each program twice, with
`--recursion` and with `--machine`, and agrees only if both do.
`tools/typescript/src/julia_tests.ts` extracts, runs and checks them; `tools/typescript/lib/julia_tests.ts`
says how the setup is picked.

- A test inside a helper function (`function test_get(…) … @test … end`, called later as
  `test_get(TestAbstractArray)`) runs from the first statement after the function that calls it: the
  program defines the function with that test as its last lines and each other test `nothing`, then
  makes the call. Another helper function the program needs comes with each of its tests `nothing`. A
  function nothing calls keeps its tests skipped as `function`. A module of the file that holds tests
  (`module TestMod7648 … @test … end`) is setup the same way for a later test that reads it, each of its
  tests `nothing`.
- A test that keeps a `@test_throws`'s result, `ex = @test_throws T f(x)`, and a later test that reads
  it (`ex.value.msg`): the first is a `@test_throws` program, and in the later one's setup `ex` is
  `(; value = <the exception>)`, which is all of Test's result such a test reads. A program whose frame
  binds `repr` (`let repr = sprint(…)`) prints with `Base.repr`.
- [`files.txt`](files.txt): the reference Julia's commit the tests are read at, and the files in the
  corpus. It moves with `tools/reference_julia`.
- [`passing.txt`](passing.txt): the expected-pass set, `ID<TAB>HASH` (the program's text's SHA-256, 16
  digits), an id being `PATH:LINE` of the test (`#N` after it for the N-th test on a line). It only
  grows: `julia_tests.ts check` fails for a program in it that no longer agrees with Julia, is no
  longer extracted, or is extracted otherwise; `julia_tests.ts run --update` adds the programs that
  agree. A program leaves the set only by hand, with the reason in the commit. The full presubmit runs
  `check --all`, after the `verne` binary is built: the set and every other program too, so that one a
  change turned from refused into a wrong answer fails as a difference that isn't known (#3223). From
  that report it writes the tree's coverage map, which the merge queue commits onto each batch as
  `docs/design/julia-tests-coverage.json` (`merge_queue.ts coverage`, #3236): main's map is main's own.
- A name the program reads that neither the file, Base nor Core defines (a package's macro too,
  `@dateformat_str`; not a dotted operator, `.+`) keeps the file's `using` lines before the test, but of
  a whole package's `using` (`using Random, LinearAlgebra`) only the packages that export such a name,
  by `tools/julia/julia_tests_exports.jl` in the reference Julia, Test, and those that don't load: a
  program that reads only `Random`'s `randstring` doesn't load LinearAlgebra too. A name a `using` picked
  as setup binds needs no other line. When no line binds a name, the reader took a local name for one
  from outside, and the program runs without them: Julia's run says which it was.
- A test whose names come from a helper file that its test file `include`s (`testhelpers/OffsetArrays.jl`)
  loads that file from the exported tree, `include("../src/COMMIT/test/testhelpers/…")`, after `using Test`
  (a helper may use Test's macros itself); a path given as
  `joinpath(@__DIR__, "…")` is joined the same way. Only an include in the file's top level or a block
  that holds the test counts: one inside an earlier `@testset` loads a helper for that testset's tests.
  Verne lacks `include` (#2355), so these programs are refused for now, as `lacks include`.
- Verne stopping at `UndefVarError` for a Base or Core name the program reads (or a macro's), where
  Julia doesn't, is a refusal (`lacks NAME`), not a difference: Verne lacks the name.
- [`known_differences.txt`](known_differences.txt): programs on which Verne is known to differ from
  Julia, `ID # why, #ISSUE`, each for a filed bug. A run counts them as `known`, not `differ`; `check`
  runs them too and fails for one that no longer differs, which then leaves the list.
- `no_throw`: a `@test_throws` program that the reference Julia runs without throwing. The extractor
  dropped something the test needs, so the program tests nothing of Verne, and it isn't counted as Verne's.
  Since #3135 a test before it that changes a name in place (`@test pop!(s, 1) == 1`, a stream's `read`,
  `write`, `seek` or `close`, `Core.eval(M, …)`) is setup, and so are `Base.delete_method`,
  `Base.delete_binding` and `M.eval(…)` statements on the names the program reads. The rest (30 of the 63
  at 31c5bbd047) are the extractor's known limits:
  - a helper function's test made from a call that never reaches it: another method of the function
    (test/abstractarray.jl:660–681), or arguments that take the other branch (test/char.jl:250);
  - a branch rc1 doesn't take on this machine: `if Int === Int32` (test/combinatorics.jl:94),
    `stdout isa Base.TTY` (test/misc.jl:954), an odd `typemin` (test/mpfr.jl:957), Windows' `cwstring`
    (test/strings/basic.jl:1594–1595);
  - a test inside an inner `module` of the file, whose names the program reads in `Main`
    (test/syntax.jl:4187, 4188, 4231; test/reflection.jl:1581, 1583);
  - a method an `@eval` statement defines (test/worlds.jl:797, 819, 848, 849);
  - a change no call names: `String(v)` takes `v`'s memory (test/strings/basic.jl:1165), `collect` of an
    `Iterators.Stateful` consumes it (test/iterators.jl:848), a `global x = …` in a function assigns the
    imported `x` (test/core.jl:8788), `@goto`/`@label` around a definition (test/syntax.jl:1980);
  - not yet read: test/reflection.jl:751, test/misc.jl:1048–1049.
- [`areas.tsv`](areas.tsv): which area of Julia's code each test file tests, for the coverage map
  (#2541, #2862): `PATTERN<TAB>ROOT<TAB>GROUP<TAB>FILE`, the first matching row winning
  (`test/strings/*.jl` is `base/strings/`, `stdlib/*/test/*.jl` the package). `julia_tests.ts coverage
  [--json OUT]` counts the last run's verdicts by test file and by area with it.

The programs themselves are generated, not kept: they are a function of the commit and the extractor,
written to `build/julia_tests/programs/` with the last run's report (`build/julia_tests/report.tsv`:
each program's id, verdict, hash and detail). Julia's runs are remembered in the reuse store.

    bazel build //crates/verne/cli/verne
    bun tools/typescript/src/julia_tests.ts run             the files' programs, tallied
    bun tools/typescript/src/julia_tests.ts run --update    the same, and what agrees joins the set
    bun tools/typescript/src/julia_tests.ts check           the set, which must still agree

Each result is kept as it comes, in `report.rows` beside the report: the same command after a stop goes on with the rest.
Exit 3 says that results are still missing. With `--part K/N` a run does one of N fair parts, and
`julia_tests.ts join ROWS...` makes the report of them all.
    bun tools/typescript/src/julia_tests.ts check --all     the same, and no other program may newly differ
    bun tools/typescript/src/julia_tests.ts survey          what every test of test/ and stdlib/ needs
    bun tools/typescript/src/julia_tests.ts survey --files  the same, per file: which to add next
    bun tools/typescript/src/julia_tests.ts rank            the call graph, the dependency order, and the blockers ranked

For a count in minutes, `VERNE_BATCH` names the binary that runs many programs from one start
([`cli/batch`](../../../crates/verne/cli/batch/README.md)). `VERNE_BIN` names another `verne`.

`rank` reads the call graph of the last `run`'s programs first: the Base, Core and stdlib functions each
calls, and those they call, from the reference Julia's inference (`tools/julia/julia_tests_calls.jl`).
From it, under `build/julia_tests/`:
- `order.tsv`: the programs in dependency order, a program before every program whose reach holds its
  own. `check` reports failures in this order.
- `functions.tsv`: each function, whether Verne has it, and how many programs (and refused programs)
  call it and reach it.

Then it gives each refused program its blockers. One is the refusal code Verne printed (`[R3001]`, named
by #2544's `tests/refusals/registry.tsv`). Until every refusal has a code, a stand-in is used too: the
names Verne lacks (`x = (NAME)` doesn't run) among the Base and Core names the program reads and the
functions it calls, and the modules its `using` and `import` lines load that Verne can't (the line run
alone fails), as `load:PATH` (`load:Random`, `load:Base.Ryu`; `load:.` for the program's own modules).
Each blocker's row in `rank.tsv` counts:
- the programs it blocks;
- those it alone blocks;
- its step in the greedy order, which frees the most programs at each step;
- what has it downstream in the call graph: the refused programs and the functions Verne lacks that
  need it through functions Verne lacks (one Verne has is a leaf), and those it alone blocks so.

`rank_issues.tsv` counts the same by issue. A code's issue is the registry's, and a name's is in
[`blockers.tsv`](blockers.tsv) (`BLOCKER<TAB>#N<TAB>why`), which the feature-order review keeps. The
review reads `rank_issues.tsv` into the schedule's Rank.
