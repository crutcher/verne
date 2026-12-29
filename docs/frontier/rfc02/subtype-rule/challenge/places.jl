# Count actual uses in a bound separately from the enclosing body.
outer(::Tuple{T}, ::T) where T = :outer
onein(::S, ::T) where {T,S<:Tuple{T}} = :one
twoin(::S, ::T) where {T,S<:Tuple{T,T}} = :two
optional(::Union{Nothing,T}, ::T) where T = :opt
pairs(::T, ::T) where T = :pair
repeatall(::T...) where T = :tail
function hit(f,args...)
    try f(args...) catch e
        e isa MethodError && e.f===f || rethrow()
        :miss
    end
end
println(map(f -> hit(f,(1,),""),(outer,onein)))
println((hit(twoin,(1,1),""), hit(twoin,(1,1),2)))
println((hit(optional,nothing,1), hit(optional,"",1)))
println((hit(pairs,(1,2.0),(2,1.0)),hit(pairs,(1,2.0),(2,1))))
println((hit(repeatall),hit(repeatall,1),hit(repeatall,1,2.0)))
