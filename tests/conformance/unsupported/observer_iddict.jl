# An `IdDict` finds a mutable key by its identity (#4037), not by its fields.
# Julia prints "true false".
# Lifted by: #2050
mutable struct C
    x::Int
end
a = C(1)
d = IdDict(a => 1)
println(haskey(d, a), " ", haskey(d, C(1)))
