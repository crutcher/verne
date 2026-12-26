# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0055 is one program asking for real.
# which on the original calls selected complex.jl:121.

# base/complex.jl:121
real(::Type{T}) where {T<:Real} = T

# Calls
println(real(Int))
println(real(Int8))
println(real(Float64))
println(real(Bool))
println(real(Int32))
