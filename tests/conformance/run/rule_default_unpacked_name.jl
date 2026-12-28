# docs/rules/calls.md (#3071): A default doesn't see the names that an earlier argument unpacks.
# Printed by tools/typescript/src/rules.ts; change its table.
x = 7
f((x, y), z=x) = (x, z)
println(f((1, 2)))
