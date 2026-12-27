# Running an interpreter on an unknown integer

This experiment uses the same small AnTT machine for execution and partial
evaluation. Julia supplies the example programs, a parser, reference
observations and a way to run the saved expressions on the host.

## Repeat the experiment

From the worktree root run

```sh
docs/frontier/rfc02/round-1227/unknown-input/run.sh
```

The script uses the Julia 1.14.0-rc2 and AnTT installations on the desk
machine. It needs no packages or build. It uses two CPUs and one Julia
thread. The paths to the executables can be set in `JULIA` and `ANTT`.
The AnTT library locations are in `antt-project.json` and `run.jl`.
`CPUS` can select a different pair of Linux CPU numbers.

Add `--keep` to retain the two small generated projects. The script prints
their parent directory under `EVAL_WORK` or the system temporary directory.
In that directory, open `examples/src/Lib.antt` and search for
`export2pinned`, `stable3` or `impact13`. The other project,
`stress/src/Lib.antt`, contains the generated chains, guides and checks
of suspended work. Proof checks use `--no-cache`. Normalization uses
AnTT's ordinary cache. The checker trusts its native naturals extension.

For just the general theorems, from `docs/frontier/rfc02/round-1227/unknown-input` run

```sh
nice -n 19 timeout 105 antt check -j 2 --process-memory 4GiB --no-cache src
```

## What to look at

1. In `src/Machine.antt`, read `step`, then `run` and `compile`. The
   operation record supplies literals and addition. On a zero test the
   step returns a question and both continuations. Direct execution
   chooses one. Compilation keeps both. A method table is a persistent
   list. A new entry captures the installing frame's first argument.
   `specialize` and `exact` connect compilation to execution.
2. In `src/Observe.antt`, `plan` keeps the table long enough to run a
   second call in the resulting world. `play` needs only arithmetic and
   zero tests. `sound` relates it to `direct`. A plan is valid for that
   starting world, policy, fuel and observation. It cannot serve a third
   caller. The machine's full result retains the world.
3. In `src/Clip.antt`, `spend left right` pays for a possible fork.
   `stop` immediately saves the current state and remaining fuel. Only
   the chosen cold edge runs on replay. The proof expands both edges,
   the executable does not. `limit` counts forks, excluding the size
   of stored values, methods and continuations.
4. In `cases/`, each file defines methods in ordinary Julia. For an
   example, load `02_restore.jl` once in a fresh Julia session and run
   `entry(3, true)`, then `f(5, true)`. The first call returns 16.
   The second throws 8. Reusing this module would change the next
   trial's starting world.

## How the checks decide

- `run.jl` loads the text in a fresh module for each input. Its two
  outside calls use `Base.invokelatest`. The output shows the first
  result, a slash and the second result. An integer return and an
  integer exception have different tags. A `MethodError` has its own
  tag. Messages and backtraces are ignored.
- `lower.jl` translates the same source text from `Meta.parseall`.
  `run.jl` asks AnTT for both policies' plans. Its decoder accepts a
  small constructor vocabulary. A cut, an unsupported result or a
  leftover token fails the run. It translates those terms into Julia
  functions and compares pinned execution with Julia. It also turns
  the terms back into AnTT and checks their equality to the original
  plans. Both host functions' sampled outputs must agree with direct
  AnTT computations. Any failed check aborts the script.
- For distinct plans, `impact.jl` supplies predicted predicates and
  writes the proof obligations. For identical plans, equality follows
  from `sound`. The variable in these proofs ranges over all natural
  numbers interpreted modulo 2^64. The source translator, the checker
  interface and Julia code generation sit outside the theorems.
- `batch.jl` compares complete normal forms, including every answer in
  both orders. GNU `/usr/bin/time` supplies user and system CPU time.
  The measurements include checker start, computation and printing.
  This is a small comparison within AnTT. It makes no prediction about
  native Julia speed.
- `stress.jl` generates chains with definitions on both sides of each
  test. It compares direct observations with Julia and checks the
  entry result with both guides and with a five-step prefix. That
  prefix ends after the first install. The displayed fuel is the
  budget passed back to concrete execution by the first guide. The
  second guide allows one zero and stops on a second. The generated
  `noFallback` theorems show it hands back zero fuel for every input
  at each of the four tested chain lengths.

## Scope

This front end is for the accompanying files. Each generic has two
arguments named `x` and `y`. Signatures use Any, Integer, Int, Bool,
Type, Type{Int}, Type{Bool} or MethodError. Applicable kinds in one
column form a chain. Find both column maxima among applicable rows,
then take the newest row attaining both. Absence and ambiguity raise
the same error tag. This rule depends on the restricted type set.

The fragment has wrapping Int64 addition, zero tests, tail calls, a
single local slot for a binding or handler, and method definitions via
`@eval` on existing generics. Interpolation is limited to `$x`. It treats
`+` and `iszero` on integers as fixed primitives. The source adapter
assumes the binding and scoping conventions of the examples. It is no
validator for arbitrary Julia. There is no general lowering, method
invalidation system, array store, stack inspection, I/O or concurrency.
A fuel cut is a suspended machine state, distinct from a program error.

One parser detail matters when walking the top level. To see the
remaining line node, run this from `docs/frontier/rfc02/round-1227/unknown-input`.

```sh
nice -n 19 taskset -c 0,1 env OPENBLAS_NUM_THREADS=1 /opt/julia-1.14.0-rc2/bin/julia -O1 --startup-file=no --threads=1 -e 't=Base.remove_linenums!(Meta.parseall(read("cases/01_ordinary.jl",String))); println(typeof(t.args[1])," ",t.args[1].line)'
```
