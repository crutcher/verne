# docs/rules/numbers.md (#3071): `2E3` is a number although `E3` is a variable, and `2e` is twice `e`.
# Printed by tools/typescript/src/rules.ts; change its table.
e = 4
E3 = 5
println((2e, 2E3))
