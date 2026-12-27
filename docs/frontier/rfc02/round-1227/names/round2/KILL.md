# Test set before the experiment

Replace the path in Globals.walk with one set of visited places per query.
Keep the order. On a second visit return nothing and reuse no answer. Run
until the finite graph is exhausted. A new request starts with a new set,
seeded with any forbidden places. Claim the same exact Found and the same
source on success whenever the original search does not give too_deep.
Include partial images, renamed imports and equal but distinguishable values.
A single different answer on that domain kills the claim.

If that fails, test at most two visits per place. Split only by whether
an incomplete-image notice can still escape up the path. A discrepancy on
the same domain or a need to revisit in the same mode kills this repair.
Do not count an answer beyond the old depth limit as agreement. Keep a
separate account of those cases. A change in a previously completed
named import would also kill a claim to replace the linker.
