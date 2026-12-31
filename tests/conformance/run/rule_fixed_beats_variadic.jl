# docs/rules/calls.md (#3071): A method that names two arguments wins over one that takes any number.
# Printed by tools/typescript/src/rules.ts; change its table.
f(x, y) = "two"
f(x...) = "any number"
println((f(1, 2), f(1)))
