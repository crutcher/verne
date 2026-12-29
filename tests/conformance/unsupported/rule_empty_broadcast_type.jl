# docs/rules/types.md (#3071): The element type of an empty broadcast is a guess of the compiler.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2061, #2093
println(eltype(typeof.(Int[])))
