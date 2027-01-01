# What Base asks of a type's flags (#2061), from base/runtime_internals.jl of the reference.

#@ base/runtime_internals.jl:861-867 signature
function ismutabletype(@nospecialize t)
    return Core._type_flag(t, 4)
end

#@ base/runtime_internals.jl:882-888 signature
function isstructtype(@nospecialize t)
    return Core._type_flag(t, 64)
end

#@ base/runtime_internals.jl:897-903 signature
function isprimitivetype(@nospecialize t)
    return Core._type_flag(t, 2)
end

#@ base/runtime_internals.jl:929-929 signature
function isbitstype(@nospecialize t)
    return Core._type_flag(t, 8)
end

#@ base/runtime_internals.jl:936-936
isbits(@nospecialize x) = isbitstype(typeof(x))

#@ base/runtime_internals.jl:1000-1000 signature
function isdispatchtuple(@nospecialize(t))
    return Core._type_flag(t, 32)
end

#@ base/runtime_internals.jl:1059-1059
iskindtype(@nospecialize t) = (t === Core.AnyType || t === DataType || t === UnionAll || t === Union || t === TypeEq || t === Core.TypeEgal || t === typeof(Bottom))

#@ base/runtime_internals.jl:1105-1105
isType(@nospecialize t) = isTypeEq(t) || isTypeEgal(t)

#@ base/runtime_internals.jl:1112-1112
isTypeEq(@nospecialize t) = isa(t, TypeEq)

#@ base/runtime_internals.jl:1119-1119
isTypeEgal(@nospecialize t) = isa(t, Core.TypeEgal)

#@ base/runtime_internals.jl:1171-1171 signature
function isconcretetype(@nospecialize(t))
    return Core._type_flag(t, 16)
end

#@ base/runtime_internals.jl:1196-1202 signature
function isabstracttype(@nospecialize(t))
    return Core._type_flag(t, 1)
end
