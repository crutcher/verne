# Case 0004: `<:` is unsound on tuples of unions

- **Issue:** #540 (`upstream-julia`); upstream, [JuliaLang/julia#63478](https://github.com/JuliaLang/julia/issues/63478)
- **Julia:** 1.14.0-rc1, `src/subtype.c` (the `x_reps > 2` shortcut in the union enumeration)
- **Applies to:** the subtype relation, `crates/verne/types/specs/Atoms.antt` (`is_sub`) and `subtype::is_subtype`
- **Decided by:** the maintainer, 2026-12-21, on #541: `<:` is set inclusion

## The bug

```julia
julia> U3 = Union{Int8,Int16,Int32}; A = Union{Int8,Int16}; B = Union{Int8,Int32}; C = Union{Int16,Int32};

julia> Tuple{U3,U3,U3} <: Union{Tuple{A,A,A},Tuple{B,B,B},Tuple{C,C,C}}
true

julia> (Int8(1), Int16(1), Int32(1)) isa Union{Tuple{A,A,A},Tuple{B,B,B},Tuple{C,C,C}}
false
```

The value is in the left and not in the right, so `<:` claims an inclusion that doesn't hold. The
enumeration of the left's union choices stops early once a variable is seen more than twice.

## Why it qualifies

1. **Shown:** the reproduction, a value that is a counterexample, and the cause in the source.
2. **Recorded:** #540, and upstream.
3. **Obvious fix:** a type is the set of its values, as Julia's documentation describes `<:`; the
   full enumeration gives false.

## What Verne does

`is_sub` distributes the unions through the tuple into atoms and asks that each be covered, so it
answers false. It is proved sound and complete for set inclusion (`lemmas/Atoms.antt`).
`crates/verne/types/tests/src/subtype_tests.rt` holds the case.
