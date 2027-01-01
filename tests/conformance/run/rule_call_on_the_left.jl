# docs/rules/calls.md (#3071): `f(x) = v` defines a method. It never stores `v` in what `f(x)` gives.
# Printed by tools/typescript/src/rules.ts; change its table.
mutable struct Box
    x::Int
end
b = Box(0)
content(a) = a.x
content(b) = 7
println((b.x, content(b)))
