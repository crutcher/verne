# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0698 is one program asking for isbitstype.
# which on the original calls selected runtime_internals.jl:922.

# base/runtime_internals.jl:922
# In Main, @_total_meta → Base.@_total_meta.
isbitstype(@nospecialize t) = (Base.@_total_meta; isa(t, DataType) && (t.flags & 0x0008) == 0x0008)

# Calls
println(isbitstype(Int))
println(isbitstype(Float64))
println(isbitstype(Bool))
println(isbitstype(String))
println(isbitstype(Number))
println(isbitstype(Nothing))
println(isbitstype(Tuple{Int,Int}))
println(isbitstype(Union{Int,Bool}))
