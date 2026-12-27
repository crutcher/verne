# Julia issues and research proposals

## A rounded exponent makes prevpow return a positive non-power

```julia
a = (UInt128(1) << 64) + 1
x = typemax(UInt128)
@show prevpow(a,x) a big(a)^2 > x
```

The result is 36893488147419103233. The largest power that fits is
18446744073709551617, the base itself. The initial square wraps before
the overflow check. Start by checking the estimated power itself and
backing off on overflow. Close when the answer is a power and brackets
the input against the next exact power across the endpoint and square
panels. A positivity test would miss this case.

## Zero does not always make a three-argument LCM zero

```julia
m = typemin(Int64)
@show lcm(m,1,0) lcm(0,m,1)
```

The second call throws even though the final result fits. GCD has
the same ordering problem with one. Decide whether intermediate
overflow is intended. Add the permutations to the tests first.
Close when the documented behavior and both orders agree, including
any specified exceptions.

## Mixed signs can make even a binary LCM depend on argument order

```julia
a, b = UInt16(0), typemin(Int8)
@show lcm(b,a) lcm(a,b)
```

The first returns zero. The second throws InexactError before testing
for zero. Start by handling the signed magnitude before converting to
the common unsigned type. Sharing the current helper alone misses
equal widths. Close when zero for LCM and one for GCD survive both
orders and all width pairs in the mixed tests.

## When the next power cannot fit, nextpow can return too little

`nextpow(Int8(7),Int8(127))` gives 97. The true answer is 343.
The test at `test/intfuncs.jl:431` expects OverflowError for another
base. Specify the overflow policy first. Check products for overflow
instead of relying on growth. Close when every normal return reaches
the input and is the least eligible power, including the base-two path.

## Search for laws that stop at the next argument

The generator has two arithmetic families and handwritten proof support.
A blind estimate is missing. Freeze the rule, then draw a fresh set of
functions with a binary and a longer method. Insert each deciding value
into each throwing pair. Compare with the same number of insertions
into passing pairs. Drop this prediction if it yields no more distinct
documented failures than the control.

## Tell the prover when a method has only a signature

The arithmetic image lists both three-argument methods but lacks their
bodies. Start by checking for a body after dispatch and printing a
matching export command if absent. Stop if this cannot distinguish a
missing body from an unsupported operation inside an available body.
