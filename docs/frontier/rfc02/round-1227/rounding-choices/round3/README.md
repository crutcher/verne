# What a numerical test can distinguish

The [plan](PLAN.md) gives the selection rules and the predictions in the order they were made. The published assertion and the constructed conversion probe are separate. [cases.jl](cases.jl) supplies the actual proof inputs.

## Reproduce

Run from the repository root on this Linux x86-64 machine with `EVAL_WORK` pointing to an existing scratch directory. The first command reproduces the main result. Run the other commands separately for the source screen and the unsuccessful boundary searches.

```sh
nice -n 19 taskset -c 17 bun docs/frontier/rfc02/round-1227/rounding-choices/round3/run.ts
nice -n 19 taskset -c 17 bun docs/frontier/rfc02/round-1227/rounding-choices/round3/run.ts screen
nice -n 19 taskset -c 17 bun docs/frontier/rfc02/round-1227/rounding-choices/round3/run.ts controls
```

Use an available CPU instead of 17 elsewhere. The driver prints a new scratch directory for each invocation. It requires Bun, Julia 1.14.0-rc1 and the installed AnTT toolchain. Set `JULIA`, `RATTLE` and `ANTT` to override paths. The screen also uses `RC1_SRC` (default `/opt/src/julia-1.14.0-rc1`) and `YARD` (default `/opt/verne-yardstick/corrected`) and its sibling `corrected-x86-64`. Each subprocess has 110 seconds. The proof uses one job, 4 GiB and 165 million steps per checker task. A limit leaves the result unknown.

## Proof and compiler observations

* [witness.jl](witness.jl) converts the result at top level. [family.jl](family.jl) also tries two caller shapes and prints selected assembly. Observe the actual results first. Disassembly can be regenerated. Keep the two inputs separate for the two-argument control. A new caller may change the answer.
* Only generic rc1 exports the methods. The driver checks the two call numbers and the type number for the additional `accepts` calls. [Fork](../src/Fork.antt) replays the real definition, offering both roundings at direct Float64 `muladd_float` calls on quiet thread zero. Features and all other arithmetic stay fixed. Its ordinary path has the original ending. The proofs assume this image, including the method table. They never rely on the answers stored with the calls.
* [Pattern](Pattern.antt) matches a proposed decision tree. At a named fork it checks the actual operands, caller, line and statement, then both continuations. A skipped fork requires equality of both complete successor states. A leaf requires the exact returned Bool. [Power](Power.antt) applies this rule to the full Julia predicate. The checked tree permits S or F independently at each visit. An actual compiler may couple visits or make other transformations.
* [Policy](Policy.antt) proves that reading the checked pattern agrees with following the full tree under any function of visit number and site. The site includes caller, line, statement and operands. A function of site alone cannot distinguish calls 4 and 8 on this test.
* [Complex](Complex.antt) checks the conversion guard. Its two sweeps keep every leaf and erase only the site labels. Setting fraction bit k in 1.0 constructs 1 + 2^(k−52). At each of the three forks the first child uses S and the second F. The final F child returns false exactly for k from 0 through 25. The proof ends at the Bool. Julia itself runs the conversion.
* The default check disables the cache. Use `warm` or `screen-warm` to allow cache reuse during development.

## How the source screen counts

[census.ts](census.ts) writes possible decisions to `lines.tsv`. The unit is a source line. It includes repeated examples and both arms of conditionals. It skips the earlier cases in Julia’s tests. It counts old primitive visits from `reach` with that snapshot’s constructor numbers, independently of source matches. The saved rc1 comparison uses only IDs with both files.

[scalar.jl](scalar.jl) parses individual lines and evaluates only a small vocabulary of closed scalar expressions. It never runs an outside file or expands its test macros. The logs give the numbers excluded by text filters, syntax, open expressions, options or lack of a float marker. Compare `ref.tsv` and `native.tsv` for the extracted expressions in fresh processes. The fields give source, file, line, observed value, operator and text. Only Boolean results advance. Missing setup can change dispatch. A selected clause need not execute in the full test suite.

[observe.jl](observe.jl) uses the bundled interpreter to observe Float64 `Base.muladd` calls. It tries F after each prefix at which the local arithmetic differs, stopping at a disagreement, 64 runs or 80,000 steps per run. It writes `watch.tsv` with source, path, line, runs, maximum calls, count of differing comparisons and status. One line gets a separate 400,000-step retry in `retry.tsv`. None of this proves coverage. It identifies candidates for AnTT.


The screen compares every corrected Boolean expression with [outside.jl](outside.jl) by ID, line and text, then exports a fresh image and checks [Outside.antt](Outside.antt). The D0463 example relies on the exporter's recorded answer to a type inference query. Its acceptance theorem concerns the predicate as an isolated call. The captured coverage codes use the old snapshot in the yardstick. They cover whole programs and need not match any individual line. The screen keeps duplicates, including D0463 and the corresponding example in Base.

The `controls` command runs the other directed probes in the plan, including the complete grids. It compares the two grid files as bytes. In [grid.jl](grid.jl), S is a sparse size estimate, R tests zero after decimal rounding and E examines an internal exponent calculation and the public result. These controls have their own inputs. They never add to the sample.

The last control, [maxima.jl](maxima.jl), runs the tests' own maximum error helper and collects every index attaining each maximum. It rechecks the maximum and compares the bytes of all six input grids across profiles. The test consumes a maximum. The lists of indices are additional observations. No attribution of those changes to a unique arithmetic instruction is intended.
