# An intermediate diagonal changes the answer

```julia
using LinearAlgebra
d = Diagonal([1., 2.])
a = [1. Inf; 2. 3.]
p = d .* a
((p .+ 1)[1,2], (d .* a .+ 1)[1,2])
```

Julia 1.14.0-rc2 gives `(1.0, NaN)`. A stored diagonal reconstructs
zero off the diagonal. The fused calculation at the same position
multiplies zero by infinity. Even without adding one, writing the
product into a dense array gives NaN and writing into a diagonal gives
zero. A compiler introducing a temporary must account for its storage.

[The checks](cases.jl) also separate shape from floating arithmetic.
At each size from two through six a matching diagonal agrees with dense
multiplication. A one-cell diagonal expanded against a square matrix
loses the off-diagonal entries. A row multiplied into a matching
diagonal uses its first multiplier throughout. Both differ from first
making the diagonal dense. An in-place Hermitian square guards an
operation that already works.

These examples record behavior on this release. They do not prescribe a
general rule for structural zeros or test a patched library.

From the repository root use Bun and set JULIA_RC2 to the absolute
path of Julia 1.14.0-rc2 on x86-64 Linux.

```sh
nice -n 19 bun docs/frontier/rfc02/structured-broadcast/check.ts
```
