# docs/rules/numbers.md (#3071): A negative floating zero comes before a rational zero, even though they compare equal with `==`.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2606
x, y = -0.0, 0//1
println((x == y, isless(x, y), cmp(x, y)))
