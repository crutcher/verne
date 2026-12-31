# docs/rules/numbers.md (#3071): `div` of an unsigned number by a negative one wraps around.
# Printed by tools/typescript/src/rules.ts; change its table.
println(div(0x05, Int8(-2)))
