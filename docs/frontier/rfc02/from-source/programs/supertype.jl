# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0529 is one program asking for supertype.
# which on the original calls selected operators.jl:86.

# base/operators.jl:86
# In Main, @_total_meta → Base.@_total_meta.
supertype(T::DataType) = (Base.@_total_meta; T.super)

# Calls
println(supertype(Int))
println(supertype(Float64))
println(supertype(Bool))
println(supertype(String))
println(supertype(Nothing))
println(supertype(Number))
