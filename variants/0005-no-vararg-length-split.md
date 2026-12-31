# Case 0005: `<:` doesn't split a `Vararg` on the left by length

- **Issue:** #579 (`upstream-julia`); upstream, feature requests
  [JuliaLang/julia#54746](https://github.com/JuliaLang/julia/issues/54746) and
  [JuliaLang/julia#64640](https://github.com/JuliaLang/julia/issues/64640)
- **Julia:** 1.14.0-rc1, `src/subtype.c`
- **Applies to:** the subtype relation, `crates/verne/types/specs/Atoms.antt` (`var_atoms`) and `subtype::is_subtype`, and through it specificity (`specific::more_specific`, #638), whose rules ask `<:`
- **Decided by:** the maintainer, 2026-12-21, on #541: `<:` is set inclusion, and none of the three
  departures is documented upstream as intended

## The bug

```julia
julia> Tuple{Vararg{Int}} <: Union{Tuple{}, Tuple{Int,Vararg{Integer}}}
false
```

Every value of the left is in the right: `()` is in `Tuple{}`, and a tuple of one or more `Int`s
is in `Tuple{Int,Vararg{Integer}}`. Julia checks the left `Vararg` against each member whole, and
no single member covers it.

## Why it qualifies

1. **Shown:** the reproduction, and the cause in the source.
2. **Recorded:** #579.
3. **Obvious fix:** the answer set inclusion gives, which the maintainer chose for the relation
   (#541). Upstream calls it a missing feature, not intended behaviour.

## What Verne does

A left `Vararg` splits into a fixed tuple for each length below a bound beyond every list in the
store, and one long piece (`var_atoms`), so the answer is true. `crates/verne/types/tests/src/subtype_tests.rt`
holds the case.

## Specificity inherits it

`Base.morespecific` asks `<:` (`jl_subtype`) at its entry and inside its rules, so where Julia's `<:`
misses a split `Vararg`, its specificity answers differently from Verne's:

```julia
julia> Base.morespecific(Union{Tuple{Vararg{Number}}, Union}, Union{Tuple{}, Int, Tuple{Number,Vararg{Number}}, Union})
false   # Verne: `a <: b`, so `b` isn't more specific; Julia, not seeing `a <: b`, says `b` is
```

The difftest's oracle (`tools/julia/difftest/specificity.jl`) answers such cases by Julia's specificity
rules with the fixed `<:`, and `Base.morespecific` everywhere else.
