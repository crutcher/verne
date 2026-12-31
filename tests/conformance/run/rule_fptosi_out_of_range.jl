# docs/rules/numbers.md (#3071): `fptosi` of a number that doesn't fit may give any `Int`.
# Printed by tools/typescript/src/rules.ts; change its table.
f(x) = Core.Intrinsics.fptosi(Int, x)
println(f(1e300))
