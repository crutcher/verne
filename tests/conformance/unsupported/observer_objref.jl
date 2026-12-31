# `pointer_from_objref` tells two mutable values with equal fields apart (#4037).
# Julia prints "true false".
# Lifted by: #3887
mutable struct C
    x::Int
end
a = C(1)
b = C(1)
println(pointer_from_objref(a) == pointer_from_objref(a), " ", pointer_from_objref(a) == pointer_from_objref(b))
