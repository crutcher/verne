# Which functions of `Base` run on `main` from Julia's own source

243 functions that Julia programs asked for and `main` lacked. For each, a program
defines it with Julia's own text (1.14.0-rc1), with the helpers it needs, and calls it
five to ten times. **42 give Julia's answers, 201 are refused, none gives a wrong answer**
(`main` at 814fab0cf, 2026-12-26).

```sh
VERNE=/path/to/verne JULIA=/path/to/julia-1.14.0-rc1/bin/julia bun run.ts
```

This takes two minutes, prints the counts and the groups, and fails if anything differs from
[table.tsv](table.tsv). Julia runs with `-O1 --startup-file=no --threads=1 -C x86-64`.

## What to remove first

**The first stop isn't the only one.** `run.ts` groups the programs by the first statement
that `verne` refuses. A second reading (`bun needs.ts`) looks for every obstacle in a
program's text. It is a search by pattern, so a rough guide: it can't see what a
builtin refuses at run time, such as `'a' - 0x20`.

| Obstacle | First stop of | Found in | The only one found in |
|---|--:|--:|--:|
| `struct P{T}` | 61 | 71 | 36 |
| integer intrinsics (`ctlz_int`, `bitcast`, ...) | 2 | 56 | 2 |
| `Union{x...}` | 37 | 47 | 1 |
| fields of a type (`T.super`) | 11 | 42 | 8 |
| `f(::Type{T}) where T` | 12 | 41 | 8 |

`Union{x...}` shows the difference. It stops 37 programs first, but with the union
written out none of the 37 runs (`needs.ts --splat`, same variables as above).

## What counts as a match

A match requires both processes to exit normally and their standard output to match
byte for byte. A Julia error, timeout, unexpected Verne error, missing file or change
from the table fails the check. For each refusal the runner checks the line in the full
program. It also runs the shared example in `stops/` on both engines. That example must
succeed in Julia and produce the same Verne diagnostic, including any number or foreign
symbol. The runner also compares both engines on [related cases](controls.jl) that
should work. For example, a tuple can be splatted into a call, and ordinary type
arguments can appear in a union. Combining those operations stops Verne.

## Reading the files

Each row covers a name from a log of what 909 refused programs asked for. The log isn't here.
The order is descending by `programs`, then `alone`, keeping input order on ties.
The latter counts programs with just this blocker. A program ID in a header
identifies one request. The `argument_types` column gives the recorded shapes
used here. The examples use new values. The input erases details such as the
actual type in `Type`, the callable in `Function` and many type parameters.
See the literal calls for the choices. A row does not cover every overload.
The files for `//` and `\` are `rational.jl` and `ldiv.jl`.

Each file gives the line selected by Julia's `which`, then the exact ranges copied
from Julia's [rc1 Base](https://github.com/JuliaLang/julia/tree/v1.14.0-rc1/base)
under the [Julia MIT license](https://julialang.org/license/). Comments identify changes
of qualification needed in Main. A constructor can be implicit in a struct declaration.
For generated methods the file includes the enclosing source. The helpers column
lists the extra methods, types or constants brought in. One entry can cover a family
of related constants, such as the tuples used to define `BitInteger`.
The calls print results, or selected fields and behavior for objects whose usual
display needs other methods. For example, the exception probes print the message.

This sample leaves out array, file, task and multiprecision workloads. It treats
broadcast and keyword variants as call forms. Some other names have no Julia method
body or have not been investigated. Only the names in the table have a verdict.
Helpers cover the selected paths up to the reported stop. For example, `ntuple` covers
lengths through ten. A blocked program can have further dependencies beyond the
first refusal. Types supplied by the host can matter even in a signature. A new
abstract range type in Main could not serve as the supertype of Julia's existing
range literals.

## Interpreting a stop

The `line` is the beginning of the statement Verne reports. The `first_stop` is a
diagnosis. Each reduction isolates one operation. Several rows can share one file.
There is no guarantee of minimal byte count or unique cause. The stop can happen
while defining a helper, evaluating an argument or calling the function. For
example, `foreach` stops on the three-argument range used as input.

The `NamedTuple` definition uses both an expression quote and `Core.eval`. Either
alone gets an unnumbered refusal. The table uses the quote as its reduction.
Four foreign calls report a specific symbol. Three more stop without that detail
and need a conversion to `Cint`. Verne inserts calls to `Base.cconvert` and
`Base.unsafe_convert` before the foreign call for arguments whose type is more
specific than `Any` (see `crates/verne/lower/src/tests.rt`, lines 956–961).
Their reductions use the first conversion.

Five names stop where the program defines `-` or `+` for characters again, which `main`
has built in. Without that definition they stop at their first call instead.
