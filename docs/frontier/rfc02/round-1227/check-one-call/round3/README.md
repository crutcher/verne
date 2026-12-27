# How much does one comparison buy?

Run `bash docs/frontier/rfc02/round-1227/check-one-call/round3/run.sh` at the repository root. It repeats the
frozen experiment and the separate challenge supplied after the draw.
Each proof project gets a final check without the cache. The scripts
leave both projects in the printed scratch directories under EVAL_WORK.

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
