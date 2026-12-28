# docs/rules/calls.md (#3071): A splat reads a constant array as it is at the call.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2061, #2066
const v = [1, 2]
largest(a) = max(a...)
now() = largest(v)
before = now()
v[1] = 3
println((before, now()))
