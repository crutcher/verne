# Issues worth filing

Run `nice -n 19 taskset -c 17 bun docs/frontier/rfc02/round-1227/rounding-choices/round3/run.ts` from the repository root for the first two. Append `screen` for the third or `controls` for the fourth. [Setup and limits](./round3/README.md).

## 1. Let two calls agree without prescribing how either rounds

*Proved.* Julia’s exact [negative power test](./round3/cases.jl#L2) passes precisely when two dynamic calls choose the same rounding. They even reach the same statement with the same operands. [Power.antt](./round3/Power.antt#L15) checks both uniform answers and every mixed history. [Policy.antt](./round3/Policy.antt#L55) proves that choosing consistently by site passes, even when the choice can depend on the operands. A rule allowing both choices independently admits a failure.

*Read.* The [fusion map](../../../../design/fidelity.md#L267) describes sampled choices by site. It has no way to request agreement between two particular visits on a particular run.

*Guess.* Give the nightly job a fourth useful output alongside invariance, a counterexample and unknown. When a counterexample exists, find the weakest restriction that preserves the answer. Begin with a single equality or inequality between two calls. Use [Pattern.antt](./round3/Pattern.antt#L22) to verify the entire decision tree before issuing it. For a different input or a missing call, require a new proof. Do not expand the relation language if the next 100 sensitive decisions gain no freedom over individual fixed choices, or if the backend cannot identify the two calls reliably.

## 2. Catch a change from a return to an exception at a numeric conversion

*Ran.* In a fresh rc1 process on this host, the following returns 1.0 under `-C x86-64` and throws `InexactError` on native. Both use `-O1 --startup-file=no --threads=1`. [Reproduction](./round3/witness.jl) and [caller controls](./round3/family.jl).

```julia
z = complex(-0.6,-0.8)
w = conj(z)
p = muladd(z,w,0.0)
Float64(p)
```

*Read.* Julia permits different products here (rc1 `base/math.jl:1266–1274`). Converting a complex number checks for an exactly zero imaginary part (`base/complex.jl:44–45,149`). A last-bit accuracy score on the real component misses the entire difference. The checked [guard](./round3/Complex.antt#L25) stops short of a theorem about the thrown exception.

*Guess.* Add the example to the conformance cases with both outcomes labeled by profile and caller. Extend the proof to the actual conversion and exception fields. Report the earliest conversion that changes whether a run finishes. Keep the evidence that both arithmetics are allowed. Drop any proposed upstream bug report unless a failing build violates a documented guarantee. Stop the tool if replay needs a change of caller to expose every witness.

## 3. Keep the method table that made a test mean what it says

*Ran.* The screen found one method error among 834 extracted lines. In a fresh process `sin(0x01,0x4000,0x30031234) == 52` cannot run. *Read.* In rc1 `test/precompile.jl:185,534–535` the test fixture installs exactly that three-argument method. The test checks the fixture.

*Guess.* Save the defining method and its world with an extracted call. Compare dispatch before trusting any comparison of results. Start with this line and its keyword variant. Require the two answers 52 and 9142 in context and a clear “missing fixture” in isolation. If retaining the parent module is already cheaper and gives the same coverage, keep the whole module and drop extraction.

## 4. Save the worst input along with a passing accuracy test

*Ran.* [The control run](./round3/maxima.jl) used all six 5,000-point grids from rc1 `test/math.jl:794–806`. For Float64 `cosc`, generic rc1 reached its maximum error at indices 1395 and 3606. Native reached it at 1481 and 3520. Input bytes matched. The peak rose from about 2.25 to 2.34 units in the last place. Both pass the limit of four. Both `sinpi` grids also changed all their maximizers.

*Read.* The helper returns only the maximum (rc1 `test/testhelpers/ULPError.jl:41–46`). There is no counterexample to print when the test passes.

*Guess.* Save all tied worst inputs as raw bits, the error and the CPU target. On the next revision run the union of the old witnesses before the full grids. Retire this shortcut if it never catches a regression earlier or if the witness list grows to the size of the grid. Keep the full sweeps.
