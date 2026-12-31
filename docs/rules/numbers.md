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

**A negative floating zero comes before a rational zero, even though they compare equal with `==`.**
*a bug* · [#1477](https://github.com/crutcher/verne/issues/1477) · Exact · Verne refuses it so far ([#2606](https://github.com/crutcher/verne/issues/2606))

```julia
x, y = -0.0, 0//1
println((x == y, isless(x, y), cmp(x, y)))
# (true, true, -1); 1.14.0-rc1 and rc2: (true, true, 0)
```

[`cmp`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/operators.jl#L493) uses the order of `isless`. Once `isless(x, y)` holds,
there can't be a tie. Julia returns 0 for this pair, as if both zeros had the same sign.

**An exact multiple has zero remainder even when the divisor is unsigned and the quotient rounds up.**
*a bug* · [#2851](https://github.com/crutcher/verne/issues/2851) · Exact · Verne refuses it so far ([#101](https://github.com/crutcher/verne/issues/101))

```julia
println(Int(rem(10, 0x05, RoundUp)))
# 0; 1.14.0-rc1 and rc2: 10
```

`0x05` is five as a `UInt8`. The quotient is exactly two, so rounding it changes nothing.
With a positive divisor the remainder must be
between −5 and 0, excluding −5 ([rounding up](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/div.jl#L99)).

**The largest power of 8 that fits in an integer stays positive, even if the next power overflows.**
*a bug* · [#3166](https://github.com/crutcher/verne/issues/3166) · Exact · Verne refuses it so far ([#101](https://github.com/crutcher/verne/issues/101))

```julia
println(prevpow(8, typemax(Int)))
# 1152921504606846976; 1.14.0-rc1 and rc2: -9223372036854775808
```

On a 64-bit machine, `8^20` fits and `8^21` is one too large. The next power wraps to the most
negative integer. That number passes the upper bound but fails the other half of the
[definition](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/intfuncs.jl#L672).

**`div` of the lowest `Int8` by -1 throws only when both are `Int8`.**
*promised* · Exact · Verne agrees

```julia
println(div(typemin(Int8), -1))
try
    div(typemin(Int8), Int8(-1))
catch e
    println(typeof(e))
end
# 128, then DivideError
```

The manual says that dividing the lowest number by -1 throws
([division errors](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/integers-and-floating-point-numbers.md#L263)). It's the type of the
result that counts. `-1` is an `Int`, so the `Int8` is widened first, and 128 fits.

**`2E3` is a number although `E3` is a variable, and `2e` is twice `e`.**
*promised* · Exact · Verne agrees

```julia
e = 4
E3 = 5
println((2e, 2E3))
# (8, 2000.0)
```

A digit after the `e` or `E` makes a floating-point literal
([literal ambiguities](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/integers-and-floating-point-numbers.md#L750)), whatever variables
there are. Without a digit there is no exponent, and the number multiplies the variable.

**`+true` is the number 1, not `true`.**
*promised* · Exact · Verne agrees

```julia
println((+true === true, +true == true, +true))
# (false, true, 1)
```

The manual lists unary plus as the identity
([operators](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/mathematical-operations.md#L14)). It also says that arithmetic on `Bool`s
alone works on `Int`s ([Bool](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/mathematical-operations.md#L62)), and that rule wins.

**Integers of different signedness are compared by value, not by their bits.**
*promised* · Exact · Verne agrees

```julia
println((Int8(-1) == 0xff, Int8(-1) < 0xff))
# (false, true)
```

`Int8(-1)` and `0xff` have the same eight bits, but one is -1 and the other 255. The manual says that integers
are compared by their bits ([comparisons](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/mathematical-operations.md#L279)), which describes
two integers of one type.

**`div` of an unsigned number by a negative one wraps around.**
*promised* · Exact · Verne agrees

```julia
println(div(0x05, Int8(-2)))
# 254
```

The result is unsigned, as the first argument is ([the method](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/int.jl#L281)). The exact quotient is
-2.5, cut towards zero to -2 ([`div`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/mathematical-operations.md#L615)), and -2 as a
`UInt8` is 254. Nothing is thrown.

**`fptosi` of a number that doesn't fit may give any `Int`.**
*free* · Profile · Verne agrees

```julia
f(x) = Core.Intrinsics.fptosi(Int, x)
println(f(1e300))
# -9223372036854775808
```

`unsafe_trunc` is this intrinsic, and its docstring says that it returns an arbitrary value where the number
doesn't fit ([`unsafe_trunc`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/float.jl#L394)). The same Julia with `--compile=min` prints 0.

**Arithmetic may change the bits of a NaN.**
*free* · Profile · Verne agrees

```julia
f(x) = Core.Intrinsics.bitcast(Int, Core.Intrinsics.ceil_llvm(x))
x = Core.Intrinsics.bitcast(Float64, 9218868437227405313)
println(f(x))
# 9221120237041090561
```

The input is a signalling NaN, and rounding it up gives a quiet one with other bits. The same Julia with
`--compile=min` gives the bits back unchanged, 9218868437227405313. We found no promise in Julia about
them.
