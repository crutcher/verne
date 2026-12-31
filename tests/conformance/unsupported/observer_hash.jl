# `hash` of a mutable value goes by its identity (#4037), and so does the order of a `Dict` with such keys.
# Julia prints false.
# Lifted by: #1684
mutable struct C
    x::Int
end
println(hash(C(1)) == hash(C(1)))
