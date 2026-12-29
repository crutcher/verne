# docs/rules/numbers.md (#3071): `Float64` of a fraction is the nearest `Float64`.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2606
n = 2^53 + 1
println(Float64((n + 1) // n))
