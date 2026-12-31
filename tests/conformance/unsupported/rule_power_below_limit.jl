# docs/rules/numbers.md (#3071): The largest power of 8 that fits in an integer stays positive, even if the next power overflows.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #101
println(prevpow(8, typemax(Int)))
