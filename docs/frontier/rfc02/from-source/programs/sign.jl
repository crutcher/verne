# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0518 is one program asking for sign.
# which on the original calls selected number.jl:212.

# base/essentials.jl:894
ifelse(condition::Bool, x, y) = Core.ifelse(condition, x, y)

# base/number.jl:405
one(::Type{T}) where {T<:Number} = convert(T,1)

# base/number.jl:406
one(x::T) where {T<:Number} = one(T)

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:212
sign(x::Real) = ifelse(x < zero(x), oftype(one(x),-1), ifelse(x > zero(x), one(x), typeof(one(x))(x)))

# Calls
println(sign(0.0))
println(sign(-0.0))
println(sign(1.0))
println(sign(-1.0))
println(sign(0.5))
println(sign(-3.25))
println(sign(1.0e20))
println(sign(Inf))
println(sign(-Inf))
println(sign(NaN))
