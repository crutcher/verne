# docs/rules/numbers.md (#3071): `sum` may add in any grouping, so its last digits aren't promised.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #101
println(sum(fill(0.1, 31)))
