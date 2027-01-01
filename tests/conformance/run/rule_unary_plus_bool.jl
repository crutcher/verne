# docs/rules/numbers.md (#3071): `+true` is the number 1, not `true`.
# Printed by tools/typescript/src/rules.ts; change its table.
println((+true === true, +true == true, +true))
