# docs/rules/types.md (#3071): `F{0,Int,String}` gives each argument to its own parameter.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2474
F{N,T,U} = Tuple{NTuple{N,T},U}
println(F{0,Int,String})
