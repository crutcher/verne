# What must a waiting write remember?

From the worktree root, with `EVAL_WORK` pointing to writable scratch space, run

```sh
nice -n 19 taskset -c 17 timeout -k 2s 275s bun docs/frontier/rfc02/round-1227/waiting-state/second/run.ts
```

Use a single available CPU in place of 17 on another machine. The runner
uses the two local Julia 1.14 release candidates, the rc1 test tree and
AnTT. Their paths are in [run.ts](run.ts). It prints the directory where
it leaves the two generated images and the temporary AnTT project.
Each run creates that directory afresh and checks without the proof cache.

* [import.jl](import.jl) adapts the single-binding test in
  `test/worlds.jl:653–664`. The runner also executes the original block.
  It checks the result and both output streams in fresh processes.
  The four numbered conflicts reach the same warning in different ways.
  The reads of `x` and the fifth function tell the exporter which bindings
  the smaller image needs. The separate `observe` function tests a name
  declared later. Each flag needs a fresh destination.
* [Witness.antt](Witness.antt) uses the exported functions and the
  definition's own move. It ignores the exporter's expected results.
  The step counts select specific requests. The module numbers in `boot`
  come from the header of `src/ImportImage.antt`. The two calls there
  start directly at the builtin. The later binding check calls the two
  definition rows on the resulting data. Only Julia runs the added method.
* `issue` and `respond` test a local change for an immediate answer on
  thread zero. They leave the original definition untouched. They do not
  cover interleaving, the exporter or the operating system.

The runner checks for the current failures too. A fix to the exporter
or to the waiting rule should change these results. See the
[initial tests for failure](../KILL.md) and [findings](../ROUND2.md).
