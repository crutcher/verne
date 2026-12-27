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
([loops](https://github.com/JuliaLang/julia/blob/31c5bbd047612f15edd28bc59753774b3a217f99/doc/src/manual/control-flow.md#L414)). 1.13 still created `f`, without a method, and printed
`true`. Tests of 1.14's lowering hold the new answer
([definitions](https://github.com/JuliaLang/julia/blob/31c5bbd047612f15edd28bc59753774b3a217f99/JuliaLowering/test/closures.jl#L1342)).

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
([nested loops](https://github.com/JuliaLang/julia/blob/31c5bbd047612f15edd28bc59753774b3a217f99/doc/src/manual/control-flow.md#L564)). Without `outer` that holds, and the second line is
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
([scope](https://github.com/JuliaLang/julia/blob/31c5bbd047612f15edd28bc59753774b3a217f99/doc/src/manual/variables-and-scoping.md#L238)). Only variables that are new in the body are fresh in
each round ([loops](https://github.com/JuliaLang/julia/blob/31c5bbd047612f15edd28bc59753774b3a217f99/doc/src/manual/variables-and-scoping.md#L653)). New in 1.14: 1.13 prints 2.

**A `return` in `finally` makes the error disappear.**
*promised* · Exact · Verne refuses it so far ([#2091](https://github.com/crutcher/verne/issues/2091))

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
([`finally`](https://github.com/JuliaLang/julia/blob/31c5bbd047612f15edd28bc59753774b3a217f99/doc/src/manual/control-flow.md#L898)). A `return` leaves before that. The same is true of
`break` and `continue`, which Julia's tests hold
([exceptions](https://github.com/JuliaLang/julia/blob/31c5bbd047612f15edd28bc59753774b3a217f99/JuliaLowering/test/exceptions.jl#L481)).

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
