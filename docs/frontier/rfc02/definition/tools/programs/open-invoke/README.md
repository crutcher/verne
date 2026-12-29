# Checking the arguments of invoke

Run from the RFC 02 folder with the [evaluator](../../../../evaluator/README.md)
and Julia 1.14.0-rc1.

```sh
bun evaluator/count.ts programs definition/tools/programs/open-invoke --cores 1
```

For a fixed tuple, Julia checks each value with `isa` before choosing
a method. A type with a free variable, such as `v = Ref{Vector.var}`,
satisfies `v isa DataType` and fails `v isa Type{v}`. The distinction
matters because `Tuple{Core.Typeof(v)} <: Tuple{Type{v}}` is true.
A trailing `Vararg` selects the tuple subtype check. See `jl_tuple_isa`
and `jl_tuple1_isa` in rc1's `src/subtype.c`.

| Script | What to check | Output |
|---|---|---|
| V16 | The call throws before reading the static parameter. The catch tests for UndefVarError. | false |
| I01 | The second argument fails. The TypeError carries both the expected tuple type and the actual values. | true |
| I02 | A closed singleton and the kind of an open argument pass. A wrong argument count fails. | true on each of three lines |
| I03 | The same open argument passes with Vararg. | true |

These examples check the argument test for tuple signatures. They
do not cover invoking a Method or CodeInstance directly.
