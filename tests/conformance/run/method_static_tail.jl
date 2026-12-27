# Each repetition gets its own choice. The fixed argument also participates.
tail(x::Union{Bool,T}...) where T = T
println(tail(true,1))
println(tail(1,true))
mix(x::T, ys::Union{S,T}...) where {S,T} = (S,T)
println(mix(1,1,true))
