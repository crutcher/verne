# Order of evaluation

<!-- Printed by tools/typescript/src/rules.ts from tools/typescript/lib/rules_table.ts: change the table, not this page. -->

Part of [the rulebook of Julia](README.md), which says what the verdicts mean.

**`a < b < c` doesn't promise which of its operands is evaluated first.**
*free* · Exact · Verne agrees

```julia
f(x) = (print(x, " "); x)
println(f(1) < f(2) < 3)
# 1 2 true
```

The manual calls the order undefined, and promises only that the middle one is evaluated once
([chained comparisons](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/mathematical-operations.md#L385)). 1.14 goes from left to right,
and so does Verne. 1.13 printed `2 1 true`. Where the order matters, use `&&`.

**In `a.f(...)`, `a.f` is read before the value of a keyword is evaluated.**
*open* · Exact · Verne agrees

```julia
a = (f=string,)
println(a.f(10; base=(a = (f=repr,); 2)))
# 1010
```

1.13 read `a.f` last, called `repr`, and threw an error. A test of Julia's fixes the order of the arguments,
from left to right ([keywords](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/test/keywordargs.jl#L328)). We found neither a test nor a sentence about
the function in front of them, so this can change again.

**`v[i] += y` works out the index once, before `y`.**
*promised* · Exact · Verne refuses it so far ([#2061](https://github.com/crutcher/verne/issues/2061))

```julia
a = (i=1,)
v = [0, 0]
v[a.i] += (a = (i=2,); 1)
println(v)
# [1, 0]
```

So it reads and writes the same element, even when `y` changes what the index is made of. 1.13 read `a.i`
twice: it took the old value from `v[1]`, stored the new one in `v[2]`, and printed `[0, 1]`. A test of 1.14's
lowering asks for one evaluation ([indices](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/JuliaLowering/test/assignments.jl#L375)).

**`x, y = 1, f()` calls `f` before it assigns `x`.**
*promised* · Exact · Verne agrees

```julia
x = 0
f() = x
x, y = 1, f()
println((x, y))
# (1, 0)
```

The value on the right is complete before it's taken apart
([destructuring](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/functions.md#L394)), so `f` sees the old `x`. 1.13 assigned `x` first and
printed `(1, 1)`. A test holds the new order, and says that the older lowering fails it
([side effects](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/JuliaLowering/test/destructuring.jl#L174)).

**`a[i] = v` evaluates `v` first, then `a`, then `i`.**
*promised* · Exact · Verne refuses it so far ([#2061](https://github.com/crutcher/verne/issues/2061))

```julia
say(name, x) = (print(name, " "); x)
v = [0]
say("array", v)[say("index", 1)] = say("value", 5)
println(v)
# value array index [5]
```

The right-hand side comes first, and then the target from left to right. Every version since 1.10 does it.
A test of 1.14's lowering fixes it, for a chain of assignments
([order](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/JuliaLowering/test/assignments.jl#L187)).

**`a < m() < b` calls `m` once.**
*promised* · Exact · Verne agrees

```julia
n = 0
m() = (global n += 1; 2)
println((1 < m() < 3, n))
# (true, 1)
```

The chain means two comparisons joined by `&&`, but written out that way it would call `m` twice. The manual
says that the middle expression is evaluated only once
([chains](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/mathematical-operations.md#L385)).

**A dotted chain joins its comparisons with `Base`'s `&`, whatever `&` means around it.**
*promised* · Exact · Verne agrees

```julia
let (&) = (x, y) -> false
    println((1 .< 2 .< 3, true & true))
end
# (true, false)
```

The manual says that elementwise chains use the `&` operator
([chains](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/mathematical-operations.md#L363)). 1.14 takes `Base`'s, while an `&` that is
written out is the local one. 1.10 to 1.13 use the local one in both places, and print (false, false).
