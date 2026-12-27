# docs/rules/order.md (#3071): `a < b < c` doesn't promise which of its operands is evaluated first.
# Printed by tools/typescript/src/rules.ts; change its table.
f(x) = (print(x, " "); x)
println(f(1) < f(2) < 3)
