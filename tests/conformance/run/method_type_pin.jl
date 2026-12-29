# A singleton can pin an abstract type even with an ordinary second argument.
pin(x::Type{T}, v::T) where T = T
println(pin(Integer,1))
