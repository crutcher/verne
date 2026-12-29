# Methods the yardstick programs define

Of the 1,163 programs, 231 installed 614 ordinary method definitions.
Five definitions in C065, C078 and C167 repeat earlier signatures.
That leaves 609 distinct signature objects.
Thirty-three definitions have a type variable, including variables nested
inside arguments. Only U027 has a variable with two covariant uses.
It declares `first_of(t::Tuple{T,T}) where T`. Its lower bound is `Union{}`.

**No definition has a variable with a non-bottom lower bound.** So zero
of these signatures distinguish the two rules for repeated variables.
This says nothing about methods the programs call in the library.

## Repeat the count

Set `JULIA` to Julia 1.14.0-rc2 and export `YARDSTICK` as the root of the
yardstick archive. From this directory run

```sh
JULIA_LOAD_PATH=@stdlib OPENBLAS_NUM_THREADS=1 nice -n 19 "$JULIA" -O1 --startup-file=no --threads=1 programs.jl
```

Add `--list` after `programs.jl` to print every signature.

The script reads the 1,164 identifiers in `corrected/images` and drops
C105 (`run/many_methods`), the one [skipped in the count](../../yardstick/LOG.md#the-count-today).
The 42 replacement images use the same identifiers. This leaves 181 C
and 43 U conformance scripts and 939 D examples from the documentation.
The script checks a digest of all identifiers and source texts before
executing them. Use a trusted archive. Each program gets a fresh module
and temporary directory in one Julia process. The file that D0432 loads
with `evalfile` prints its arguments and adds two numbers.

The script visits all new ordinary methods, including constructors,
closures, keyword wrappers, extensions and the generator in D0279.
It counts a redefinition separately and also reports distinct signatures
by identity. The [shared counter](../census/count.jl) adds tuple slots
and takes the maximum across alternatives in a union. An open `Vararg` can supply
two slots. The repeat count excludes variables used invariantly.
Including them gives the same result.

This is a replay for definitions. It skips displaying prompt results.
A throw ends a script, while the next documentation prompt still runs.
Here 93 scripts and 94 prompts threw. With `--compile=min`, D0266 also
threw at its final prompt. All 614 printed signatures matched.
A definition that never runs leaves no method to inspect. Even
including unreached text, no file contains
`>:`, `TypeVar` or `UnionAll`. Of the twelve files the script lists with
multiple `<:` tokens, only C185 and D0528 chain them, in comparisons.
