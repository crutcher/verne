# How much does one comparison buy?

Run `bash docs/frontier/rfc02/round-1227/check-one-call/round3/run.sh` at the repository root. It repeats the
frozen experiment and the separate challenge supplied after the draw.
Each proof project gets a final check without the cache. The scripts
leave both projects in the printed scratch directories under EVAL_WORK.
The draw is compared byte for byte. The generated image also records
the scratch path, so its number of distinct byte declarations may vary.

For the challenge alone, `bash docs/frontier/rfc02/round-1227/check-one-call/round3/trial.sh` exports both
orders on rc1 and checks them warm. The direct witness is true and
the swapped witness false. The ordinary preflight sees a disagreement
on the opposite input for each. We print both, and use the matching
ones to ask how far a check on one example generalizes.

The original script selects its own tickets and only its word example
has a symbolic input. Here we add a Boolean input and explicitly use
the second round's guard translator for both optimized bodies, including
branches. The model comparison sees a constant true on both source
paths. The program in Julia has two distinct bound variables. This
illustrates a limit of the image. The comparison cannot establish
the correctness of exporting those variables.

## Which branches need a proof by hand?

For ticket 14, `Probe.antt` changes each byte of "julia" in turn. It
counts moves up to the first change of program counter in the source
and again in the guard. Zero denotes no difference within the budget.
These pairs of counts are hints for `certify.jl`. The generated
`Split.five` must prove the original claim for five unknown bytes,
regardless of the hints. At each pair of jumps AnTT has to find a
single Boolean that was written into both frames. Restoring it must
reproduce both complete states. The proof uses neither `Guard.size5`
nor `Path.low`. It keeps the five-byte shape, guard, budgets, which
branch misses and result specification. A branch in ticket 10 has no
partner in the guard, as `Probe.unpaired` illustrates.

## Skipping a call

Given a pending call to ticket 10 in this image, `Handoff.advance`
selects a state and supplies a proof that ordinary moves reach it.
It checks the index, object header and first cell directly. On a miss
it takes one ordinary move. A live caller could resume with the
guard's failure value if we simply ran the guard for 25 moves.
`sampled` checks the return for byte 129 and an unknown caller.
`miss` checks the move count at index two. This is an AnTT function.
Identifying pending calls in an engine and timing it are still open.
