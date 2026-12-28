# Numbers

<!-- Printed by tools/typescript/src/rules.ts from tools/typescript/lib/rules_table.ts: change the table, not this page. -->

Part of [the rulebook of Julia](README.md), which says what the verdicts mean.

**`div(x, y)` isn't always `x / y` without its fraction.**
*promised* · Exact · Verne agrees

```julia
println((div(6.0, 0.1), 6.0 / 0.1))
# (59.0, 60.0)
```

The `Float64` written as 0.1 is a little more than a tenth, so it fits into 6 only 59 times. `/` rounds the
quotient to the nearest `Float64`, which is 60.0. `div` works from the exact quotient and cuts it. Its docstring
explains this pair ([`div`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/div.jl#L52)).

**`length` of a range can overflow without an error.**
*promised* · Exact · Verne agrees

```julia
println(length(typemin(Int):typemax(Int)))
# 0
```

The range has 2^64 elements, and as an `Int` that wraps around to 0. The release notes say that `length` no longer
checks such ranges ([1.8](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/HISTORY.md#L1277)), and a test asks for this 0
([ranges](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/test/ranges.jl#L801)). `Base.checked_length` throws an `OverflowError`.

**`sum` may add in any grouping, so its last digits aren't promised.**
*free* · Profile · Verne refuses it so far ([#101](https://github.com/crutcher/verne/issues/101))

```julia
println(sum(fill(0.1, 31)))
# 3.1000000000000014
```

The docstring of `reduce` leaves the grouping open
([associativity](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/reduce.jl#L483)), and floating-point addition depends on it. The same Julia with `-O3`
prints 3.1000000000000005. Verne will follow Julia's reference build. Use `foldl(+, v)` for a fixed grouping.

**`Float64` of a fraction is the nearest `Float64`.**
*a bug* · [#3038](https://github.com/crutcher/verne/issues/3038) · Exact · Verne refuses it so far ([#2606](https://github.com/crutcher/verne/issues/2606))

```julia
n = 2^53 + 1
println(Float64((n + 1) // n))
# 1.0; 1.14.0-rc1 and rc2: 1.0000000000000002
```

The manual promises the nearest value for each conversion to a floating-point type
([conversion](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/mathematical-operations.md#L546)). Julia rounds the numerator and the denominator
first, and then their quotient. Every version since 1.10 does that. It was reported in 2023
(`JuliaLang/julia#49749`).

**`false * Inf` is 0.0, but `0 * Inf` is `NaN`.**
*promised* · Exact · Verne agrees

```julia
println((false * Inf, false * -Inf, 0 * Inf))
# (0.0, -0.0, NaN)
```

`false` is a strong zero: its product with infinity or `NaN` is zero
([`Bool`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/docs/basedocs.jl#L2403)). The zero keeps the sign of the other factor. All this is true
although `false == 0`.
