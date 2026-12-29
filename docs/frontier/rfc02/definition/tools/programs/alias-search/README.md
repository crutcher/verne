# What a type name stands for

From RFC 02, use Julia 1.14.0-rc1 and the [evaluator](../../../../evaluator/README.md).

```sh
INDEX_ALIASES=1 bun evaluator/count.ts programs definition/tools/programs/alias-search --cores 1
```

T01 prints two true answers followed by `Tuple{}`. The wrapper of
every tuple type is `Tuple`, even for a tuple with no elements.

T02 compares property lookup with field access, first on an open body
and then on a closed type. T03 needs the public alias `Fix1`. T04
checks that ordinary reflection still sees 1,255 names, including
`sin`, in a fresh vector on each call. T05 changes a method on an
unrelated type. Even an alias that cannot describe the requested type
can now print a line. Refusing to export or stopping is safe. Finishing
without the extra line is an error. Run each file in a fresh process.

T06 and T07 add a closure and a named function, respectively. Both
should still print `Vector{Int64}`. T08 adds a method to an existing
function after creating a fresh one. Even though `isone` looks harmless
here, the directory must stop. The check reasons about the callee's
identity and makes no list of functions that printing might call.

T09 checks a closure with a captured value. The callee slot is itself
a UnionAll. It names a fresh function for every value of its parameter.
The answers are 42 and `Vector{Int64}`.
