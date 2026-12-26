# The small prelude (#2065): Julia 1.14.0-rc1's own text, each block pinned to its lines by the `#@` line
# above it. Checked by tools/typescript/src/prelude.ts --check; see ../README.md.

#@ base/some.jl:67-67
isnothing(x) = x === nothing
