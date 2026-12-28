# The small prelude (#2065): the reference Julia's own text, each block pinned to its lines by the `#@` line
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

#@ base/operators.jl:1269-1269
!=(x) = Fix2(!=, x)

#@ base/operators.jl:1282-1282
>=(x) = Fix2(>=, x)

#@ base/operators.jl:1308-1308
>(x) = Fix2(>, x)
