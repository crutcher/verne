# docs/rules/assignment.md (#3071): An assignment has the value of its right-hand side, also when it unpacks.
# Printed by tools/typescript/src/rules.ts; change its table.
x = (1, 2)
z = (x, y) = x
println(z)
