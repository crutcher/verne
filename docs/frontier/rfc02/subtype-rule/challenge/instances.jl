# A method accepts a static parameter that violates its own upper bound.
struct Kind{T<:Type{<:Number}} end
pairtype(::T, ::T) where {T<:Type{<:Number}} = T
makekind(::T, ::T) where {T<:Type{<:Number}} = Kind{T}()
for args in ((Int, Int), (Int, Float64), (Int, String))
    println(args, " ", typeof(args), " ", try pairtype(args...) catch e typeof(e) end, " ", try makekind(args...) catch e typeof(e) end)
end
println(DataType <: Type{<:Number})
# Widening the first slot removes the invariant occurrence of T.
writepair(a::Vector{T}, x::T, y::T) where T = T
writeany(a::Union{Any, Vector{T}}, x::T, y::T) where T = T
writeopt(a::Union{Nothing, Vector{T}}, x::T, y::T) where T = T
A = Tuple{Vector{T},T,T} where T
B = Tuple{Union{Any,Vector{T}},T,T} where T
v = (Real[],1,2.0)
println((A <: B, v isa A, v isa B, writepair(v...), try writeany(v...) catch e typeof(e) end))
println((applicable(writeopt,nothing,1,2.0), try writeopt(nothing,1,2.0) catch e typeof(e) end))
