# Types and dispatch

<!-- Printed by tools/typescript/src/rules.ts from tools/typescript/lib/rules_table.ts: change the table, not this page. -->

Part of [the rulebook of Julia](README.md), which says what the verdicts mean.

**`A <: B` is false when a value of `A` isn't in `B`.**
*a bug* · [#540](https://github.com/crutcher/verne/issues/540) · Exact · Verne is right ([case 0004](../../variants/0004-unsound-tuples-of-unions.md))

```julia
U = Union{Int8,Int16,Int32}
A, B, C = Union{Int8,Int16}, Union{Int8,Int32}, Union{Int16,Int32}
R = Union{Tuple{A,A,A},Tuple{B,B,B},Tuple{C,C,C}}
x = (Int8(1), Int16(1), Int32(1))
println((Tuple{U,U,U} <: R, x isa Tuple{U,U,U}, x isa R))
# (false, true, false); 1.14.0-rc1 and rc2: (true, true, false)
```

A type is a set of values, and `<:` asks for a subset
([types](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/devdocs/types.md#L22)). Here `x` is in the left type and not in the right one. Julia stops
going through the combinations too early.

**The element type of an empty broadcast is a guess of the compiler.**
*free* · Exact · Verne refuses it so far ([#2061](https://github.com/crutcher/verne/issues/2061), [#2093](https://github.com/crutcher/verne/issues/2093))

```julia
println(eltype(typeof.(Int[])))
# DataType
```

Without an element to look at, Julia takes the type that inference expects
([empty](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/broadcast.jl#L961)). Its documentation says that such a guess can change at any time
([`promote_op`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/promotion.jl#L537)). With `--compile=min`, the same Julia prints
`Core.TypeEgal{Int64}`.

**A type parameter can be without a value in its own method.**
*promised* · Exact · Verne refuses it so far ([#2611](https://github.com/crutcher/verne/issues/2611))

```julia
f(::Tuple{Vararg{T}}) where {T} = @isdefined(T)
println((f(()), f((1,))))
# (false, true)
```

`()` matches the signature, but has no element that says what `T` is. The method runs all the same, and reading
`T` throws an `UndefVarError`. Base has a method that counts on it, and a comment that says so
([`reduce_empty_iter`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/reduce.jl#L385)).

**`f(::DataType)` wins over `f(::Type{T}) where {T}`, but not when `T` has a bound.**
*promised* · Exact · Verne refuses it so far ([#2462](https://github.com/crutcher/verne/issues/2462))

```julia
f(::Type{T}) where {T} = "any type"
f(::DataType) = "DataType"
f(::Type{T}) where {T<:Integer} = "integer type"
println((f(Float64), f(Int)))
# ("DataType", "integer type")
```

`Float64` fits the first two methods, and `Int` fits all three. The method for any type also takes types such as
`Vector`, which aren't a `DataType`. Julia's tests fix both halves
([specificity](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/test/specificity.jl#L332)).

**`F{0,Int,String}` gives each argument to its own parameter.**
*a bug* · [#3043](https://github.com/crutcher/verne/issues/3043) · Exact · Verne refuses it so far ([#2474](https://github.com/crutcher/verne/issues/2474))

```julia
F{N,T,U} = Tuple{NTuple{N,T},U}
println(F{0,Int,String})
# Tuple{Tuple{}, String}; 1.14.0-rc1 and rc2: Tuple{Tuple{}, Int64}
```

The arguments are put in one after the other, each for the outermost parameter
([application](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/types.md#L1126)). `NTuple{0,T}` is `Tuple{}`, so Julia drops `T` as unused.
`Int` then lands in `U`, and `String` is lost without an error. Every version since 1.10 does that.

**A union can cover a tuple type by taking the empty tuple in one arm and the rest in another.**
*a bug* · [#579](https://github.com/crutcher/verne/issues/579) · Exact · Verne refuses it so far ([#2611](https://github.com/crutcher/verne/issues/2611))

```julia
A = Tuple{Vararg{Int}}
B = Tuple{Int,Vararg{Integer}}
println(A <: Union{Tuple{},B})
# true; 1.14.0-rc1 and rc2: false
```

[`Vararg{Int}`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/types.md#L1032) admits any number of integers of type `Int`.
If there's a first one, `B` takes it and admits every remaining element. That covers [every tuple](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/devdocs/types.md#L22) in `A`.

**A value that belongs to two types also belongs to their intersection.**
*a bug* · [#2885](https://github.com/crutcher/verne/issues/2885) · Exact · Verne refuses it so far ([#2611](https://github.com/crutcher/verne/issues/2611))

```julia
A = Tuple{Real,Vararg{Union{String,T}}} where T<:Real
B = Tuple{S,Vararg{Union{String,S}}} where S
X = Tuple{Int,Int,String}
println((X <: A, X <: B, X <: typeintersect(A, Union{Nothing,B})))
# (true, true, true); 1.14.0-rc1 and rc2: (true, true, false)
```

Choose `Int` for both parameters. The second element uses that choice and the third uses
`String`. Adding `Nothing` to one side cannot remove this common tuple
([even an approximate intersection must contain it](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/runtime_internals.jl#L1225)).
