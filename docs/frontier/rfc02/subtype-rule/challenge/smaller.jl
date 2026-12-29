# No array is needed for #1140.
X = Int
Y = Union{U,V} where {U<:Int,V<:Int}
P = Tuple{Type{X},Type{X}}
Q = Tuple{Type{X},Type{Y}}
D = Tuple{T,T} where T
readpair(::Type{Int},::Type{Int}) = :ints
f(::T,::T) where T = T
println((X == Y, X === Y, typeof(Y), Y isa Type{X}, Q <: P, P <: D, Q <: D))
println((readpair(X,Y), hasmethod(f,P), try f(X,Y) catch e typeof(e) end))
