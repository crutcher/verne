# docs/rules/numbers.md (#3071): `div` of the lowest `Int8` by -1 throws only when both are `Int8`.
# Printed by tools/typescript/src/rules.ts; change its table.
println(div(typemin(Int8), -1))
try
    div(typemin(Int8), Int8(-1))
catch e
    println(typeof(e))
end
