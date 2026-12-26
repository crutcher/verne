# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0699 is one program asking for isdispatchtuple.
# which on the original calls selected runtime_internals.jl:993.

# base/runtime_internals.jl:993
# In Main, @_total_meta → Base.@_total_meta.
isdispatchtuple(@nospecialize(t)) = (Base.@_total_meta; isa(t, DataType) && (t.flags & 0x0004) == 0x0004)

# Calls
println(isdispatchtuple(Int))
println(isdispatchtuple(Float64))
println(isdispatchtuple(Bool))
println(isdispatchtuple(String))
println(isdispatchtuple(Number))
println(isdispatchtuple(Nothing))
println(isdispatchtuple(Tuple{Int,Int}))
println(isdispatchtuple(Union{Int,Bool}))
