# Which multiply-add matters?

This experiment checks a yes-or-no decision under two local rounding choices for each direct Float64 `muladd_float` call. It leaves the Julia definition untouched.

## Replay

From the repository root on x86-64 Linux, set `EVAL_WORK` to an existing scratch directory. Run

```sh
nice -n 19 bun docs/frontier/rfc02/round-1227/rounding-choices/check.ts
```

Use Bun, Julia 1.14.0-rc1 and rc2, and the repository's AnTT toolchain. To override the defaults, set `JULIA` to the rc1 binary, `JULIA_RC2` to the rc2 binary, `ANTT` to the checker and `RATTLE` to the Rattle checkout. Each subprocess has 110 seconds. The driver prints the scratch folder and commands. It copies the definition sources unchanged into scratch and writes a local, ignored `antt-project.json` pointing to the fresh images there. Keep that folder to check the proofs again.

[trial.jl](trial.jl) prints the four explicit calculations and actual Julia answers. The last run uses the host CPU with rc2. A different compiler or CPU may produce a different pair. The instruction listing uses `dump_module=false` to request disassembly of compiled code. InteractiveUtils can fall back to regenerating assembly (rc2 `stdlib/InteractiveUtils/src/codeview.jl`, lines 257–270). The observed returns are the primary evidence. The driver does not require any particular instruction sequence.

Only rc1 with `-C x86-64` makes the proof inputs. The two exports use [decision.jl](decision.jl) and [math.jl](math.jl) separately. Each generated file ends with the list of numbered calls in order. The proofs take only their callee values. The exporter's recorded answers never decide a theorem. A clean check of every module, with no holes, is the verdict on the statements in `src`.

## How to read a result

* [Fork](src/Fork.antt) looks at the current task on thread zero. For a direct call it reads the actual operands. At a matching intrinsic the left child takes the ordinary move. The right child invokes the definition's `fma_float` on the same values and uses the ordinary completion and delivery functions. Both continue from the resulting whole states. The node records the name, line and statement number one frame below the caller of the intrinsic, plus the three operand bit patterns. These examples call the intrinsic through `Base.muladd`.
* [Trial](src/Trial.antt) specifies each complete tree. Read left as separate rounding and right as fused. Each leaf must have returned the stated Bool within the fuel bound. An absent ending, exception or stop cannot equal it. The bounds leave room beyond the toy exporter's step counts. The theorem itself checks that they suffice.
* [Pins](src/Pins.antt) checks each combination of free, separate and fused for a two-choice run. A free entry requires both continuations to keep the target. The two theorems characterize all sufficient restrictions for each target. They refer to the common tree of the two original callers. The remaining theorems in Trial check the actual Julia edits separately.
* [Merge](src/Merge.antt) permits a common prefix of choices. For every such fork, equality of both successor states suffices to check one continuation. [Math](src/Math.antt) supplies eight such equalities per call, then one equality for the whole remaining tree. The final node names the precise statement, even though several calls share its source line.
* [Inspect](src/Inspect.antt) helps pick a prefix. It looks only down the ordinary path and compares two arithmetic results. It has no role in accepting a prefix. After replay, use the following command in `docs/frontier/rfc02/round-1227/rounding-choices`, with `ANTT` set to the binary, to see remaining fuel, agreement of bits, caller and operands at each choice.

```sh
nice -n 19 timeout 110s "$ANTT" nf --whole -j 2 --process-memory 4GiB src/Inspect.antt probes
```

The model keeps the method table, `have_fma`, external inputs and all other rules fixed. Only pending direct calls and calls in evaluation or assignment statements are examined. It covers neither all permitted transformations of Julia arithmetic nor all paths of an arbitrary application. A disagreement is a pair of executions in the model. It need not occur on any real compiler. The proofs assume the exported images, the definition and the local choice rule. They establish no error bound against real arithmetic.
