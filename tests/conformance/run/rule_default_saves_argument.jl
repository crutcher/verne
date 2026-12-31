# docs/rules/calls.md (#3071): Assigning to an argument in a default can't change the value already passed.
# Printed by tools/typescript/src/rules.ts; change its table.
f(x, y=(x=2), z=0) = x
println(f(1))
