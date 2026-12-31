# docs/rules/assignment.md (#3071): Building a typed array still calls the conversion when nobody uses the array.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #3206
struct C end
const n = Ref(0)
Base.convert(::Type{Float64}, ::C) = (n[] += 1; 1.0)
f(x) = (Float64[x]; nothing)
f(C())
println(n[])
