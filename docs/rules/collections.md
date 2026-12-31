# Collections and reductions

<!-- Printed by tools/typescript/src/rules.ts from tools/typescript/lib/rules_table.ts: change the table, not this page. -->

Part of [the rulebook of Julia](README.md), which says what the verdicts mean.

**An empty range can have a first and a last endpoint.**
*promised* · Exact · Verne agrees

```julia
r = 3:1
println((length(r), first(r), last(r)))
# (0, 3, 2)
```

A range with step 1 stops just before the first value when it's empty
([integer ranges](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/range.jl#L448)). [`last`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/abstractarray.jl#L513)
gives that endpoint. Getting 2 doesn't mean a loop over `r` will ever visit 2.

**An empty input to `zip` leaves a stateful input untouched, even inside `enumerate`.**
*a bug* · [#3614](https://github.com/crutcher/verne/issues/3614) · Exact · Verne refuses it so far ([#3152](https://github.com/crutcher/verne/issues/3152))

```julia
a = Iterators.Stateful(1:3)
b = Iterators.filter(isodd, 2:2)
println((length(collect(zip(enumerate(a), b))), popfirst!(a)))
# (0, 1); 1.14.0-rc1 and rc2: (0, 2)
```

The filter has no odd number to offer. [`zip`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/iterators.jl#L347) promises to spare
the stateful input when the other one runs out. Here `enumerate` fails to pass on
[`isdone`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/interfaces.md#L27). Counting pairs alone misses the lost 1.

**An index outside the array can't have a value assigned to it.**
*a bug* · [#3046](https://github.com/crutcher/verne/issues/3046) · Exact · Verne refuses it so far ([#2061](https://github.com/crutcher/verne/issues/2061))

```julia
a = trues(2, 2, 2)
println(isassigned(a, CartesianIndex(1, 3)))
# false; 1.14.0-rc1 and rc2: true
```

The second coordinate is 3 in a dimension of length 2. [`isassigned`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/essentials.jl#L1124)
must return `false` outside the bounds. A check of the linear position alone can miss
the error because the next plane still has storage.

**Mapping a type over a collection keeps whatever its calls return.**
*a bug* · [#3332](https://github.com/crutcher/verne/issues/3332) · Exact · Verne refuses it so far ([#101](https://github.com/crutcher/verne/issues/101))

```julia
struct A end
A(x::Int) = x
try
    println(map(A, [1, 2]))
catch e
    println(typeof(e))
end
# [1, 2]; 1.14.0-rc1 and rc2: TypeError
```

[`map`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/abstractarray.jl#L3490) applies its first argument to each element.
A [constructor](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/conversion-and-promotion.md#L148) can return an integer here.
Julia builds an integer array and then [insists](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/array.jl#L865) that it hold instances of `A`.

**Summing a function over a row or column doesn't give it an extra zero.**
*a bug* · [#3587](https://github.com/crutcher/verne/issues/3587) · Exact · Verne refuses it so far ([#101](https://github.com/crutcher/verne/issues/101))

```julia
f(x) = iszero(x) ? missing : x
println(only(sum(f, [1;;]; dims=1)))
# 1; 1.14.0-rc1 and rc2: missing
```

The [sum](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/reducedim.jl#L489) is over the values of `f` at the elements of the array.
There's only a 1. Julia tries `f(0)` to start the sum and the result becomes `missing`.
A neutral element for addition needn't even be a legal input to `f`.

**Looking for all members of a vector uses `==`, even for the two floating zeros.**
*a bug* · [#2852](https://github.com/crutcher/verne/issues/2852) · Exact · Verne refuses it so far ([#2061](https://github.com/crutcher/verne/issues/2061))

```julia
println(findall(in([0.0]), [-0.0]))
# [1]; 1.14.0-rc1 and rc2: Int64[]
```

[`in`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/operators.jl#L1489) on a vector compares elements with `==`, which treats the zeros
as equal. Both vectors are sorted. Julia [compares](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/array.jl#L2950) their elements with
`isless` and steps past `-0.0` because it comes before `0.0`.

**A search must find every tie, even when rounding makes neighbours in a range equal.**
*a bug* · [#3428](https://github.com/crutcher/verne/issues/3428) · Exact · Verne refuses it so far ([#101](https://github.com/crutcher/verne/issues/101))

```julia
r = LinRange(1.0, nextfloat(1.0), 9)
println(searchsorted(r, 1.0) == searchsorted(collect(r), 1.0))
# true; 1.14.0-rc1 and rc2: false
```

The range asks for nine values between consecutive floating-point numbers.
[`searchsorted`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/sort.jl#L314) owes us the indices of all values equivalent to 1.0.
Computing one position from the endpoints can miss the others.

**Broadcast assignment must copy the off-diagonal entries even when the two matrices store opposite triangles.**
*a bug* · [#3488](https://github.com/crutcher/verne/issues/3488) · Exact · Verne refuses it so far ([#2355](https://github.com/crutcher/verne/issues/2355))

```julia
using LinearAlgebra
a = Symmetric(zeros(2, 2), :L)
a .= Symmetric([1 2; 2 3], :U)
println(a[2, 1])
# 2.0; 1.14.0-rc1 and rc2: 0.0
```

The source represents 2 at both off-diagonal positions. The destination stores one of
them. Skipping both leaves a zero where [elementwise assignment](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/functions.md#L1142)
requires a 2. 1.10 and 1.13 copy it.
