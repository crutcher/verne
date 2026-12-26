# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0700 is one program asking for Base.isconcretedispatch.
# which on the original calls selected runtime_internals.jl:1077.

# base/runtime_internals.jl:1164
# In Main, @_total_meta → Base.@_total_meta.
isconcretetype(@nospecialize(t)) = (Base.@_total_meta; isa(t, DataType) && (t.flags & 0x0002) == 0x0002)

# base/essentials.jl:7
const Bottom = Union{}

# base/runtime_internals.jl:1052
iskindtype(@nospecialize t) = (t === Core.AnyType || t === DataType || t === UnionAll || t === Union || t === TypeEq || t === Core.TypeEgal || t === typeof(Bottom))

# base/runtime_internals.jl:1077
isconcretedispatch(@nospecialize t) = isconcretetype(t) && !iskindtype(t)

# Calls
println(isconcretedispatch(Int))
println(isconcretedispatch(Float64))
println(isconcretedispatch(Bool))
println(isconcretedispatch(String))
println(isconcretedispatch(Number))
println(isconcretedispatch(Nothing))
println(isconcretedispatch(Tuple{Int,Int}))
println(isconcretedispatch(Union{Int,Bool}))
