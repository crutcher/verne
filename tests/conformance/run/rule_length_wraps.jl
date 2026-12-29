# docs/rules/numbers.md (#3071): `length` of a range can overflow without an error.
# Printed by tools/typescript/src/rules.ts; change its table.
println(length(typemin(Int):typemax(Int)))
