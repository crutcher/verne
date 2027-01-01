# Assignment

<!-- Printed by tools/typescript/src/rules.ts from tools/typescript/lib/rules_table.ts: change the table, not this page. -->

Part of [the rulebook of Julia](README.md), which says what the verdicts mean.

**An assignment has the value of its right-hand side, also when it unpacks.**
*a bug* · [#3035](https://github.com/crutcher/verne/issues/3035) · Exact · Verne is right ([case 0010](../../variants/0010-unpacking-value.md))

```julia
x = (1, 2)
z = (x, y) = x
println(z)
# (1, 2); 1.14.0-rc1 and rc2: 1
```

The manual says so of every assignment ([value](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/variables.md#L169)). Julia unpacks into
`x` first, and then reads `x` again to set `z`. Every version since 1.10 does that. A repair is open
(`JuliaLang/julia#66178`).

**`a[2], a[1] = a` swaps two elements.**
*promised* · Exact · Verne refuses it so far ([#2061](https://github.com/crutcher/verne/issues/2061))

```julia
a = [1, 2]
a[2], a[1] = a
println(a)
# [2, 1]
```

The right-hand side is the array itself, not a copy, but both elements are read before one is stored. Storing
`a[2]` first and then reading it would give `[1, 1]`. Julia's tests hold this case
([no mutation](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/test/syntax.jl#L3173)).

**`y = (b.n = 1.0)` sets `y` to 1.0, although the field stores the integer 1.**
*promised* · Exact · Verne agrees

```julia
mutable struct Box
    n::Int
end
b = Box(0)
y = (b.n = 1.0)
println((y, b.n))
# (1.0, 1)
```

The field converts what it's given. The assignment still has the value of its right-hand side
([value](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/variables.md#L169)), not the value that was stored. So `y = b.n = 1.0` can leave
`y` and `b.n` with different types.

**A typed variable doesn't call your `convert` for a value that already has the type.**
*open* · Exact · Verne refuses it so far ([#2082](https://github.com/crutcher/verne/issues/2082))

```julia
struct D end
Base.convert(::Type{D}, d::D) = error("never called")
f(v) = (x::D = v; x)
println(f(D()))
# D()
```

The manual says that every assigned value is converted with `convert`
([declarations](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/types.md#L85)), and that `convert` is expected to return such a value as it
is ([conversion](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/conversion-and-promotion.md#L133)). Only a `convert` that breaks the second
rule shows whether it's called. Every version since 1.10 skips it.

**`x[[1, 1]] .+= 1` adds one; through a view, it adds two.**
*open* · Exact · Verne refuses it so far ([#2061](https://github.com/crutcher/verne/issues/2061), [#2093](https://github.com/crutcher/verne/issues/2093))

```julia
x = [1]
x[[1, 1]] .+= 1
y = [1]
v = view(y, [1, 1])
v .+= 1
println((x, y))
# ([2], [3])
```

The docstring describes an update as `A[:] = broadcast(f, A, B)`
([`broadcast!`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/broadcast.jl#L872)), which gives 2 in both cases. Through the view, the second addition
reads what the first one stored. Julia's authors have left this open since 2019 (`JuliaLang/julia#31392`). Every
version since 1.10 prints this.

**An untyped global can't take a narrower type after its first assignment.**
*a bug* · [#3331](https://github.com/crutcher/verne/issues/3331) · Exact · Verne refuses it so far ([#2798](https://github.com/crutcher/verne/issues/2798))

```julia
module A
    global x
    setglobal!(A, :x, "ok")
    try
        global x::AbstractString
        println("accepted")
    catch e
        println(typeof(e))
    end
end
# ErrorException; 1.14.0-rc1 and rc2: accepted
```

The write fixes the binding type at `Any`. A later declaration can't narrow it
([typed globals](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/variables-and-scoping.md#L803)). The string fits
`AbstractString`, but a writer could still store an integer. 1.10 rejects the declaration. 1.13 accepts it.

**An explicit import can take the place of a bare `global` declaration.**
*a bug* · [#3042](https://github.com/crutcher/verne/issues/3042) · Exact · Verne refuses it so far ([#2354](https://github.com/crutcher/verne/issues/2354))

```julia
module A
    x = 1
end
global b
import .A: x as b
println(isdefined(Main, :b))
# true; 1.14.0-rc1 and rc2: false
```

The manual ranks `global b` below an explicit import
([precedence](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/modules.md#L339)). No one has given `b` a value or a type.
Julia warns of a conflict, ignores the import and leaves `b` without a value.

**Giving a property the name of a field doesn't change what `getfield` reads.**
*promised* · Exact · Verne agrees

```julia
struct Box
    n::Int
end
Base.getproperty(b::Box, s::Symbol) = 2
b = Box(1)
println((b.n, getfield(b, :n)))
# (2, 1)
```

`b.n` calls [`getproperty`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/docs/basedocs.jl#L3885). Our method answers 2 for every
name. [`getfield`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/docs/basedocs.jl#L2612) reads the stored value directly. Code that
inspects the representation of a value can rely on that difference.

**Building a typed array still calls the conversion when nobody uses the array.**
*a bug* · [#2890](https://github.com/crutcher/verne/issues/2890) · Exact · Verne refuses it so far ([#3206](https://github.com/crutcher/verne/issues/3206))

```julia
struct C end
const n = Ref(0)
Base.convert(::Type{Float64}, ::C) = (n[] += 1; 1.0)
f(x) = (Float64[x]; nothing)
f(C())
println(n[])
# 1; 1.14.0-rc1 and rc2: 0
```

Storing an element calls `convert` for the array's element type
([conversion](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/conversion-and-promotion.md#L105)). The [array literal](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/array.jl#L445)
promises the compiler it has no side effects. The counter shows why that promise is too strong.

**`x, x = 1, 2` leaves 2 in `x`.**
*promised* · Exact · Verne agrees

```julia
x, x = 1, 2
println(x)
# 2
```

A name may stand twice on the left. The values are assigned to the variables one after another
([destructuring](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/functions.md#L396)), so the last one stays.
