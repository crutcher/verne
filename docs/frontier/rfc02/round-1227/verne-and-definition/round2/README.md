# A vector program reduced to one addition

This experiment uses the checked-in `PushImage` and the evaluator
specification at local commit `512cc8b03`. Start in the repository root.
Use Bun, Git, tar, GNU coreutils, the [local toolchains](../../RULES.md)
and an existing absolute scratch directory in `EVAL_WORK`.

```sh
nice -n 19 taskset -c 0 bash docs/frontier/rfc02/round-1227/verne-and-definition/round2/check.sh
```

The script prints the path of the generated project. It uses the
[existing staging script](../stage.ts) with `--specs` to import the same
specifications as [round one](../README.md). It reuses the unfolding
list in `File.antt`. The generated Rattle types are supplied by that
staging script. `ANTT`, `RATTLE` and `JULIA_RC1` can override the local paths.

## What the check decides

[TEST.md](TEST.md) records the successive failure criteria.
[Learn](Learn.antt) guesses method choices from new frames and probes
for subtype checks by asking a separate copy of a move to stop with
its answer. A guessed entry can be unnecessary or incomplete. The
learner has no authority to accept the result.

AnTT prints the guesses as data. The script puts them in
`src/Frozen.antt` and counts the choice and verdict constructors.
[Replay](Replay.antt) checks the literal data against the learning run,
then compares the whole list of states to an independent execution with
the original judge. Both use quiet steps on thread zero. A missing answer
can be supplied by an arbitrary function of the move and state. This
tests dependence on its answers, not the cost of evaluating a judge.

[Emit](Emit.antt) subtracts the training input from the observed result.
A fixed template proposes one new Julia method for Int64. It gets no
authority from agreeing at the training point. The checker evaluates
the original image with the ordinary judge and an arbitrary host. On
the other side it installs the input word as `Main.arg` in the prelude,
parses the generated method and `p(arg)`, then lowers and evaluates both.
The call must succeed with an empty trace. Installation may change the
process. The foreign binding's state must stay unchanged. Two more checks
compare the exact effects of running each file with a printing client.

[Collision](Collision.antt) independently checks two constructor calls
that cannot be distinguished by ordinary types alone.

The final `antt check --no-cache` rechecks the imports and all proofs.
Printing data with `antt nf` may use the cache. The last step writes
`residual.jl` in the scratch project and compares its result in Julia
rc1 to the repository's `definition/tools/programs/push.jl` at four inputs.

All claims fix the image and both starts. There is no proof about
export, correspondence of the staged types to generated types, the
binary, another world or a client that can observe the source heap.
The native number, character and string extensions are trusted.
