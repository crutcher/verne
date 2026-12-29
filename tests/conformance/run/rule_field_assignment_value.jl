# docs/rules/assignment.md (#3071): `y = (b.n = 1.0)` sets `y` to 1.0, although the field stores the integer 1.
# Printed by tools/typescript/src/rules.ts; change its table.
mutable struct Box
    n::Int
end
b = Box(0)
y = (b.n = 1.0)
println((y, b.n))
