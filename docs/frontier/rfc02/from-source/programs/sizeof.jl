# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0262 is one program asking for sizeof.
# which on the original calls selected essentials.jl:841, Base.jl:87.

# base/essentials.jl:841
sizeof(x) = Core.sizeof(x)

# base/Base.jl:87
sizeof(s::String) = Core.sizeof(s)  # needed by gensym as called from simdloop

# Calls
println(sizeof(Int))
println(sizeof(Int8))
println(sizeof(Bool))
println(sizeof(Float64))
println(sizeof(UInt16))
println(sizeof(""))
println(sizeof("π"))
println(sizeof(0.0))
