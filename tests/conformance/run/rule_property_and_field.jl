# docs/rules/assignment.md (#3071): Giving a property the name of a field doesn't change what `getfield` reads.
# Printed by tools/typescript/src/rules.ts; change its table.
struct Box
    n::Int
end
Base.getproperty(b::Box, s::Symbol) = 2
b = Box(1)
println((b.n, getfield(b, :n)))
