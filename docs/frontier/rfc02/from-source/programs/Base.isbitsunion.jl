# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0098 is one program asking for Base.isbitsunion.
# which on the original calls selected array.jl:206.

# base/ctypes.jl:35
const Cint = Int32

# base/array.jl:190
# In Main, @_total_meta → Base.@_total_meta.
allocatedinline(@nospecialize T::Type) = (Base.@_total_meta; ccall(:jl_stored_inline, Cint, (Any,), T) != Cint(0))

# base/array.jl:206
isbitsunion(u::Type) = u isa Union && allocatedinline(u)

# Calls
println(isbitsunion(Int))
println(isbitsunion(Float64))
println(isbitsunion(Bool))
println(isbitsunion(String))
println(isbitsunion(Number))
println(isbitsunion(Nothing))
println(isbitsunion(Tuple{Int,Int}))
println(isbitsunion(Union{Int,Bool}))
