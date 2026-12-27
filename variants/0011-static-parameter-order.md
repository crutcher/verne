# Case 0011: whether a static parameter has a value can depend on how the `where` is written

- **Issue:** #3053 (`upstream-julia`)
- **Julia:** 1.14.0-rc1 and rc2, `src/subtype.c` (rc1's lines 1892–1928, 2008–2013, 2122–2176 and
  3578–3594)
- **Applies to:** a method's static parameters: `static_slots` in `crates/verne/types/specs/GSearch.antt`
- **Decided by:** the pull request for #1485

One symptom, with three causes. In each, Julia runs the method, but a read of the parameter throws, or
gives a value that breaks the signature's own bound.

## A failed choice of a union leaves its mark

```julia
early(x::Union{T,S}, y::T) where {S,T} = S
late(x::Union{T,S}, y::T) where {T,S} = S
println((Tuple{Union{T,S},T} where {S,T}) == (Tuple{Union{T,S},T} where {T,S}))
println(early(1, true))
println(late(1, true))
```

Julia prints `true`, then `Int64`, then throws an `UndefVarError` for `S`. `x` is tried as a `T` first.
That fails, since `T` is used twice and so has to be one concrete type, and `y` is a `Bool`. The only
choice left is `S = Int64`.

With `T` outermost, the inner `S` has already been recorded as having no value when the first choice fails.
The retry keeps that record (line 3589). When the second choice gives `S` the value `Int64`, the two
records differ, and the value counts as unknown (line 2141). With `S` outermost, the first choice fails
before it writes a record of `S`.

## A bound written from the other side

```julia
upper(x::S, y::T) where {T,S<:T} = (S,T)
lower(x::S, y::T) where {S,T>:S} = (S,T)
println((Tuple{S,T} where {T,S<:T}) == (Tuple{S,T} where {S,T>:S}))
println(upper(1, true))
println(lower(1, true))
```

Julia prints `true`, then `(Int64, Union{Bool, Int64})`, then throws on `T`. No choice failed here. `T` is
inner in `lower`, so it is left before `S` has its value, and its own value still names `S`. Lines 1908–1928
don't let such a value out, and the test at lines 2135–2138 leaves out a variable whose lower bound isn't
`Union{}`.

With `T` used twice (`(x::S, y::T, z::T) where {S,T>:S}`) there is no equal signature with the bound
reversed: `T` has to be concrete in `{T,S<:T}`, and needn't be in `{S,T>:S}`. `T`'s value is still the only
candidate for the least one: each `T` that admits the call holds the type of `x` and those of `y` and `z`,
and their union does.

## A type as an argument, under a bound

```julia
kind(x::T, y::S) where {T,S<:T} = (S, T, S <: T)
println(kind(nothing, Bool))
```

Julia prints `(DataType, Union{Nothing, Core.TypeEgal{Bool}}, false)`: the method runs with values that break
`S <: T`. The value reported for `S` is widened from the argument's own type to `DataType`, "only a local
view for checks and envout" (lines 2008–2013). The bound that `T` gets from `S` isn't widened. Verne widens
`S` first and gives `T = Union{Nothing, DataType}`.

## Why it qualifies

1. **Shown:** the reproductions, and the causes in the source.
2. **Recorded:** #3053 has the symptom and the first cause.
3. **Obvious fix:** the first two pairs of signatures are equal types, so the same call has to give the same
   values. In the third, the values have to satisfy the signature.

## What Verne does

It takes the first choice, in the order in which the union's members are stored, with which the whole
signature matches. Each parameter gets the least type that the arguments and the bounds ask for. A choice
that certainly fails leaves nothing behind. Where a value isn't certain, a read of it is refused (R1506),
and the method still runs if it doesn't read it.

The order of a union's own members does matter, in Julia and in Verne: `f(x::Union{S,T}, y::Union{S,T})`
and `f(x::Union{T,S}, y::Union{S,T})` fit `f(1, true)` in two ways each, and each member order names another
one of them first. Verne copies Julia there.

`tests/conformance/run/method_static_order.jl` and `method_static_relation.jl` have the first two sections'
programs, `method_static_kind_bound.jl` the third's. `method_static_bound_pin.jl` and
`method_static_bound_outer.jl` have a type fixed to `Union{}` by a `Type{S}` argument. The `.out` files keep
Julia's output, `run/known_differences.txt` lists those that differ, and `tests/conformance/run_check`
checks Verne's own output on both evaluators.
