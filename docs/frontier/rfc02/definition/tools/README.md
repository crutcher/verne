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
