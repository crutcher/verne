# A step of Julia 1.14.0-rc1

This directory defines one step of a Julia program in AnTT. Julia code,
including Base, is part of the input. The rows in [the table](table.tsv)
describe the work below that code. A row can stop with a reason when it
cannot answer. See [the architecture](ARCHITECTURE.md), [the data](SHAPES.md)
and [the decisions](DECISIONS.md) for the scope of the model.

Set RATTLE to the Rattle checkout and ANTT to its checker. From this
directory, check the definition with the following command.

```sh
nice -n 19 ./check.sh check --no-cache -j 1 --process-memory 3GiB src
```

On 2026-12-27 it admitted 6,844 declarations in 60 modules, in 13 s. This also writes
`antt-project.json`, which other folders here need and git ignores.

To run a few functions of your own and compare them with Julia, see
[the first example](../README.md#a-first-example). For many programs follow
[the evaluator instructions](../evaluator/README.md).
Use Julia 1.14.0-rc1 with `-O1 --startup-file=no --threads=1 -C x86-64`
for both the input image and the independent reference. For type printing,
export again with UNTIL_UNWRITTEN unset. Set PATIENCE and MOVES to 5000000
when using the yardstick. Several type displays can still exceed that limit.

## Type printing

Base searches the modules of a type for aliases. The exporter saves the
public part of each module it sees reflected, in binding order, including
export and deprecation flags. These are inputs to the run. A directory
does not supply the values of globals. Those still need ordinary bindings.
The raw binding partition row still uses the older sparse export facts.
It does not reconstruct every partition flag.

## What an image leaves out

An image says which modules a program's own modules use. It leaves out three
things of rc1's state: what `Main` uses while the program has no module of its
own, the flags of a binding, and most names of the modules that aren't the
program's. A run that asks for such a name stops and says so. Nothing notices
that a program asks for one of the other two.

* [Directory](src/Directory.antt) answers export queries and the default
  name query outside Main. A missing directory, a request for private names
  or a different combination of flags stops the run. Order belongs to this
  image. Nonzero `_using` flags stop because a reexport can change it.
* [FreeVars](src/FreeVars.antt) lists occurrences with their bounds.
  An unresolved TypeApp contributes one item.
  [Fields](src/Fields.antt) builds fresh vectors, including spare storage.
* [Intersect](src/Intersect.antt) uses the subtype search when it determines
  the parameters. It also handles several small cases for union aliases.
  It cannot compute arbitrary overlaps or infer all bounds. It declines
  nontrivial lower bounds, including ones nested in parameters (F69).
* [Matching](src/Matching.antt) handles the current world's query for all
  calls of a fresh function with a single eligible method. A slice of an
  older method table gives no guarantee that the next method is absent.
  The row leaves ordering and ambiguity unanswered.

* [Globals](src/Globals.antt) says what a name means, for everything that
  asks. [Loading](src/Loading.antt) loads files of parsed code, and has no
  lookup of its own. [names](../names/README.md) compares both with Julia.

The dispatcher is [Runtime](src/Runtime.antt). The table and the generated
names must agree. The headers of `tools/names.py` and `tools/table.py` give
the commands to regenerate their AnTT files.
