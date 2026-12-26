# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0660 is one program asking for typeintersect.
# which on the original calls selected runtime_internals.jl:1226.

# base/runtime_internals.jl:1226
# In Main, @_total_meta → Base.@_total_meta.
typeintersect(@nospecialize(a), @nospecialize(b)) = (Base.@_total_meta; ccall(:jl_type_intersection, Any, (Any, Any), a::Type, b::Type))

# Calls
println(typeintersect(Int, Int))
println(typeintersect(Int, Float64))
println(typeintersect(Int, Real))
println(typeintersect(Real, Int))
println(typeintersect(Bool, Number))
