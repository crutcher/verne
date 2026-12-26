# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0596 is one program asking for step.
# which on the original calls selected range.jl:745.

# base/number.jl:405
one(::Type{T}) where {T<:Number} = convert(T,1)

# base/number.jl:431
oneunit(::Type{T}) where {T} = T(one(T))

# base/number.jl:364
zero(::Type{T}) where {T<:Number} = convert(T,0)

# base/range.jl:745
step(r::AbstractUnitRange{T}) where {T} = oneunit(T) - zero(T)

# Calls
println(step(1:0))
println(step(1:1))
println(step(-2:2))
println(step(0:5))
println(step(4:9))
println(step(-5:-2))
