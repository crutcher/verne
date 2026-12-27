# Issues to file, best first

## 1. The first call can disappear from an exported result

In `docs/frontier/rfc02/round-1227/check-an-image/cases/state.jl` a cell starts at `Left(0)`. The entry
tests its type, writes `Right(0)` and returns the test. Image and
replay agree on false. A fresh call gives true.

Plain batches have no setup roots before that first run. Even an earlier
snapshot loses the type. In `cases/edge.jl` it also confuses a reference
with integer 2. Run both with `docs/frontier/rfc02/round-1227/check-an-image/run.sh`.

**First step.** Let discovery nominate roots. Reload and serialize them
before calling anything. Tag primitive values, typed records, unassigned
fields and reference edges. Check sharing across roots with maps in both
directions. Preserve the first disagreement. Run the reference separately.

**Exit test.** Both calls start at the original graph and give true,
or export refuses them. Check a cycle, aliases, equal but unshared cells
and a pure control. Drop any encoding that still merges the examples.

## 2. Require checked answers for dispatch in input theorems

The pilot checks six positive queries but assumes one fixed world and
scalar arguments. A producer's list can agree with its own faulty image.

**First step.** Record program and environment identity, entry, operation,
method table, world, full receiver and arguments, winner, static values
and body or explicit failure. Separate absence from ambiguity. Name
exclusions and cutoffs. Recompute answers in rc1. Map worlds to event
prefixes and run the existing unknown-input proofs with checked rows.

**Exit test.** Preserve the word proofs. The small image must stop.
Reject any design that reuses a row after the winning method changes.

## 3. Check binder identity and module order before replay

In `cases/world.jl` the image joins distinct binders and loses the
difference between opposite `using` orders.

**First step.** Compare the partition of binder identities in a fresh
load to the partition of image references. Include nested bounds.
Store ordered edges per module and specify their traversal direction.

**Exit test.** Match the live binder and order observations with either
allocation order. Reject any repair that splits the true alias.

## 4. Capture reference output at the process boundary

In `cases/warn.jl` the C warning reaches outer stderr while the row
is empty. Several calls can share that stream.

**First step.** Capture descriptors 1 and 2 until exit for one process
per call. Separate the result channel. Reject noisy setup. Compare the
outside rows again.

**Exit test.** Each warning arrives once. Silent neighbours stay empty.
Reject attribution if a delayed write can land in another row.
