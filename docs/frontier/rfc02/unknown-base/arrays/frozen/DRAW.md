# A draw of functions that the scripts had never seen

Written before the draw was made. The scripts are those that write the proofs for [the first draw](../DRAW.md), as they stood when
that draw was finished.

Draw with the same `draw.jl` and `Xoshiro(20261230)`. Leave out all names of the four older draws:
[blind-20](../../../unknown-inputs/blind-20), [next-method](../../../unknown-inputs/next-method), [draw](../../draw) and the
first one here. No second draw. The signatures, their order, the filters and what happens with too few names stay as they are.

Look at each function with the same `survey.jl`, and try only its "try" rows. A signature that the scripts don't know, and a proof
that they can't write, count as zero. Put each function that is left into an image of its own, as number 1: that keeps the name
Batch1 and isolates failures. Count a function only if AnTT accepts `Case1.correct` without holes. Nothing is adapted to a result.
Keep each log, failures too.
