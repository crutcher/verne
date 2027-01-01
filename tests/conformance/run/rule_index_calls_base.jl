# docs/rules/calls.md (#3071): `a[i]` calls `Base.getindex`, whatever `getindex` means around it.
# Printed by tools/typescript/src/rules.ts; change its table.
getindex(x::Int, i) = 0
println((1[1], getindex(1, 1)))
