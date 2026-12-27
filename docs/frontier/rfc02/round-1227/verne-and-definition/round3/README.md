# A decision tree from a Julia call

From the repository root, use the toolchains in [the rules](../../RULES.md)
and the [round one setup](../README.md). Set `EVAL_WORK` to an existing
absolute scratch directory. The archived `verne-head` comes from
`/opt/verne-yardstick/main-pace`. Override it with `VERNE`.

```sh
nice -n 19 taskset -c 0 bash docs/frontier/rfc02/round-1227/verne-and-definition/round3/check.sh
```

The command writes a new project in scratch and prints its location.
It exports the Base methods on the sample and additional orderings.
It reconstructs Julia files and AnTT proofs from [trees.json](trees.json).
It runs the archived binary on the original calls and the translated
clients. It checks the proofs with one thread, a memory cap, no holes
and a timeout for each file. Give ticket IDs as arguments to check a
subset. Set `FRESH=1` to recheck imports as well. The printouts from
`capacity.jl` test a separate limitation of this approach.

## What enters a proof

[DRAW.md](DRAW.md) records the draw and the failure criteria. To repeat
the draw, run Julia rc1 with `-O1 --startup-file=no --threads=1` on
`draw.jl` with the absolute path to the corrected yardstick and an
output TSV path. Compare with [lot.tsv](lot.tsv). The yardstick supplied
the examples and the screening results. The methods run here on a new
joint image, with the sampled scalar arguments and vector lengths fixed.

[explore.ts](explore.ts) asks AnTT to reduce [Cuts](Cuts.antt) with
independent word variables. A concrete witness supplies Boolean answers
to get past comparisons. For each nonconstant answer the reader queues
the other continuation. Neither the reader nor this exploratory execution
can approve a result. Set `LEARN=1` to regenerate the proposals from
scratch. This can take many separate normalizations.

[prove.ts](prove.ts) writes each generated module next to its Julia
source. The theorem `definition` starts before dispatch, splits at
the proposed moves and rejoins every path by conversion. Its conclusion
requires the original run to return the indicated value without host
traffic. It checks every old object, including the array headers and
backing memory. See [Observe](Observe.antt) and [Match](Match.antt).

The theorem `target` starts at statement zero. In a fresh prelude, it
binds the same words as globals, parses the emitted Julia text, executes
the comparisons and calls the generated method. [Target](Target.antt)
also connects the two definitions of signed order. For a conditional
program, the first snippet of the emitted file computes a tuple of tests.
The second installs and calls the selector in the resulting process. Both conclusions use
the same function `shared` and projections of its paired answer. The
target must succeed with an empty trace and unchanged foreign state.
The control uses tag 1 for the same array and returns all ten post-call
words. No write-back adapter or arbitrary caller is certified.

The image, generated type declarations and association with source code
are external inputs. Native numbers, characters and strings are trusted.
The binary test uses the yardstick snapshot. The target proof uses
the later evaluator spec at `512cc8b03`, with the staging limitations
described in round one. Machine code and the generic Julia optimizer are
outside the claim.
