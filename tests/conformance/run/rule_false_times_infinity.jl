# docs/rules/numbers.md (#3071): `false * Inf` is 0.0, but `0 * Inf` is `NaN`.
# Printed by tools/typescript/src/rules.ts; change its table.
println((false * Inf, false * -Inf, 0 * Inf))
