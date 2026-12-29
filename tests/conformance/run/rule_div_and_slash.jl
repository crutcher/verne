# docs/rules/numbers.md (#3071): `div(x, y)` isn't always `x / y` without its fraction.
# Printed by tools/typescript/src/rules.ts; change its table.
println((div(6.0, 0.1), 6.0 / 0.1))
