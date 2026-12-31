# Loops, closures and cleanup

<!-- Printed by tools/typescript/src/rules.ts from tools/typescript/lib/rules_table.ts: change the table, not this page. -->

Part of [the rulebook of Julia](README.md), which says what the verdicts mean.

**A `global` function in a loop that never runs isn't defined.**
*promised* · Exact · Verne agrees

```julia
while false
    global f() = 1
end
println(isdefined(Main, :f))
# false
```

When the condition is false at the start, the body is never evaluated
([loops](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/control-flow.md#L414)). 1.13 still created `f`, without a method, and printed
`true`. Tests of 1.14's lowering hold the new answer
([definitions](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/JuliaLowering/test/closures.jl#L1342)).

**With `outer`, a new value for `i` is still there in the inner loop's next round.**
*open* · Exact · Verne agrees

```julia
let i = 0
    for outer i in 1:1, j in 1:2
        println((i, j))
        i = 3
    end
end
# (1, 1), then (3, 2)
```

The manual says that both variables are set again in each round of the inner loop
([nested loops](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/control-flow.md#L564)). Without `outer` that holds, and the second line is
`(1, 2)`. It doesn't mention `outer` there. Every version since 1.10 prints this.

**Closures made in a loop share a variable from outside the loop.**
*a bug* · [#936](https://github.com/crutcher/verne/issues/936) · Exact · Verne refuses it so far ([#1658](https://github.com/crutcher/verne/issues/1658), [#2060](https://github.com/crutcher/verne/issues/2060))

```julia
function f()
    local x
    fs = Any[]
    for i in 1:2
        x = i
        push!(fs, () -> x)
    end
    fs[1]()
end
println(f())
# 2; 1.14.0-rc1 and rc2: 1
```

There is one `x`, and its last value is 2: an assignment goes to the local that exists
([scope](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/variables-and-scoping.md#L238)). Only variables that are new in the body are fresh in
each round ([loops](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/variables-and-scoping.md#L653)). New in 1.14: 1.13 prints 2.

**A `return` in `finally` makes the error disappear.**
*promised* · Exact · Verne agrees

```julia
function f()
    try
        error("lost")
    finally
        return 2
    end
end
println(f())
# 2
```

`finally` runs on the way out, and the error goes on when it's done
([`finally`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/control-flow.md#L898)). A `return` leaves before that. The same is true of
`break` and `continue`, which Julia's tests hold
([exceptions](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/JuliaLowering/test/exceptions.jl#L481)).

**`try` catches the error of a negative tuple length, also when the type isn't used.**
*a bug* · [#2926](https://github.com/crutcher/verne/issues/2926) · Exact · Verne refuses it so far ([#1637](https://github.com/crutcher/verne/issues/1637), [#2091](https://github.com/crutcher/verne/issues/2091))

```julia
function f(n)
    try
        NTuple{n,Int}
        return "no error"
    catch
        return "caught"
    end
end
println(f(-1))
# caught; 1.14.0-rc1 and rc2: no error
```

`NTuple{-1,Int}` is an error. The compiler takes the expression for one that can't fail, and removes it because
nothing uses it. Without that step (`--compile=min`), Julia prints `caught`. It's wrong in every version since
1.10.

**A `return` in `finally` replaces the value that `try` was returning.**
*promised* · Exact · Verne agrees

```julia
function f()
    try
        return 1
    finally
        return 2
    end
end
println(f())
# 2
```

`finally` runs however the block is left, a `return` included
([finally](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/control-flow.md#L903)). Its own `return` happens then, and the first one never
finishes.

**An `if` that takes no branch gives `nothing`, but a failed `&&` gives `false`.**
*promised* · Exact · Verne agrees

```julia
println(if false
    1
end)
println(false && 1)
# nothing, then false
```

The manual offers `cond && statement` in place of a short `if`
([short-circuit evaluation](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/control-flow.md#L333)). The two do the same, but their values
differ: `&&` gives the value of the last part that it evaluated.

**`break` in a loop over two ranges leaves both.**
*promised* · Exact · Verne agrees

```julia
for i in 1:2, j in 1:2
    println((i, j))
    break
end
# (1, 1)
```

`for i in 1:2, j in 1:2` reads like two nested loops, where `break` would end the inner one and print
(2, 1) next. The manual says that it ends the whole nest
([loops](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/control-flow.md#L563)).

**The `else` of a `try` doesn't run when the `try` block returns.**
*promised* · Exact · Verne agrees

```julia
function f()
    try
        return 1
    catch
        return 2
    else
        print("else ran ")
    end
end
println(f())
# 1
```

`else` is for a block that reaches its end without an error
([else](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/control-flow.md#L866)). A `return` leaves before that, although nothing was
thrown.

**`for` keeps the value that it started to iterate, also when the loop gives its name a new one.**
*promised* · Exact · Verne agrees

```julia
let iter = (1, 2)
    for x in iter
        println(x)
        iter = ()
    end
end
# 1, then 2
```

The manual writes the loop out as calls of `iterate(iter)` and `iterate(iter, state)`
([iteration](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/interfaces.md#L45)). Read with a name for `iter`, the second call would get the
empty tuple. It gets the value from the start of the loop.
