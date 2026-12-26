# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0701 is one program asking for isconcretetype.
# which on the original calls selected runtime_internals.jl:1164.

# base/runtime_internals.jl:1164
# In Main, @_total_meta → Base.@_total_meta.
isconcretetype(@nospecialize(t)) = (Base.@_total_meta; isa(t, DataType) && (t.flags & 0x0002) == 0x0002)

# Calls
println(isconcretetype(Int))
println(isconcretetype(Float64))
println(isconcretetype(Bool))
println(isconcretetype(String))
println(isconcretetype(Number))
println(isconcretetype(Nothing))
println(isconcretetype(Tuple{Int,Int}))
println(isconcretetype(Union{Int,Bool}))
