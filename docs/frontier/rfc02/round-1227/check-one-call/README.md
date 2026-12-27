# Checking what Julia did to a call

This is a small experiment in translation validation. Julia supplies the
lowered methods and proposes optimized statements. The definition runs
both as data. It also suggests replacement code when the two disagree.
The same definition checks the replacement after Julia optimizes it.

From the repository root on the research machine, run

```sh
bash docs/frontier/rfc02/round-1227/check-one-call/run.sh docs/frontier/rfc02/round-1227/check-one-call/stock.jl
```

The first line names a new directory under `EVAL_WORK`. Set that variable
to an existing scratch directory if necessary. The script needs the two
Linux x86-64 Julia releases in `~/.local/opt`, GNU timeout, a Rattle
checkout (`RATTLE`) and its checker (`ANTT`). Defaults are in `run.sh`.
It builds no tool. It copies the definitions to scratch and leaves the
generated project there. The last check uses no cache and allows no holes.
AnTT uses its native extensions for numbers, characters and strings.

## What to inspect

* `cases.jl` contains the core examples. `stock.jl` supplies a separate
  loop as an optional extra caller. `passes.jl` asks rc1 to stop after
  SLOT2REG. For up to three unused calls marked removable it tries every
  subset, clearing one flag at each chosen site on a private copy. It
  finishes Julia's passes. With no changes it demands the same statements
  as `code_typed`.
* `emit.jl` uses the repository's rc1 exporter for the source image and
  statement forms. In the scratch directory, `src/Inputs.antt` shows the
  Julia statements as comments beside their translations. Arguments
  become slots. Constant bindings become literals. Code must fall through
  to one final return. There is no translation of direct invokes, branch
  targets or phi nodes in the optimized code. Source code may use them
  to the extent the existing exporter and definition allow.
* `src/Pair.antt` starts the two machines. `src/Effects.antt` gives the
  observation. Supply any integer words and any initial word in `LAST[]`.
  Start with the rest of the exported heap. Compare the return and the
  contents of every object present at startup, including the task object.
  The theorem requires a returned integer. A stop on both sides cannot
  pass. Only the watched cell may change in that part of the heap.
* `check.jl` asks AnTT for the return and final cell on unknown inputs.
  The `.nf` files contain the suggestions. Text equality only proposes a
  choice. A separate route in `residual.jl` turns the source expressions
  into Julia again. It reads word constants, arguments, the starting cell,
  addition and multiplication modulo two to the power 64. It lets Julia
  optimize this new function and exports the resulting statements too.
* Read `src/Decision.antt` in scratch. Each bit of a mask protects one
  site, first site in the low bit. The `approve_` and `synth_` theorems
  compare states directly. The checks start again from the two bodies.
  Only after success does the driver instantiate the corresponding Julia
  opaque closures, with an empty environment in place of the unused self
  argument. It checks that compiled and interpreter entry points differ.
  For each it compares both results on three samples with the project's
  Julia-hosted toy interpreter, resetting the cell before each call.
  `boundary.jl` separately compares ordinary and minimal compilation
  in new processes for both release candidates.

## Limits

A proof here is about the two pieces of data in one world. Correct export,
translation, binding resolution, and completeness of the method set are
assumptions in applying it to Julia. Statement metadata, inference,
the opaque closure machinery and native code generation are outside the
theorem. The machine takes quiet moves. It compares no timings, private
allocation counts, new objects, intermediate states or interleavings.
The test involving an integer in `typeintersect` exercises internal error
handling outside its documented argument types.

## One more caller

Pass the path of a trusted Julia file to `bash docs/frontier/rfc02/round-1227/check-one-call/run.sh`. The file
runs in Main and its last expression gives a function and a tuple of sample
Int arguments. For example,

```julia
function bump(n)
    LAST[] = LAST[] + n
    LAST[] * 3
end
(bump, (9,))
```

Use a fresh simple function name. The optional caller goes straight from
its lowered image to the synthesized replacement. There is no mask search
on it. The sample discovers methods and supplies a move budget. The proof
uses fresh variables. Keep the function small, quiet and total on the word
inputs. It can read or change the existing Ref named LAST. All other old
objects must finish unchanged. Unsupported expressions, a missing method,
a different path too long for the budget, or a check that fails can end
the experiment without a certificate. No conclusion follows in that case.
