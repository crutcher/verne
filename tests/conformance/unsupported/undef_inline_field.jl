# `new()` leaving an `Int` field unset: rc1 calls it defined and fills it with garbage (an isbits field is
# stored inline), which Verne won't invent; user structs carry no isbits flag yet (#3214): refused, R1595.
# Lifted by: #3214
mutable struct M
    x::Any
    y::Int
    M() = new()
end
println(1)
m = M()
println(isdefined(m, :y))
