# docs/rules/collections.md (#3071): Looking for all members of a vector uses `==`, even for the two floating zeros.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2061
println(findall(in([0.0]), [-0.0]))
