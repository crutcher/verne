# Load Julia from the first form of boot.jl

This experiment starts when Julia 1.14.0-rc1 first loads source. There is no
sysimage or Base. The C runtime has already installed 333 names. One AnTT
state carries the results of each form into the next, through boot.jl and on
to the end of essentials.jl.

## Run it

It needs the official Linux x86-64 release of Julia 1.14.0-rc1, its source,
Bun, GDB, binutils, a C compiler, AnTT and about 8 GiB. GDB must be able to
start and trace Julia. Set `RATTLE` to the Rattle checkout if it isn't beside
this checkout, and `ANTT` if AnTT isn't built there. From the repository root,

```sh
docs/frontier/rfc02/definition/check.sh    # first, in a fresh checkout: it writes the definition's antt-project.json, which git ignores
export JULIA_HOME=/path/to/julia-installation JULIA_SRC=/path/to/julia-source
export EVAL_WORK=/path/to/scratch
mkdir -p "$EVAL_WORK"
nice -n 19 bun docs/frontier/rfc02/boot-load/run.ts --base --prove
```

* Without `--base` it stops after boot.jl, and with `10` or `100` after so
  many forms.
* With `--calls` instead of `--base` it goes on from boot.jl with
  [calls.jl](calls.jl): 40 calls in the world that boot.jl leaves.
* `--reuse` reads the last capture again.

A stopped form, incomplete input or an unexplained difference makes the
command fail.

## Stopping and resuming

The limit is per form. One Julia move costs one unit. Setting up a form,
validating a host request and supplying the captured lowerer callback are
free. [Loader.antt](Loader.antt) reduces this work until the form ends
or its next move is known. A reply to a host request takes a move.

* `walk fuel forms 0 0 [] (start_at image)` returns a result and trace.
  The result counts successful forms and every move, including a partial
  form's. A cut has `some c` in `result.cut`. The pending input is
  `c.input`. Its command list, current turn and earlier definitions let
  the loader finish the form and compute its trace row. The trace contains
  the completed forms and the first failure, with no row for a cut.
* `resume extra trace` gives the interrupted form `extra` moves and
  increases the per-form budget by that much for later forms. `paused`
  proves equality to starting afresh at the larger budget, down to the
  final state and every trace row. `stable` proves that a larger limit
  changes nothing after a non-cut outcome, including an error.
* An include saves the main task. Its file shares the heap, definitions,
  allocation counters and other tasks. On return the loader restores
  just the caller and queues `file_value`. Even a `CodeInfo` returned
  by the file is a value here. The loader handles the cold main thread.
  A complete script pairs every opening with a closing. The caller may
  also ask for a prefix that ends inside a file.
  These laws cover the driver. They exclude capture and the operating
  system.

[Cuts.antt](Cuts.antt) runs in the initial AnTT checks. It covers two
writes followed by a file load, split include forms, a lowerer callback
and missing or mismatched requests. A genuine Julia exception survives
even when the rest of the script can no longer run.

## What it says

* **The world has the same names, exports, module uses, type shapes, methods
  and method bodies as rc1's, but for `Core.Vararg.T`**, which is unset in rc1
  and `Any` in the definition. This is compared after each form. What names
  mean through a `using` is compared after boot.jl and at the end.
* **The loaded world can go on, but not everywhere.** The 40 calls give what rc1 gives: values,
  exceptions and their fields. The definition names some types by fixed
  numbers (`Float64`, `BoundsError`), and boot.jl's types take them when they
  are made (`with_type` in [Verbs.antt](../definition/src/Verbs.antt)).
* **The theorems** (`--prove`) say that the captured statements compute to
  this world, in this many moves. That world is printed from the same run, so
  they don't say that it is rc1's.

What it doesn't say:

* A method's body is compared as code: its statements, slots, constants, file,
  and whether it has a generator. **Not its line**, since the definition keeps
  none, nor debug information and the optimizer's flags.
* A generator's own code isn't compared, nor the edition of a module.
* The table of methods as an object, and the world numbers, aren't compared.
  Lists of documentation are, by module, file and line.
* The definition has no state for `public`. The loader carries those 127
  names from input to comparison.
* `using` in the definition has no flags. Each `using` here has none in rc1
  either, and one that had would be a difference.
* In up to 15 forms with nested thunks, `eval` gets rc1's lowered code. The
  expression that the definition built is dropped, not compared.
* rc1 changes some supertypes and the bounds of `TypeVar` after boot.jl, in C
  (`post_boot_hooks`). [Hooks.antt](Hooks.antt) does that here, and not the
  definition: until then `Bool <: Integer` is false in rc1 too, and a call
  chooses its method by that.
* 58 kept numbers are vacant at the start, and boot.jl's types take 26. The
  other 32 are the definition's prelude, which isn't loaded, and `Cstring` and
  `Cwstring`, which Base makes. What needs those doesn't work in this world
  yet: finalizers, `gensym`, splatting an iterator, `modifyfield!` and
  its relatives, a quoted expression in a function (`:(a + b)`), `WeakRef(x)`,
  and probably tasks, generated functions and `exit`. A call of a value that
  isn't there stops the run and says so (F74 in
  [the register](../register/findings.md)).

## Files

* `capture.ts` traces the cold evaluator, thunk runner and method installer.
  `observe.c` reads objects without Julia reflection. `cold.jsonl` and
  `base.jsonl` contain the forms and observations. The driver runs through
  line 168 of Base_compiler.jl with a closing `end`.
* `generate.ts` writes the input. `seed.tsv` gives each initial value,
  declaration and source, `native.tsv` the dispatch tags of native methods.
  Opaque closures lack a call row. `project/src/Seed.antt` leaves the numbers
  of types that don't exist yet vacant.
* `Loader.antt` runs lowered statements with `julia.Step.move` and handles
  modules, post-boot hooks and nested files. `Lower.antt` checks the
  arguments of the constructor's separate lowering request before delivering
  the observed answer.
* `compare.ts` compares, and `bodies.ts` writes rc1's code and the
  definition's alike. `steps.tsv` counts moves. An include's first inner
  snapshot covers entry changes. `boot.tsv` and `end.tsv` hold both worlds,
  `diffs.tsv` what differs.
* `theorem.ts` writes `project/src/Theorem.antt` and, with `--base` or
  `--calls`, `Through.antt` or `Called.antt`. They are checked without the
  cache. Each `cold_load` gives the move count, success and the entire
  definition table including bodies. This excludes the heap and the
  correctness of the observer, lowering and comparison.
