# Profile the AnTT function

This is an unverified experiment using the [standalone evaluator](../../../evaluator).
Use the [proved checker](../README.md) for checking in Rattle. To profile
the definition itself, work from `melt-proof` with the [usual variables](../../COMMANDS.md)
and set `RATTLE_KIT` to the folder containing the quick Rattle build script.
Use a separate scratch directory for the old proof files.

```sh
VERDICT=1 nice -n 19 bun real.ts '*' s f g '>' raise_word pairs per_round two_boxes gcds
nice -n 19 bun checker/runner/build.ts
(
  cd "$EVAL_WORK/melt-proof-real/speed"
  nice -n 19 "$ANTT" print --standalone -j 1 --process-memory 8GiB src/M0.antt answer > "$EVAL_WORK/M0.core"
)
nice -n 19 bun checker/runner/data.ts "$EVAL_WORK/M0.core" M{0..9}
runner=$EVAL_WORK/melt-runner
nice -n 19 "$runner/eval" "$EVAL_WORK/M1.data.bin" --plain
nice -n 19 bun ../evaluator/profile.ts "$EVAL_WORK/M1.data.bin" "$runner/eval" --plain
```

An answer of `N1` means true. The first profile table counts visits to
code nodes by the enclosing definition. The second includes callees.
Keep profiling separate from timing.

[build.ts](build.ts) stages the evaluator in scratch space. The packer
skips sealed proof declarations and drops the proof field of
`Natural.got`. It replaces the Boolean projections of `Equal.trees` and
`Rules.facts` with [a structural comparison](equal.rt). That comparison
assumes strict data of the same type. It skips shared nodes, compares
constructor tags and arities, and checks every limb of large numbers.
These hooks depend on this specific checker and evaluator.

[data.ts](data.ts) reads the data declarations printed by the emitter.
It reuses the first standalone print for the functions and the step.
Use only files from the same run. It does no type checking. To compare
with the normal packer, repeat the print for a chosen module and run
the following, here for M0.

```sh
nice -n 19 bun "$runner/pack.ts" "$EVAL_WORK/M0.core" speed.M0.answer "$EVAL_WORK/M0.bin"
nice -n 19 cmp "$EVAL_WORK/M0.bin" "$EVAL_WORK/M0.data.bin"
```
