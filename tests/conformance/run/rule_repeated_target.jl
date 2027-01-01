# docs/rules/assignment.md (#3071): `x, x = 1, 2` leaves 2 in `x`.
# Printed by tools/typescript/src/rules.ts; change its table.
x, x = 1, 2
println(x)
