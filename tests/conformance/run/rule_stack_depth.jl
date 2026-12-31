# docs/rules/calls.md (#3071): How deep a recursion can go isn't promised.
# Printed by tools/typescript/src/rules.ts; change its table.
f(n) = n == 0 ? 0 : 1 + f(n - 1)
println(f(8192))
