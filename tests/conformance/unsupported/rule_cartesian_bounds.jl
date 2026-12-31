# docs/rules/collections.md (#3071): An index outside the array can't have a value assigned to it.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2061
a = trues(2, 2, 2)
println(isassigned(a, CartesianIndex(1, 3)))
