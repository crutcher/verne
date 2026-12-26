# Load Julia from the first form of boot.jl

This experiment starts when Julia 1.14.0-rc1 first loads source. There is no
sysimage or Base. The C runtime has already installed 333 names. One AnTT
state carries the results of each form into the next.

Use the official Linux x86-64 release, matching source, Bun, GDB, binutils,
a C compiler and AnTT. GDB must be able to start and trace Julia. Set
`RATTLE` to the Rattle checkout if it isn't beside this checkout. From the
repository root, with a fresh scratch folder and about 8 GiB available, run

```sh
export JULIA_HOME=/path/to/julia-installation JULIA_SRC=/path/to/julia-source
export EVAL_WORK=/path/to/scratch
mkdir -p "$EVAL_WORK"
nice -n 19 bun docs/frontier/rfc02/boot-load/run.ts --base --prove
```

Omit `--base` to stop after boot.jl. Use `10` or `100` instead for a shorter
prefix. Add `--reuse` to read the last matching capture. A stopped form,
incomplete input or unexplained difference makes the command fail.

* `capture.ts` traces the cold evaluator, thunk runner and method installer.
  `observe.c` reads objects without Julia reflection. `cold.jsonl` and
  `base.jsonl` contain the forms and observations. The driver runs through
  line 168 of Base_compiler.jl with a closing `end`.
* `seed.tsv` gives each initial value, declaration and source. `native.tsv`
  relates native methods to dispatch tags. Opaque closures lack a call row.
  `project/src/Seed.antt` leaves vacant numbers for absent fixed types.
  Later declarations get fresh numbers. Code using fixed numbers for those
  types cannot use this result as a warm image.
* `Loader.antt` runs lowered statements with `julia.Step.move` and handles
  modules, post-boot hooks and nested files. Eval receives the cold nested
  thunk, assuming the same quote reached the lowerer. `Lower.antt` checks
  the arguments of the constructor's separate lowering request before
  delivering the observed answer.
* `steps.tsv` counts moves. An include's first inner snapshot covers entry
  changes. `boot.tsv` and `end.tsv` compare fresh binding walks, visibility,
  module uses, type shapes and inserted method signatures with arity.
  Implicit lookup caches and method bodies are outside this comparison.
  The method table is opaque. Documentation lists compare module, file
  and line. `diffs.tsv` retains the bare Vararg difference. Its T is unset
  in rc1 and Any in the definition.
* `--prove` checks `project/src/Theorem.antt` and, with `--base`,
  `Through.antt` without the cache. Each `cold_load` gives the move count,
  success and the entire definition table including bodies. This excludes
  the heap and the correctness of the observer, lowering and comparison.
