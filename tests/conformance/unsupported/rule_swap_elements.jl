# docs/rules/assignment.md (#3071): `a[2], a[1] = a` swaps two elements.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2061
a = [1, 2]
a[2], a[1] = a
println(a)
