# Two draws of loops that the scripts had never seen

Written before the draws were made, except for the last part. The scripts of the first draw are those of [folds](../folds), unchanged.

The rule is that of [folds/DRAW.md](../folds/DRAW.md): the same test of what counts as one loop over the vector, the same signatures in
the same order, the same wider choices when fewer than twelve qualify. The seeds go on from there: `Xoshiro(20261232)` and
`Xoshiro(20261233)`. Left out by name are the loops drawn before and `findmin`, and for the second draw also the names of the first.
Draws of functions without this test don't count as seen; what they share is reported. If fewer than twelve names are left, take all.

Run the scripts once on each draw, one call at a time. A call counts if AnTT accepts its proof of the ending and the whole heap, for every
length below 2^63 and all words, and if 20 answers agree with Julia, on empty vectors, equal words, and the least and greatest Int64.
An image that isn't complete, or a proof that isn't written, counts as zero. No repairs during a draw. Between the two the scripts may
change.

## What happened

After the first draw, `scan.jl` and `scan.ts` were added, for the two searches by index that had failed there. They were committed before
the second draw. For that one only five names were left, even with the widest choice. Later `scan.jl` was shortened: it no longer prints
why a loop doesn't fit. It still finds the same four loops.
