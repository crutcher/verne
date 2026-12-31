# `objectid` tells two mutable values with equal fields apart (#4037), so a pass that makes one of two
# cells must keep it. Julia prints "true false".
# Lifted by: #1684
mutable struct C
    x::Int
end
a = C(1)
b = C(1)
println(objectid(a) == objectid(a), " ", objectid(a) == objectid(b))
