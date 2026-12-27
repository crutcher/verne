# docs/rules/order.md (#3071): `x, y = 1, f()` calls `f` before it assigns `x`.
# Printed by tools/typescript/src/rules.ts; change its table.
x = 0
f() = x
x, y = 1, f()
println((x, y))
