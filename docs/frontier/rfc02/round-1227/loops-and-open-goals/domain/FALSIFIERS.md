# What would kill the claim

Written before the round two experiments, 2026-12-27 UTC. Freeze this prediction.

For a direct call of the internal binary gcd helper on Int64 in the existing rc1 image, I predict a complete partition. Write M for typemin(Int64) and H for typemax(Int64).

1. If a is zero the result is zero for b zero, or the shifted magnitude of b restored by the final shift if b is nonzero.
2. If a is nonzero and b is zero the call never ends.
3. If a is M and b is nonzero, exactly two second inputs give a return, H and -H. Both results are -1. The other calls never end.
4. All other pairs give the nonnegative mathematical gcd.

A single wrong branch, sign, or extra return kills the prediction. So does a throw, even where no normal value is possible. Try b equal to M and the two neighbours of each predicted exception. Independently try smaller widths, as a way to find missed cases. Never execute an unbounded annotated call. A failed proof or timeout is inconclusive. If only a lack of normal returns is established, label the weaker result. The target is all word pairs and the actual machine with its existing methods, with no new assumption on the arguments.
