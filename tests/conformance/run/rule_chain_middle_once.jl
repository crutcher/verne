# docs/rules/order.md (#3071): `a < m() < b` calls `m` once.
# Printed by tools/typescript/src/rules.ts; change its table.
n = 0
m() = (global n += 1; 2)
println((1 < m() < 3, n))
