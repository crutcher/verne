# Exporting Julia scripts

`export.jl` writes images for the definition. Its header shows how to export
one call or a batch of functions. For a whole script use the yardstick. From
this folder, with Julia 1.14.0-rc1 and a fresh work directory, run

```sh
mkdir -p "$work/in"
cp example.jl "$work/in/J001.in"
PATIENCE=5000000 MOVES=5000000 python3 ../../yardstick/yardstick.py export "$work"
```

The first line of `logs/J001.export` says whether there is an image in
`project/src`. The first limit counts toy steps to discover the methods.
The second counts moves the definition may make. For an end-to-end check
against the original script see `../../evaluator/README.md`.

## Where the image starts

A script can start with imports, literal `include("file.jl")` calls and module
definitions. Julia loads this contiguous prefix before lowering the remaining
statements. The prefix travels as a separate record ahead of the lowered code.
The exporter must load it before reading that code, since even a macro expansion
can already refer to a package. Relative includes are resolved beside the
script. Keep the helper files there. Imports of Base and Core alone, later
statements and documentation examples keep the usual path.
If an import fails, its lowered statement stays in the script. Only successful
imports before it can become part of the starting world.

The image lists the prefix in comments. It describes the world after loading
and the methods and bindings reached from the remaining script. The toy still
runs calls into the packages and helpers. Loading itself, including macro
expansion and package initialization, is trusted Julia code. Only use trusted
inputs and the same files, packages and environment throughout. Loading happens
in several processes. It must be repeatable and have no external effects.

The tools reject a prefix that throws, writes to either stream, or defines an
extra test entry point. The exporter compares snapshots of writable objects
in the setup modules across the toy run. A change can leave the exporter
looking at the final contents instead of the initial ones. These checks cannot
detect all effects, such as a change to an external file. Check the original
script separately. A successful export alone says nothing about agreement.

For a separate pass on refusals, `UNTIL_UNWRITTEN=1` traces only as far as
the first unsupported C call. This includes requesting nondefault lists
of module names. The image names the call where the toy stopped. What
the toy wrote up to there must be how Julia's own run begins, or there is no
image. Record the evaluator’s stop separately. It can have a different cause.
Check any output against the original script. An empty output matches every
run and cannot establish that the evaluator reached the cutoff. A short trace gives
no expected final result.

Run the script tests from this folder with

```sh
julia -O1 --startup-file=no --threads=1 -C x86-64 test_setup.jl
```

The program is alone in `Main`, as in a plain Julia. The lowerer, the
exporter and the prelude work in modules without a name there, and the
exporter takes its own two names away before the program runs. So a program
can define a `+`, a `show` or an `Export` of its own. Only the entry `t001`
is there too. `ARGS` and `PROGRAM_FILE` are still those of the tools.

## When there is no image, or no row

The exporter runs a program several times in one process. Three things can
then make an image wrong, and each has its own answer.

- A program changes a global. The export ends with a message that names the
  program, and no image is written, since its neighbours start from the
  changed world too. Keep the state inside the function.
- The toy and Julia end differently. Another Julia runs the program afresh.
  If it agrees with the first Julia, its answer counts and the row notes what
  the toy said. If not, the row is left out, with all the answers. An export
  of a single call, without `--batch`, ends with an error instead.
- A run changes a literal inside a function's code. Only a different answer
  shows this. If the answers agree, the image can hold the changed literal.

`--batch PROGRAM.jl OUTDIR --isolated` closes the last gap for one program
that returns a number, a character or `nothing`. It discovers once here,
gets the answer from a fresh Julia, and ends with an error if they differ.
It isn't the default: it refuses programs that throw or exit, and batches.

```sh
JULIA=/path/to/julia-1.14.0-rc1/bin/julia bun test ./exporter.test.ts
```

runs one small program for each fault that the exporter and
[lower.jl](../../yardstick/lower.jl) once had.

## Calls outside a trace

For symbolic inputs use `EXPORT_PATHS=1` with `export.jl --batch`.
[paths.jl](paths.jl) starts at dispatch tuples from the probes whose
selected methods ran. It asks rc1 for call targets in each unoptimized
inference frame. It follows all arms, including splats, iterator calls
and calls that return an argument to a throw. Inference supplies edges.
The bodies still come from the original lowered code.

The search follows at most six edges from a root. It examines up to 512
specializations and adds at most 64 bodies. When inference gives no edge,
it also tries a direct global or literal callee in the lowered code. It
uses the arity if known and accepts up to four possible methods there.
These less precise paths run last and can add at most 16 of the 64 bodies.
The `Paths` line gives the counts. Unresolved dynamic targets, bindings,
unsupported bodies and calls beyond these bounds can still be missing.

Only traced questions go into `without_method`. The [symbolic
scanner](../../unknown-inputs/src/Scan.antt) checks a dispatch failure
against this list before treating it as a Julia exception. This protects
against an absent method. It cannot detect every wrong choice between
a present method and a more specific one that was left out.
