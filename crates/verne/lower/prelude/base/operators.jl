# The small prelude (#2065): Julia 1.14.0-rc1's own text, each block pinned to its lines by the `#@` line
# above it. Checked by tools/typescript/src/prelude.ts --check; see ../README.md.

#@ base/operators.jl:181-181
isequal(x, y) = (x == y)::Bool # all `missing` cases are handled in missing.jl

#@ base/operators.jl:323-323
!=(x, y) = !(x == y)

#@ base/operators.jl:325-325
const ≠ = !=

#@ base/operators.jl:402-402
<(x, y) = isless(x, y)

#@ base/operators.jl:428-428
>(x, y) = y < x

#@ base/operators.jl:452-452
<=(x, y) = (x < y) | (x == y)

#@ base/operators.jl:484-484
>=(x, y) = (y <= x)

#@ base/operators.jl:486-486
const ≥ = >=

#@ base/operators.jl:1268-1268
!=(x) = Fix2(!=, x)

#@ base/operators.jl:1281-1281
>=(x) = Fix2(>=, x)

#@ base/operators.jl:1307-1307
>(x) = Fix2(>, x)
