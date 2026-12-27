# Before the census

Read every corrected/in/*.in, the rc1 tree under base and test, and the installed rc1 standard libraries under share/julia/stdlib/v1.14 (Julia source, including their tests). Keep the outside, library and test totals separate. Corrected includes documentation and local conformance cases. Do not count it all as independent outside packages.

1. Inventory. Count files and lines with an explicit muladd, fma or evalpoly, and with a possible decision (comparison, tolerance, rounding, sign or sort). Also look for indirect choices through math functions. For corrected, compare the recorded native and generic rc1 outputs for every common id, and inspect each numeric discrepancy. Check what the saved reach data say. Expect few explicit choices and more indirect ones. If only spelling differs, drop the claim of a changed decision. A textual hit is only a lead.
2. Natural decisions. Take **all** single-line numeric tests and outside expressions that can be extracted as closed scalar predicates by a restricted grammar. Include comparisons, tolerances, rounding and sign. Use the original constants and comparisons. Include ordinary arithmetic and elementary functions. Keep nonexecuted candidates and the reasons for exclusion visible. Exclude the first two rounds' examples from new discoveries. Expect most checks to survive both CPU profiles. Abandon any claim that these checks are robust on profile agreement alone. Count unproved agreements as unknown. A single genuine flip disproves universal stability.
3. Directed follow-up. Also inspect explicit multiply-adds and indirect calls near decisions by hand, prioritizing loops and exact or integer boundaries. Start with the supplied calls or tests. If varying inputs to a real routine, label the search and its domain before the run. Never count a new comparison on an old value as a published decision. Do not add a hit to a previous denominator.

Compare the same call on this machine with Julia 1.14.0-rc1 -O1 --startup-file=no --threads=1 with and without -C x86-64. Repeat a flip in isolation. A CPU difference alone does not identify a cause. Require a matching separate/fused witness before calling a flip a rounding explanation. Keep the definition's fixed features distinct from actual compiled behavior.

4. Proof. Try to settle many decisions together. Expect an interval of possible values or a theorem about all thresholds to be cheaper than replay for every verdict. Drop any shortcut that cannot account for rounding, different continuations or unordered values. Check from scratch in the end.

## First targeted test

Before executing it, take both arms of rc1 test/math.jl:781–785 separately and then the selected arm with its feature guard. Expect the strict cosc predicate to flip across profiles and the selected verdict to survive. If the strict arm agrees, drop it. If changing the compiled CPU changes values for other reasons, do not attribute it to multiply-add without tracing the operands.

## Boundary search

Use two complete finite grids on real library routines. For SparseArrays.estimate_mulsize take m=1:200, inner dimension 1, k=2:100, a full first column and 1:k-1 nonzeros in the second factor. The real-valued model gives an integer. Expect at least one different ceiling between profiles. Require an actual sparse call on both, and distinguish an estimate, an initial allocation and the matrix result. Drop it if no differing estimate reproduces.

For round(x; digits=-d), d=23:308, use the nearest Float64 to half of ten to the d, and two adjacent values each way. Expect at least one difference between rounding to zero and a full step. Merely seeing different low bits of a nonzero step kills this as a decision change.

As a third check try the three branch boundaries of Float64 expm1. Take x=(256k-0.5)/LogBo256INV with k in (-1,53,106) and both adjacent floats. Expect a changed internal branch even if the public result stays fixed. A nominal boundary outside the branch or identical decisions is a miss.

## Actual storage decision

SparseArrays/src/matmul.jl:223–245 computes a dot product and stores the result once. Test the public mul! with a two-row column [a,-a], input [a,a], and both Float64 and Int destinations. Use a=0.1 and a=1+2^-27. Their exact dot is zero. Expect generic execution to store zero and native to throw on integer conversion. Kill the claim if dispatch rejects both, the same outcome occurs twice, or the two explicit roundings fail to explain the observed values. These are constructed inputs to published code. Also check the actual muladd case at rc1 test/numbers.jl:229–234. Expect its internal exact check to change while the tolerance still passes. An unchanged comparison kills that lead.

## Dense and second-release controls

The sparse inputs did not change on rc1. Apply the same two columns to public dense mul! with an Int destination, which uses the generic kernel in LinearAlgebra/src/matmul.jl:1140–1146. Compare rc1 and rc2 independently, both native and generic. Expect a change on rc2 given the different rounding observed there last round. Require at least one same-version reversal and no change to the two source calls. If this works, sweep the family a=1+2^-j, j=1:52 and exact control a=1. Predict j=27:52 and only those will disagree when the second product fuses. Check a Float64 store separately, since a dense float call can dispatch to BLAS.

## Orthogonal columns

The integer conversion probe missed. Try storing the Gram matrix of two exactly orthogonal columns [a,b] and [-b,a] in a Float64 Diagonal. Supply (0.6,0.8), (0.1,0.1), (1+2^-27,1+2^-27) and (3,4) to mul!. Both products in the off-diagonal dot have the same exact magnitude. Expect a generic zero and native off-diagonal store refusal except for the integer control. The idea fails if the store succeeds on both, or the error reflects an unsupported operation.

## Complex conversion

No native loop reversal above. Try a straight-line public multiply-add of z by its conjugate then ask Julia for Float64 of the result. Use the (0.6,0.8) components from the QR matrix in LinearAlgebra/test/qr.jl:249, the same negative pair as that source, exact integer control (3,4) and the family z=(1+2^-j)*(1+i) for j=1:52. The matrix supplied components, not this new use. Expect a nonzero imaginary residual to make conversion throw on native rc1, with the same j=27:52 boundary. Kill this if both profiles agree, if the returned imaginary part fails to match the two arithmetic witnesses, or if only the diagnostic wrapper changes. Repeat conversion alone.

## Independent operands

Calling conj inside the function gave zero on both builds. Keep the exact inputs and operation, but take both complex arguments as parameters. Test Julia's own muladd as a separate call too. Expect the optimizer no longer to share equal products. Require the failure with just a Float64 conversion of the public result, and a match to the four input operands. If no exception reproduces, stop changing this example.

## Scale and proof

Exercise the public strict conversion at top level with the operands stored separately, never folded into a common caller. Recheck the same 52 cases and QR pair, in isolation and with an inlined control. Expect native exceptions for j=27:52 and the QR pair, none for generic. Keep a conversion exception distinct from a floating-point change. Try checking the actual isreal guard on the exported QR case, with both local choices at every direct call. Expect both verdicts. A missing method, different data or failure to return the guard is unknown. Also try deciding the entire family by checking the two arithmetic outcomes in the definition, not assuming the compiler.

## Closed scalar execution rule

Freeze census.ts and scalar.jl before comparing. Restrict to standalone scalar expressions in outside inputs, single-line @test clauses and julia> examples in the source trees. Require literal numeric inputs or allowed constants and Base operators. Strip a single println, retain atol and rtol on approximate tests. The source line is the unit. Conditional clauses are observations of extracted predicates, not claims about which tests the suite selects. Expect at least 100 evaluable lines and fewer than one in ten differences. Fewer than 100 or more than ten percent different defeats that expectation. Include every difference, including errors. The reach and saved-output checks stay separate.

## Why 814 matching Booleans?

Inspect every Boolean result of the screen in the bundled interpreter, once on the ordinary path. Count actual Float64 muladd calls through Base.muladd, then repeat with the other rounding wherever the products differ, up to 64 runs per line. Expect most predicates never to encounter a choice. A majority reaching one disproves that explanation. A changed Bool, a thrown exception or disagreement with the compiled baseline needs investigation. These observations alone never certify a run.

## The one reversed source assertion

The screen found a candidate at rc1 test/numbers.jl:2998. Re-export that exact test with its negative literal and float exponent, no algebraic changes. Expect independent choices on the two sides to matter, with only the final multiply-add of each power deciding equality. Expect either uniform policy alone to pass. Kill the explanation if the two arithmetic sites differ in operands or caller, if either uniform history fails, or if the definition cannot return opposite Bools. Check all eight choices if feasible. Distinguish a counterexample in the local model from native compilation of the test.

## One unfinished line

The only ordinary interpreter limit was test/complex.jl:424. Retry only it with 400,000 steps per call and the same 64-path cap. Expect a matching pair of logarithms. Any unequal verdict, exception or limit leaves it out of the agreement count. Keep the original screen separate.

## The outside subset

Take the 13 Boolean lines from corrected already selected by the frozen screen, including all four false results. Try to check every one as exported. Expect no choices on twelve and 17 harmless ones on D0463. A missing export, refusal or any disagreed result kills the claim for the whole group. Report unresolved rows with their IDs. This is about the selected expressions only, never a claim about their surrounding files.

## What restriction actually suffices?

Try lifting the power tree to a theorem about any policy that sees a call number and the recorded site. Expect a necessary and sufficient condition of just one equality, even when neither side is pinned. Reject the claim if skipping equal branches changes the numbering, the general proof needs an assumption on the policy, or the tie loses a passing history.

## Worst input of a published sweep

As a separate check of a decision over a collection, take all six 5,000-point maxima at rc1 test/math.jl:794–806. Use the exact source helper and ranges. Expect the final thresholds all to pass but at least one profile pair to have disjoint sets of maximizers. Check all ties, verify the maximum separately and record an index as a diagnostic only. If the sets intersect in every pair or the diagnostic disagrees with the test helper, reject the change-of-witness claim.
