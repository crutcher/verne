# Calls and methods

<!-- Printed by tools/typescript/src/rules.ts from tools/typescript/lib/rules_table.ts: change the table, not this page. -->

Part of [the rulebook of Julia](README.md), which says what the verdicts mean.

**A method for one argument doesn't step in while `f()` fills in its defaults.**
*open* · Exact · Verne agrees

```julia
f(x=1, y=x) = y
f(x::Int) = 2
println(f())
# 1
```

The manual describes `f()` as a call with all the defaults
([methods](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/methods.md#L883)). It doesn't say whether that call goes through `f(1)` when
a default uses an earlier argument. 1.14 fills in both at once. 1.13 called `f(1)`, found the new method, and
printed 2.

**A default doesn't see the names that an earlier argument unpacks.**
*open* · Exact · Verne agrees

```julia
x = 7
f((x, y), z=x) = (x, z)
println(f((1, 2)))
# (1, 7)
```

The default `z=x` reads the global `x`. The manual says that a default sees the arguments before it
([scope](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/functions.md#L889)), and that `(x, y)` is unpacked by an assignment
([unpacking](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/functions.md#L586)). It doesn't say whether the unpacked names count as
arguments. Every version since 1.10 prints this.

**`Type{Int}` matches `Int`, but `Tuple{Type{Int}}` doesn't match the type of `(Int,)`.**
*promised* · Exact · Verne agrees

```julia
f(::Type{Int}) = "applies"
println((f(Int), typeof((Int,)) <: Tuple{Type{Int}}))
# ("applies", false)
```

A tuple's type holds the type of each element
([tuple types](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/types.md#L986)), and the type of `Int` is `DataType`. So
`typeof((Int,))` is `Tuple{DataType}`, which also holds `(String,)`. A call looks at the argument itself,
and finds the method.

**A splat reads a constant array as it is at the call.**
*a bug* · [#2207](https://github.com/crutcher/verne/issues/2207) · Exact · Verne refuses it so far ([#2061](https://github.com/crutcher/verne/issues/2061), [#2066](https://github.com/crutcher/verne/issues/2066))

```julia
const v = [1, 2]
largest(a) = max(a...)
now() = largest(v)
before = now()
v[1] = 3
println((before, now()))
# (2, 3); 1.14.0-rc1: (2, 2)
```

`a...` passes the values that the array contains ([splatting](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/functions.md#L667)). The
name `v` is constant, but its elements aren't. 1.13 and 1.14.0-rc1 keep the elements from when `now` was
compiled. 1.14.0-rc2 is right again (`JuliaLang/julia#65826`).

**`x^2` calls another function than `x^n` with `n = 2`.**
*promised* · Exact · Verne refuses it so far ([#2082](https://github.com/crutcher/verne/issues/2082), [#2358](https://github.com/crutcher/verne/issues/2358))

```julia
struct P end
Base.:^(::P, n::Int) = "ordinary"
Base.literal_pow(::typeof(^), ::P, ::Val{n}) where {n} = "literal"
n = 2
println((P()^n, P()^2))
# ("ordinary", "literal")
```

An exponent written as an integer goes to `Base.literal_pow`, which can be specialized for that exponent
([docstring of `^`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/promotion.jl#L472)). Without a method there, it calls `^`, so most types never
show the difference.

**Assigning to an argument in a default can't change the value already passed.**
*a bug* · [#3034](https://github.com/crutcher/verne/issues/3034) · Exact · Verne is right ([case 0012](../../variants/0012-default-argument.md))

```julia
f(x, y=(x=2), z=0) = x
println(f(1))
# 1; 1.14.0-rc1 and rc2: 2
```

The method for one argument forwards it to the method for three
([optional arguments](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/methods.md#L885)). In `f(x, (x=2), 0)` the first argument
is already 1 when the assignment runs. Both release candidates read `x` again. 1.10 and 1.13 print 1.

**`a[i]` calls `Base.getindex`, whatever `getindex` means around it.**
*promised* · Exact · Verne agrees

```julia
getindex(x::Int, i) = 0
println((1[1], getindex(1, 1)))
# (1, 0)
```

The manual says that bracket indexing is equivalent to a call of `getindex`
([indexing](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/arrays.md#L628)). It's `Base`'s function that is meant. The `getindex`
defined here is a new one, of this module, and only a call that is written out reaches it.

**A method that names two arguments wins over one that takes any number.**
*promised* · Exact · Verne agrees

```julia
f(x, y) = "two"
f(x...) = "any number"
println((f(1, 2), f(1)))
# ("two", "any number")
```

Both methods take two values of any type, and there is no ambiguity. The one with a fixed number of arguments
is the more specific one. The manual says so of a catch-all
([methods](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/methods.md#L241)).

**`f(x) = v` defines a method. It never stores `v` in what `f(x)` gives.**
*promised* · Exact · Verne agrees

```julia
mutable struct Box
    x::Int
end
b = Box(0)
content(a) = a.x
content(b) = 7
println((b.x, content(b)))
# (0, 7)
```

The last line but one looks like a write into `b.x`. It defines `content` again, with an argument that happens
to be named `b`, and `b.x` keeps its 0. The manual says that a call can't be assigned to
([differences from R](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/noteworthy-differences.md#L150)).

**How deep a recursion can go isn't promised.**
*free* · Profile · Verne agrees

```julia
f(n) = n == 0 ? 0 : 1 + f(n - 1)
println(f(8192))
# 8192
```

The same Julia with `--compile=min` throws a `StackOverflowError` here, with a warning. The limit is the size
of the stack, and each way of running the code uses its own amount of it for a call.
