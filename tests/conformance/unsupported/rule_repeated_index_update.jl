# docs/rules/assignment.md (#3071): `x[[1, 1]] .+= 1` adds one; through a view, it adds two.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2061, #2093
x = [1]
x[[1, 1]] .+= 1
y = [1]
v = view(y, [1, 1])
v .+= 1
println((x, y))
