# The small prelude (#2065): Julia 1.14.0-rc1's own text, each block pinned to its lines by the `#@` line
# above it. Checked by tools/typescript/src/prelude.ts --check; see ../README.md.

#@ base/strings/unicode.jl:499-499
isdigit(c::AbstractChar) = (c >= '0') & (c <= '9')
