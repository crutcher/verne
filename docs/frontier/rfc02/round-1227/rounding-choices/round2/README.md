# What can ten Julia tests see?

This follow-up to [the rounding experiment](../README.md) applies the [rejection criteria](KILL.md) to [ten fixed assertions](panel.jl). The panel gives the Julia 1.14.0-rc1 sources. These Float64 instances keep the original comparisons and run independently outside the test harness.

## Replay

Set `EVAL_WORK` to an existing scratch directory. Run from the repository root on this x86-64 Linux machine.

```sh
nice -n 19 taskset -c 17 timeout 290s bun docs/frontier/rfc02/round-1227/rounding-choices/round2/run.ts
```

On another host substitute an available CPU for 17. Use Bun, Julia rc1 and rc2, and AnTT. Override paths with `JULIA` (rc1), `JULIA_RC2`, `ANTT` and `RATTLE` (the checkout). [The driver](run.ts) prints its scratch directory and keeps all generated files there. Each checker has one job, 4 GiB, 140 million steps per task and 110 seconds. A limit or rejected proof leaves the affected test unresolved.

## Reading the output

1. The driver requires ten passes on rc1 with `-C x86-64`. Native rc2 is a separate observation. [targets.jl](targets.jl) compares the two targets at rc1 `test/math.jl:1696–1703` by subtracting their positive Float64 encodings. That control stays outside the panel.
2. [hints.jl](hints.jl) watches `definition/tools/toy.jl`. At each Float64 `muladd` it compares separate rounding (S) with fused (F). When they differ it also tries a run supplying F to the caller. It explores subsequent choices on each run. In the scratch file `hints`, `=` suggests sharing a continuation. A star requests both branches. An empty row predicts zero calls.
3. Look up `calls` at the end of `panel/src/PanelImage.antt`. The driver checks the order and generates ten theorems in `src/A.antt`, `B.antt` and `C.antt`. For example, `test8` uses entry 7. The exporter records rc1’s type inference answers for `return_type` (see `definition/tools/toy.jl:165–192,246–249`).
4. [All.antt](All.antt) compares two records. At a shared branch they store opposite successor states and follow the same edge. At an open branch both include both subtrees. At the end one records the actual remaining tree and the other requires a single true leaf. An early timeout gives incompatible tags. Equality implies the claim by induction. The checker verifies the depth, every merge and every return. It ignores the exporter's expected returns.
5. [Power.antt](Power.antt) follows eight ordinary edges, each ninth edge and seven ordinary edges after each. At call 17 it evaluates the operands both ways using `definition/src/Floats.antt:151–160`. Each integer pair gives the Float64 encodings in S, F order.

AnTT checks each batch and the power observation with `--no-cache`. [Fork.antt](../src/Fork.antt) defines the choice on top of unchanged definition sources. Results assume the image, fixed feature answers, quiet thread zero and direct calls recognized by Fork. They give no guarantee for new inputs or other compiler transformations.
