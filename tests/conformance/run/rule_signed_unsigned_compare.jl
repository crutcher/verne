# docs/rules/numbers.md (#3071): Integers of different signedness are compared by value, not by their bits.
# Printed by tools/typescript/src/rules.ts; change its table.
println((Int8(-1) == 0xff, Int8(-1) < 0xff))
