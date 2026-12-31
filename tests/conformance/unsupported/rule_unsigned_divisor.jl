# docs/rules/numbers.md (#3071): An exact multiple has zero remainder even when the divisor is unsigned and the quotient rounds up.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #101
println(Int(rem(10, 0x05, RoundUp)))
