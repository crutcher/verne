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

On 2026-12-28 it admitted 7,144 declarations in 75 modules. That
run used the cache; one from nothing is still to come. This also writes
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

## Files, and the lowerer

A program that opens, reads, writes or examines a file asks the outside, and
so does one that has the body of a generated method lowered. The task waits
in a form of `Pending` (see [State](src/State.antt)), and the answer
finishes that one operation. [Host](src/Host.antt) is a small outside for the
comparisons: a clean folder in memory, and the answers of Julia's lowerer that
the exporter recorded with the image. It isn't part of what Julia means. What
it can't answer it refuses, and the run stops.

A script can define a function with `@generated`. A call of it stops for now:
the generator is JuliaLowering, and that needs a C function that isn't defined
yet, `jl_compress_codelocs`. The generated functions of Base go through.

Julia's `IOStream` has a buffer, and the definition doesn't have it yet. So
the host gives a stream that writes the file for itself. Until it's closed,
no other stream can open the file, nobody can remove it, and after the first
write nobody can ask for its size: the run stops.

A stream needs a number from 3 on. If a file doesn't open, the reason isn't
defined. The time of a file has to be a whole number of seconds. The host's
machine is its own: the user is root, the umask is 022, and the clock stands
still. The comparisons give Julia the same umask. A program that prints a
file's owner, inode, device or time says something else on each machine.

## Regular expressions

[PCRE](src/PCRE.antt) has the rows for PCRE2, and the modules `Regex…` the
parser and the matcher. A pattern is a text with its options. It is parsed at
each use, so an image needs no compiled code of PCRE2. The rest is Base's own
code.

Defined are literals, classes, `\d \w \s` and their negations, anchors,
groups, names, alternatives, greedy, lazy and possessive repeats, lookahead,
lookbehind of one fixed width, a condition on a named group, and the options
`i m s x`, in a pattern too, and Julia's `a`. Everything else stops with its
reason: backreferences, atomic groups, `\p`, `\Q`, octal numbers, POSIX
classes, verbs, recursion, and the options with which `startswith` and an
empty match in `eachmatch` search. So does a pattern that PCRE2 refuses, since
its messages aren't defined, and a long search that PCRE2's stack of 1 MiB may
not suffice for.

One difference is on purpose, see [DECISIONS](DECISIONS.md):
`occursin(r"a+(?:b)?+a", "aa")` is true here and false in Julia.

The character tables are those of Unicode 17, as in Julia 1.14.0-rc1 and rc2.
`bun tools/regex_tables.ts --check` compares them with their source, and
`julia tools/regex_tables.jl` asks the running Julia about each character and
each pair without case. Both release candidates give all the same answers.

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
  calls of a function that the program itself made. With one method the
  signature can be any eligible one. With two to seven, all of them have to
  be tuples of plain concrete types, and the newest comes first. A slice of
  an older method table gives no guarantee that the next method is absent.
  Any other order, and ambiguity, stop the run.

* [Globals](src/Globals.antt) says what a name means, for everything that
  asks. [Loading](src/Loading.antt) loads files of parsed code, and has no
  lookup of its own. [names](../names/README.md) compares both with Julia.

The dispatcher is [Runtime](src/Runtime.antt). The table and the generated
names must agree. The headers of `tools/names.py` and `tools/table.py` give
the commands to regenerate their AnTT files.
