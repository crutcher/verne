# Case 0006: `<:` isn't transitive through `Type{T}`'s kind cover over tuples

- **Issue:** #598 (`upstream-julia`)
- **Julia:** 1.14.0-rc1, `src/subtype.c` (`typeeq_kind_mask` and its use in `subtype`)
- **Applies to:** the subtype relation, `crates/verne/types/specs/Atoms.antt` (`atyp`, `covers_node`) and
  `subtype::is_subtype`
- **Decided by:** the maintainer, 2026-12-21, on #541: `<:` is set inclusion, and none of the
  departures there is documented upstream as intended

## The bug

```julia
julia> A = Tuple{Type{Int}}; B = Tuple{Union{DataType,UnionAll}}; C = Union{Tuple{DataType},Tuple{UnionAll}};

julia> (A <: B, B <: C, A <: C)
(true, true, false)
```

`Type{Int} <: Union{DataType, UnionAll}` holds by the kind cover: Julia gives `Int`'s class the
kinds `DataType` and `UnionAll` (`typeeq_kind_mask`), and the union holds both. Inside a tuple, the
right side's union of tuples is checked against the whole `Type{Int}`, not one kind at a time, so
no single member covers it. `<:` is then not transitive: `A <: B` and `B <: C`, but not `A <: C`.

## Why it qualifies

1. **Shown:** the reproduction, and the cause in the source.
2. **Recorded:** #598.
3. **Obvious fix:** the answer set inclusion gives, which the maintainer chose for the relation
   (#541), and which keeps `<:` transitive.

## What Verne does

`Type{t}` splits into one atom per kind of `t` (`atyp k t`), and tuples distribute over atoms as
they do over unions, so `A <: C` is true. `crates/verne/types/tests/src/subtype_tests.rt` holds the case
(`type_of_as_julia`).
