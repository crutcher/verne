# Case 0009: two types can each be more specific than the other, through a variable bounded by `Union{}`

- **Issue:** #2393 (`upstream-julia`)
- **Julia:** 1.14.0-rc1, `src/subtype.c` (`type_morespecific_`: the rule for a type variable whose upper
  bound is `jl_bottom_type`, and the `Type{Union{}}` rule)
- **Applies to:** open specificity, `crates/verne/types/specs/GSpecific.antt` (`tv_a`) and
  `gspecific::more_specific_g`
- **Decided by:** the maintainer, 2026-12-26, on #646: diverge, answering "unknown" rather than both
  ways

## The bug

```julia
julia> A = Pair{S, U} where {T<:Union{}, S<:Type{T}, U<:Integer};

julia> B = Pair{R, V} where {R<:Type{Union{}}, V<:AbstractString};

julia> (A <: B, B <: A, Base.morespecific(A, B), Base.morespecific(B, A))
(false, false, true, true)
```

With `T<:Union{}`, `Type{T}` and `Type{Union{}}` are the same type, but each is scored above the
other:
- `Type{T}` against `Type{Union{}}` compares `T` with `Union{}` invariantly, and the rule for a variable
  whose upper bound is `Union{}` says true.
- `Type{Union{}}` against `Type{T}` is true by the `Type{Union{}}` rule.

So `jl_type_morespecific_no_subtype(Type{T} where T<:Union{}, Type{Union{}})` is true both ways, and
`morespecific` lifts it to `A` and `B`. Specificity is then not asymmetric, although
`tuple_morespecific` asserts that it is and the method order relies on it.

## Why it qualifies

1. **Shown:** the reproduction, and the two rules in the source.
2. **Recorded:** #2393.
3. **Obvious fix:** an answer of "unknown" where the variable's upper bound is `Union{}`. It changes
   only types that no real signature writes, and it keeps specificity asymmetric. That is the
   property #646 proves.

## What Verne does

`tv_a` answers `none` where Julia's rule answers `true`: an opened variable whose upper bound is
`Union{}`, compared invariantly. `crates/verne/types/tests/src/gspecific_tests.rt` holds the case
(`open_ms_types_agree_with_julia`).
