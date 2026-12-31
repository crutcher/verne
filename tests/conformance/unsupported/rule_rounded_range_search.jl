# docs/rules/collections.md (#3071): A search must find every tie, even when rounding makes neighbours in a range equal.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #101
r = LinRange(1.0, nextfloat(1.0), 9)
println(searchsorted(r, 1.0) == searchsorted(collect(r), 1.0))
