# Compare with the checks for #26453, then make the bound abstract or
# concrete by supplying an element type.
f(::T,::T) where {S,T>:S} = :free
g(::T,::T) where {S,T>:S} = T
F = Tuple{T,T} where {S,T>:S}
D = Tuple{T,T} where T
println((D <: F, F <: D, f(1,""), try g(1,1) catch e typeof(e) end))
function pairbuffer(a::Vector{S}, x::T, y::T) where {S,T>:S}
    :fits
end
for t in (Union{},Int,Real,Any)
    xs = (Vector{t}(),1,2.0)
    println((t, try pairbuffer(xs...) catch e typeof(e) end))
end
